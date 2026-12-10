import "server-only";
import postgres from "postgres";
import { readToken } from "@/lib/open-house-ghl";

export const CONSENT_VERSION = "oh-dic-2026-v1";
export const grades: Record<string,string> = {
 p1:"1° de Primaria",p2:"2° de Primaria",p3:"3° de Primaria",p4:"4° de Primaria",p5:"5° de Primaria",p6:"6° de Primaria",
 s1:"1° de Secundaria",s2:"2° de Secundaria",s3:"3° de Secundaria",prep:"Preparatoria"
};
const locationId="ZzRtp9n8n76ARy99VzJc";
export const DEC_PIPELINE_ID="b1LWvtSjLQslRdEN2ZUl";
const pipelineId=DEC_PIPELINE_ID;
const registrationTag="openhouse2_registrado";
const attended="0e062585-61e3-4c3a-a025-8d53d35ffc77";
const ads:Record<string,{name:string;group:string}>=Object.fromEntries([["120251370453270182","01 — Qué tiene diferente Milhano","Proven Winners"],["120251371329650182","03 — Vender una idea","Proven Winners"],["120251371193030182","D1 Reapertura","Creative Testing A"],["120251371252370182","D2 Éxito Cloe","Creative Testing A"],["120251374145770182","D3 Sofia","Creative Testing A"],["120251374444770182","D5 Alice","Creative Testing A"],["120251377362020182","D6 Abigail","Creative Testing A"],["120251376398910182","D6 Abigail (ID anterior)","Creative Testing A"],["120251376399830182","D4 Oliva","Creative Testing B"],["120251374372130182","D7 Oscar","Creative Testing B"],["120251374395470182","D8 Teresa","Creative Testing B"],["120251374447690182","D9 Mix 01","Creative Testing B"],["120251374461460182","D9 Mix 02","Creative Testing B"],["120251374475010182","OH-01 Mejores promociones","Retargeting"],["120251374784590182","OH-02 Última oportunidad","Retargeting"],["120251376400130182","RT · Qué tiene diferente Milhano","Retargeting"],["120251376400140182","RT · Vender una idea","Retargeting"]].map(([id,name,group])=>[id,{name,group}]));
const agendado="679475e5-ee7d-4c64-ae99-ab8b24d838bd";
const early=new Set(["536019b1-cebf-4098-ad7c-a9c10a9e0edc","73a3dc50-d671-4680-8f1b-c9c9ef5f2285","b6be213e-ab25-4be2-b440-0973334bd486"]);
export const registrationClosed=()=>Date.now()>=Date.parse("2026-12-11T11:00:00-06:00");
type Input={phone:string;guardian:string;email:string;grade:string};
type Row=Input & {tag_confirmed_at:Date|string|null;id:string;consent_at:Date|string;state:string;contact_id:string|null;opportunity_id:string|null;note_id:string|null;detail:string|null;updated_at:Date|string};
type Obj=Record<string,any>;
function db(){
 const url=process.env.DATABASE_URL;
 if(!url)throw new Error("DB config");
 return postgres(url,{max:1,connect_timeout:8,prepare:false,ssl:url.includes("localhost")?false:"require"});
}
export function parseInput(value:unknown):Input|null{
 if(!value||typeof value!=="object")return null;
 const b=value as Obj;
 if(b.consent!==true||b.version!==CONSENT_VERSION||b.website)return null;
 if(!["phone","guardian","email","grade"].every(k=>typeof b[k]==="string"))return null;
 const phone=b.phone.replace(/[^0-9]/g,"").replace(/^(?:521|52)(?=\d{10}$)/,"");
 const guardian=b.guardian.trim().replace(/\s+/g," "),email=b.email.trim().toLowerCase(),grade=b.grade;
 if(!/^\d{10}$/.test(phone)||guardian.length<3||guardian.length>120||/[<>\x00-\x1f]/.test(guardian)||email.length>254||!(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/).test(email)||!Object.prototype.hasOwnProperty.call(grades,grade))return null;
 return {phone,guardian,email,grade};
}
export async function saveRegistration(input:Input,bucket:string){
 const sql=db();
 try{return await sql.begin(async tx=>{
  // Rate-limit in a shared database, not Vercel instance memory.
  const limits=await tx`insert into openhouse_dec2026.rate_buckets(bucket,window_start,hits) values(${bucket},now(),1)
   on conflict(bucket) do update set window_start=case when openhouse_dec2026.rate_buckets.window_start<now()-interval '10 minutes' then now() else openhouse_dec2026.rate_buckets.window_start end,
   hits=case when openhouse_dec2026.rate_buckets.window_start<now()-interval '10 minutes' then 1 else openhouse_dec2026.rate_buckets.hits+1 end returning hits`;
  if(Number(limits[0]?.hits)>12)return {limited:true,id:null};
  const rows=await tx`insert into openhouse_dec2026.registrations(phone,guardian,email,grade,consent_version)
   values(${input.phone},${input.guardian},${input.email},${input.grade},${CONSENT_VERSION}) on conflict(phone) do nothing returning id`;
  return {limited:false,id:rows[0]?.id?String(rows[0].id):null};
 });}finally{await sql.end({timeout:2});}
}
class SyncError extends Error{}
async function ghl(token:string,method:string,path:string,body?:Obj,version="2021-07-28"){
 const r=await fetch("https://services.leadconnectorhq.com"+path,{method,headers:{Authorization:"Bearer "+token,Version:version,"Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw new SyncError("GHL HTTP "+r.status+" ("+method+" "+path.split("/")[1]+")");
 return await r.json() as Obj;
}
const formSource="Open House DIC 2026 - Miniform externo";
function normalizedPhone(value:unknown){return String(value??"").replace(/\D/g,"").replace(/^(?:521|52)(?=\d{10}$)/,"");}
async function resolveRegistrationContact(token:string,row:Row){
 // Exact lookup includes additional phone/email. Both Mexico number formats are checked;
 // an email-only match or conflicting IDs requires review, not an overwrite or duplicate.
 const lookup=async(filter:{phone:string}|{email:string})=>{
  const result=await ghl(token,"GET","/contacts/lookup?"+new URLSearchParams({locationId,limit:"20",...filter}),undefined,"v3");
  if(!Array.isArray(result.contacts)||result.nextCursor||result.contacts.some((c:Obj)=>!c.id||c.locationId!==locationId))throw new SyncError("Búsqueda de contactos incompleta; no se creó otro contacto.");
  return result.contacts as Obj[];
 };
 const [primary,legacy,emails]=await Promise.all([lookup({phone:"+52"+row.phone}),lookup({phone:"+521"+row.phone}),lookup({email:row.email})]);
 const phones=[...new Map([...primary,...legacy].map(c=>[String(c.id),c])).values()];
 const emailIds=[...new Set(emails.map(c=>String(c.id)))];
 if(phones.length>1||emailIds.length>1)throw new SyncError("Contactos duplicados por teléfono o correo; revisar manualmente.");
 if(phones.length===1){
  const c=phones[0];
  if(normalizedPhone(c.phone)!==row.phone||emailIds.some(id=>id!==String(c.id)))throw new SyncError("Teléfono y correo con identidades incompatibles; revisar.");
  return c;
 }
 if(emailIds.length)throw new SyncError("Correo existente con teléfono distinto; revisar antes de crear.");
 // Create only after successful empty lookups. No blind retry of an uncertain POST.
 const result=await ghl(token,"POST","/contacts/",{locationId,name:row.guardian,email:row.email,phone:"+52"+row.phone,source:formSource}, "v3");
 const c=result.contact;
 if(!c?.id||c.locationId!==locationId||normalizedPhone(c.phone)!==row.phone||String(c.email??"").toLowerCase()!==row.email.toLowerCase())throw new SyncError("Alta de contacto no verificable; revisar antes de reintentar.");
 return c as Obj;
}
function escapeHtml(v:string){return v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
export async function syncRegistration(id:string){
 const sql=db();
 try{
  const rows=await sql<Row[]>`update openhouse_dec2026.registrations set state='processing',updated_at=now() where id=${id} and state='pending' returning *`;
  const row=rows[0];if(!row)return;
  let cid:string|null=null,oid:string|null=null,nid:string|null=null;
  try{
   const token=await readToken(true);
   // A valid form may arrive without CTWA. Resolve existing contact or create safely.
   const c=await resolveRegistrationContact(token,row);
   cid=String(c.id);
   const issues:string[]=[];
   let observed:Obj|undefined;
   try{
    const result=await ghl(token,"POST","/opportunities/search",{locationId,limit:100,page:1,filters:[{field:"pipeline_id",operator:"eq",value:pipelineId},{field:"contact_id",operator:"eq",value:cid}]});
    if(!Array.isArray(result.opportunities)||!Number.isInteger(Number(result.total))||Number(result.total)!==result.opportunities.length||result.opportunities.some((o:Obj)=>o.pipelineId!==pipelineId||o.contactId!==cid||!o.id))throw new SyncError("Búsqueda de oportunidades no verificable.");
    const list=result.opportunities as Obj[];
    try{await storeDecAttributions(sql,list);}catch{/* Tracking must never block a valid registration. */}
    const ordered=[...list].sort((a,b)=>String(a.createdAt??"").localeCompare(String(b.createdAt??""))||String(a.id).localeCompare(String(b.id)));
    let existing=ordered[0];
    if(ordered.length>1){
     issues.push("Oportunidades duplicadas preexistentes; no se eliminaron.");
     const registered=ordered.filter(o=>[agendado,attended].includes(o.pipelineStageId));
     if(registered.length)existing=registered[0];
     else if(!ordered.every(o=>o.status==="open"&&early.has(o.pipelineStageId)))throw new SyncError("Duplicados con etapas incompatibles; no se modificaron.");
    }
    const name=(row.guardian+" | "+grades[row.grade]).slice(0,150);
    const verify=(o:Obj)=>o?.id&&o.pipelineId===pipelineId&&o.contactId===cid&&o.pipelineStageId===agendado;
    if(!existing){
     const created=await ghl(token,"POST","/opportunities/",{locationId,pipelineId,pipelineStageId:agendado,contactId:cid,name,status:"open",source:formSource});
     const o=created.opportunity??created;
     if(!verify(o))throw new SyncError("Alta GHL no verificable.");
     oid=String(o.id);observed=o;
    }else{
     oid=String(existing.id);observed=existing;
     if([agendado,attended].includes(existing.pipelineStageId)){
      // Already registered or attended: never move it backwards.
     }else if(existing.status==="open"&&early.has(existing.pipelineStageId)){
      const latest=await ghl(token,"GET","/opportunities/"+encodeURIComponent(oid));
      const current=latest.opportunity;
      if(!current||current.id!==oid||current.contactId!==cid||current.pipelineId!==pipelineId||current.status!=="open")throw new SyncError("Oportunidad cambió; revisar.");
      if(early.has(current.pipelineStageId)){
       const changed=await ghl(token,"PUT","/opportunities/"+encodeURIComponent(oid),{pipelineStageId:agendado,name});
       if(!verify(changed.opportunity??changed))throw new SyncError("Cambio de etapa no verificable.");
      }else if(![agendado,attended].includes(current.pipelineStageId))throw new SyncError("Etapa cambió; se conservó sin sobrescribir.");
     }else throw new SyncError("Etapa avanzada, distinta o cerrada conservada; revisar.");
    }
   }catch(e){issues.push(e instanceof SyncError?e.message:"Sincronización de oportunidad incierta; revisar.");}
   // The valid, stored form and unique phone match are the registration signal.
   // The tag is additive/idempotent and independent of duplicate opportunities or optional CRM notes.
   // Never use PUT contact with a tags array (it would replace unrelated tags).
   try{
    const tagged=await ghl(token,"POST","/contacts/"+encodeURIComponent(cid)+"/tags",{tags:[registrationTag]});
    if(!Array.isArray(tagged.tags)||!tagged.tags.some((tag:unknown)=>typeof tag==="string"&&tag.toLowerCase()===registrationTag))throw new SyncError("Etiqueta de registro no verificada.");
   }catch(e){
    // A timeout may have happened after GHL accepted the write. Read before declaring failure.
    const check=await ghl(token,"GET","/contacts/"+encodeURIComponent(cid));
    if(!Array.isArray(check.contact?.tags)||!check.contact.tags.some((tag:unknown)=>typeof tag==="string"&&tag.toLowerCase()===registrationTag))throw new SyncError("Etiqueta no verificada; "+issues.join(" "));
   }
   await sql`update openhouse_dec2026.registrations set tag_confirmed_at=coalesce(tag_confirmed_at,now()),contact_id=${cid},opportunity_id=${oid},updated_at=now() where id=${id} and state='processing'`;
   // A verified miniform registration is immediately available to December reception.
   // Preserve attendance and staff corrections; never move November rows or create duplicate walk-ins.
   if(cid!=="FBZaamMSEDYI15g7LAjR")try{
    await sql.begin(async tx=>{
     await tx`select pg_advisory_xact_lock(hashtextextended('milhano-openhouse-2026-12-11',0))`;
     await tx`insert into openhouse.families(event_key,ghl_contact_id,ghl_opportunity_id,name,phone,email,fields,reservation_slots,appointment_ids,dnd)
      select date '2026-12-11',${cid},${oid},${row.guardian},${"+52"+row.phone},${row.email},jsonb_build_object('nivel',${grades[row.grade]}::text,'miniform',true),array['11:00']::text[],'{}'::text[],${c.dnd===true}
      where not exists(select 1 from openhouse.families f where f.event_key=date '2026-12-11' and f.ghl_contact_id is distinct from ${cid} and (openhouse.phone10(f.phone)=${row.phone} or lower(f.email)=lower(${row.email})))
      on conflict(event_key,ghl_contact_id) do update set
       ghl_opportunity_id=case when openhouse.families.attendance='present' then coalesce(openhouse.families.ghl_opportunity_id,excluded.ghl_opportunity_id) else coalesce(excluded.ghl_opportunity_id,openhouse.families.ghl_opportunity_id) end,
       name=case when openhouse.families.corrected then openhouse.families.name else excluded.name end,
       phone=case when openhouse.families.corrected then openhouse.families.phone else excluded.phone end,
       email=case when openhouse.families.corrected then openhouse.families.email else excluded.email end,
       fields=coalesce(openhouse.families.fields,'{}'::jsonb)||excluded.fields,reservation_slots=array['11:00']::text[],dnd=excluded.dnd,updated_at=now()`;
    });
   }catch{/* The original receipt remains durable; admin can reconcile via Sincronizar GHL. */}
   try{
    const note=await ghl(token,"POST","/contacts/"+encodeURIComponent(cid)+"/notes",{title:"Open House DIC 2026 · Registro web",body:["Registro "+row.id,"Tutor: "+row.guardian,"Correo: "+row.email,"WhatsApp: +52"+row.phone,"Grado de interés: "+grades[row.grade],"Aviso aceptado: "+CONSENT_VERSION+" · "+new Date(row.consent_at).toISOString()].map(escapeHtml).join("<br>")});
    if(!note.note?.id)throw new SyncError("Nota CRM no verificable.");
    nid=String(note.note.id);
   }catch(e){issues.push(e instanceof SyncError?e.message:"Nota CRM incierta; revisar.");}
   if(observed){try{await storeDecAttributions(sql,[observed]);}catch{/* Analytics independent of tag. */}}
   const state=issues.length?"review":"confirmed";
   const detail="Etiqueta openhouse2_registrado verificada; entrega de WhatsApp no verificada."+(issues.length?" "+issues.join(" "):" Oportunidad y nota verificadas.");
   await sql`update openhouse_dec2026.registrations set state=${state},contact_id=${cid},opportunity_id=${oid},note_id=${nid},detail=${detail},updated_at=now() where id=${id} and state='processing'`;
  }catch(e){
   const detail=e instanceof SyncError?e.message:"API/credencial no disponible o resultado incierto; verificar antes de reintentar.";
   await sql`update openhouse_dec2026.registrations set state='review',contact_id=${cid},opportunity_id=${oid},note_id=${nid},detail=${detail},updated_at=now() where id=${id} and state='processing'`;
  }
 }finally{await sql.end({timeout:2});}
}
export async function listRegistrations(){
 const sql=db();try{return await sql<Row[]>`select * from openhouse_dec2026.registrations order by consent_at desc limit 1000`;}finally{await sql.end({timeout:2});}
}

/** Persist only unambiguous, campaign-specific opportunity evidence. Never replace an existing Ad ID. */
async function storeDecAttributions(sql:ReturnType<typeof db>,opps:Obj[]){
 const cohort=opps.flatMap(o=>o.pipelineId===pipelineId&&typeof o.id==="string"&&typeof o.contactId==="string"?[{pipeline_id:pipelineId,opportunity_id:o.id as string,contact_id:o.contactId as string,first_observed_at:o.createdAt&&!Number.isNaN(Date.parse(String(o.createdAt)))?new Date(o.createdAt).toISOString():null}]:[]);
 if(cohort.length)await sql`insert into public.milhano_campaign_members_v1 ${sql(cohort,"pipeline_id","opportunity_id","contact_id","first_observed_at")} on conflict(pipeline_id,opportunity_id) do nothing`;
 const rows=opps.flatMap(o=>{
  if(o.pipelineId!==pipelineId||typeof o.id!=="string"||typeof o.contactId!=="string")return [];
  const ids=[...new Set<string>((Array.isArray(o.attributions)?o.attributions:[]).map((a:Obj)=>String(a.utmAdId??"")).filter((id:string)=>Object.prototype.hasOwnProperty.call(ads,id)))];
  return ids.length===1?[{opportunity_id:o.id as string,contact_id:o.contactId as string,ad_id:ids[0]}]:[];
 });
 if(rows.length)await sql`insert into openhouse_dec2026.ad_attribution ${sql(rows,"opportunity_id","contact_id","ad_id")} on conflict(opportunity_id) do nothing`;
}
export async function getDecCampaignReport(){
 const sql=db();
 try{
  const token=await readToken();
  const opps:Obj[]=[];
  let expected:number|null=null;
  for(let page=1;page<=20;page++){
   const result=await ghl(token,"POST","/opportunities/search",{locationId,limit:100,page,filters:[{field:"pipeline_id",operator:"eq",value:pipelineId}]});
   if(!Array.isArray(result.opportunities)||!Number.isInteger(Number(result.total))||Number(result.total)<0||result.opportunities.some((o:Obj)=>o.pipelineId!==pipelineId||!o.contactId||!o.id))throw new Error("GHL incompleto");
   if(expected===null)expected=Number(result.total);
   if(expected!==Number(result.total))throw new Error("GHL cambió durante la consulta");
   opps.push(...result.opportunities);
   if(opps.length>=expected)break;
   if(!result.opportunities.length)throw new Error("Paginación incompleta");
  }
  if(opps.length!==expected||new Set(opps.map(o=>o.id)).size!==expected)throw new Error("Cohorte incompleta");
  await storeDecAttributions(sql,opps);
  const [attribution,regs,historical,milestones]=await Promise.all([
   sql<{opportunity_id:string;contact_id:string;ad_id:string}[]>`select opportunity_id,contact_id,ad_id from openhouse_dec2026.ad_attribution`,
   sql<{id:string;contact_id:string|null;opportunity_id:string|null;state:string;tag_confirmed_at:string|null}[]>`select id,contact_id,opportunity_id,state,tag_confirmed_at from openhouse_dec2026.registrations`,
   sql<{opportunity_id:string;contact_id:string;first_observed_at:string|null;contact_name:string|null}[]>`select m.opportunity_id,m.contact_id,m.first_observed_at,c.contact_name from public.milhano_campaign_members_v1 m left join public.milhano_contacts c on c.ghl_contact_id=m.contact_id where m.pipeline_id=${pipelineId} and m.contact_id is not null`,
   sql<{contact_id:string;trial_booked:boolean;trial_attended:boolean;feedback_booked:boolean;closed:boolean}[]>`with cohort as (select * from public.milhano_campaign_members_v1 where pipeline_id=${pipelineId} and contact_id is not null and first_observed_at is not null), ids as (
    select contact_id,opportunity_id,first_observed_at from cohort
    union
    select c.contact_id,l.downstream_opportunity_id,c.first_observed_at from cohort c join public.milhano_campaign_links_v1 l on l.pipeline_id=c.pipeline_id and l.opportunity_id=c.opportunity_id
   ), appointments as (
    select i.contact_id,bool_or(a.calendar_id='a0bvCaXgCdVwSrgPELza') trial_booked,bool_or(a.calendar_id='a0bvCaXgCdVwSrgPELza' and a.appointment_status='showed') trial_attended,bool_or(a.calendar_id='Vkw8NTh2ag1QyEzu962b') feedback_booked
    from ids i join public.vw_milhano_appointment_events_v22 a on coalesce(a.metric_opportunity_id,a.source_opportunity_id)=i.opportunity_id and a.ghl_contact_id=i.contact_id and a.date_added>=i.first_observed_at
    group by i.contact_id
   ), closed as (
    select distinct i.contact_id from ids i join public.vw_milhano_stage_events_metrics e on e.ghl_opportunity_id=i.opportunity_id and e.ghl_contact_id=i.contact_id and e.event_timestamp>=i.first_observed_at
    join public.milhano_v2_stage_map m on m.stage_id=e.to_stage_id and m.pipeline_id=e.pipeline_id and m.canonical_key='closer_closed_enrolled'
    where e.is_valid and not coalesce(e.is_inferred,false) and e.event_type='stage_change' and e.from_stage is not null and e.from_stage is distinct from e.to_stage
   ) select c.contact_id,coalesce(a.trial_booked,false) trial_booked,coalesce(a.trial_attended,false) trial_attended,coalesce(a.feedback_booked,false) feedback_booked,(d.contact_id is not null) closed
   from (select distinct contact_id from cohort) c left join appointments a using(contact_id) left join closed d using(contact_id)`
  ]);
  const lookup=new Map(attribution.map(a=>[a.opportunity_id,a]));
  const conversions=new Map(milestones.map(m=>[m.contact_id,m]));
  const liveCount=opps.length;
  const liveIds=new Set(opps.map(o=>String(o.id)));
  for(const m of historical)if(!liveIds.has(m.opportunity_id))opps.push({id:m.opportunity_id,contactId:m.contact_id,name:m.contact_name??"Contacto histórico",createdAt:m.first_observed_at,archived:true});
  const byContact=new Map<string,Obj[]>();
  for(const o of opps){const id=String(o.contactId);const list=byContact.get(id)??[];list.push(o);byContact.set(id,list);}
  const matched=new Set<string>();
  const members=[...byContact].map(([id,list])=>{
   const known=[...new Set(list.map(o=>lookup.get(String(o.id))).filter(a=>a?.contact_id===id).map(a=>a!.ad_id))];
   const adId=known.length===1?known[0]:null;
   const ids=new Set(list.map(o=>String(o.id)));
   const forms=regs.filter(r=>r.contact_id===id||!!r.opportunity_id&&ids.has(r.opportunity_id));
   forms.forEach(r=>matched.add(r.id));
   const stageRegistered=list.some(o=>[agendado,attended].includes(o.pipelineStageId));
   const conversion=conversions.get(id);
   return {id,opportunityId:String(list[0].id),name:String(list[0].name??"Sin nombre"),createdAt:String(list[0].createdAt??""),adId,adName:adId?(ads[adId]?.name??adId):"Sin atribución verificable",group:adId?(ads[adId]?.group??"Sin conjunto"):"Sin atribución",stage:list.some(o=>o.pipelineStageId===attended)?"Asistido":stageRegistered?"Agendado":list.some(o=>o.pipelineStageId==="536019b1-cebf-4098-ad7c-a9c10a9e0edc")?"New Lead":list.some(o=>o.pipelineStageId==="73a3dc50-d671-4680-8f1b-c9c9ef5f2285")?"No contesta":list.every(o=>o.archived)?"Fuera del pipeline":"Otra etapa",registered:forms.length>0,tagVerified:forms.some(r=>!!r.tag_confirmed_at),stageRegistered,attended:list.some(o=>o.pipelineStageId===attended),needsReview:forms.some(r=>r.state!=="confirmed"),trialBooked:!!conversion?.trial_booked,trialAttended:!!conversion?.trial_attended,feedbackBooked:!!conversion?.feedback_booked,closed:!!conversion?.closed,opportunities:list.length};
  });
  members.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
  const groups=new Map<string,{id:string;name:string;group:string;leads:number;registered:number;tagVerified:number;attended:number;trialBooked:number;trialAttended:number;feedbackBooked:number;closed:number}>();
  for(const [id,ad] of Object.entries(ads))groups.set(id,{id,...ad,leads:0,registered:0,tagVerified:0,attended:0,trialBooked:0,trialAttended:0,feedbackBooked:0,closed:0});
  groups.set("unknown",{id:"unknown",name:"Sin atribución verificable",group:"Sin atribución",leads:0,registered:0,tagVerified:0,attended:0,trialBooked:0,trialAttended:0,feedbackBooked:0,closed:0});
  for(const m of members){const g=groups.get(m.adId??"unknown")??groups.get("unknown")!;g.leads++;g.registered+=Number(m.registered);g.tagVerified+=Number(m.tagVerified);g.attended+=Number(m.attended);g.trialBooked+=Number(m.trialBooked);g.trialAttended+=Number(m.trialAttended);g.feedbackBooked+=Number(m.feedbackBooked);g.closed+=Number(m.closed);}
  return {opportunities:opps.length,liveOpportunities:liveCount,trialBooked:members.filter(m=>m.trialBooked).length,trialAttended:members.filter(m=>m.trialAttended).length,feedbackBooked:members.filter(m=>m.feedbackBooked).length,closed:members.filter(m=>m.closed).length,leads:members.length,attributed:members.filter(m=>m.adId).length,registered:members.filter(m=>m.registered).length,tagVerified:members.filter(m=>m.tagVerified).length,stageRegistered:members.filter(m=>m.stageRegistered).length,attended:members.filter(m=>m.attended).length,forms:regs.length,unlinked:regs.filter(r=>!matched.has(r.id)).length,review:regs.filter(r=>r.state!=="confirmed").length,groups:[...groups.values()].filter(g=>g.leads>0||g.id!=="120251376398910182").sort((a,b)=>b.leads-a.leads||a.group.localeCompare(b.group)||a.name.localeCompare(b.name)),members};
 }finally{await sql.end({timeout:2});}
}
