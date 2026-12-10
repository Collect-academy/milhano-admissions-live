import "server-only";
import {createSupabaseAdmin} from "@/lib/supabase-admin";
import {readToken} from "@/lib/open-house-ghl";
import {listRegistrations,grades,DEC_PIPELINE_ID} from "@/lib/open-house-dec2026";
type Obj=Record<string,any>;
const locationId="ZzRtp9n8n76ARy99VzJc", pipelineId=DEC_PIPELINE_ID;
const agendado="679475e5-ee7d-4c64-ae99-ab8b24d838bd",attended="0e062585-61e3-4c3a-a025-8d53d35ffc77";
const early=new Set(["536019b1-cebf-4098-ad7c-a9c10a9e0edc","73a3dc50-d671-4680-8f1b-c9c9ef5f2285","b6be213e-ab25-4be2-b440-0973334bd486",agendado]);
const testContact="FBZaamMSEDYI15g7LAjR";
const phone10=(value:unknown)=>String(value??"").replace(/\D/g,"").replace(/^(?:521|52)(?=\d{10}$)/,"");
async function ghl(token:string,path:string,method="GET",body?:Obj,version="2021-07-28"){
 const r=await fetch("https://services.leadconnectorhq.com"+path,{method,headers:{Authorization:"Bearer "+token,Version:version,"Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("GHL HTTP "+r.status);
 return await r.json() as Obj;
}
async function opportunities(token:string,cid?:string){
 const rows:Obj[]=[];let total:number|null=null;
 for(let page=1;page<=50;page++){
  const filters=[{field:"pipeline_id",operator:"eq",value:pipelineId},...(cid?[{field:"contact_id",operator:"eq",value:cid}]:[])];
  const d=await ghl(token,"/opportunities/search","POST",{locationId,limit:100,page,filters});
  if(!Array.isArray(d.opportunities)||!Number.isInteger(Number(d.total))||Number(d.total)<0||d.opportunities.some((o:Obj)=>!o.id||!o.contactId||o.pipelineId!==pipelineId||cid&&o.contactId!==cid))throw Error("Pipeline diciembre incompleto.");
  if(total===null)total=Number(d.total);
  if(total!==Number(d.total))throw Error("Fuente cambió; reintenta lectura.");
  rows.push(...d.opportunities);
  if(rows.length>=total)break;
  if(!d.opportunities.length)throw Error("Paginación incompleta.");
 }
 if(rows.length!==total||new Set(rows.map(o=>o.id)).size!==total)throw Error("Oportunidades incompletas.");
 return rows;
}
export async function synchronizeDecember(actor:string){
 const token=await readToken(),opps=await opportunities(token);
 const ids=[...new Set<string>(opps.map(o=>String(o.contactId)))].filter(id=>id!==testContact);
 if(!ids.length||ids.length>5000)throw Error("Número de contactos inesperado.");
 const groups:Array<string[]>=[];for(let i=0;i<ids.length;i+=25)groups.push(ids.slice(i,i+25));
 const contacts=new Map<string,Obj>();
 for(const group of groups){
  const d=await ghl(token,"/contacts/search","POST",{locationId,pageLimit:100,page:1,filters:[{group:"OR",filters:group.map(id=>({field:"id",operator:"eq",value:id}))}]});
  if(!Array.isArray(d.contacts)||d.contacts.length!==group.length||d.contacts.some((c:Obj)=>!group.includes(c.id)||c.locationId!==locationId))throw Error("Contactos incompletos.");
  for(const c of d.contacts)contacts.set(c.id,c);
 }
 if(contacts.size!==ids.length)throw Error("Contactos incompletos.");
 const forms=await listRegistrations();
 const rows=ids.map(id=>{
  const c=contacts.get(id)!,list=opps.filter(o=>o.contactId===id),form=forms.find(r=>r.contact_id===id);
  const o=list.find(x=>x.id===form?.opportunity_id)??(list.length===1?list[0]:undefined);
  const registered=list.some(x=>[agendado,attended].includes(x.pipelineStageId))||!!form?.tag_confirmed_at;
  return {ghl_contact_id:id,ghl_opportunity_id:o?.id??null,name:form?.guardian||c.name||[c.firstName,c.lastName].filter(Boolean).join(" ")||"Sin nombre",phone:form?.phone||c.phone||"",email:form?.email||c.email||"",fields:{nivel:form?grades[form.grade]??null:null,miniform:!!form,opportunities:list.length},reservation_slots:registered?["11:00"]:[],appointment_ids:[],dnd:c.dnd===true};
 });
 const {data,error}=await createSupabaseAdmin().rpc("milhano_oh_dec_merge_v1",{p_rows:rows,p_actor:actor});
 if(error)throw Error("No se guardó la lista de diciembre.");
 return data;
}
async function exactContact(token:string,f:Obj){
 const lookup=async(params:Obj)=>{
  const d=await ghl(token,"/contacts/lookup?"+new URLSearchParams({locationId,limit:"20",...params}),"GET",undefined,"v3");
  if(!Array.isArray(d.contacts)||d.nextCursor||d.contacts.some((c:Obj)=>!c.id||c.locationId!==locationId))throw Error("Búsqueda incompleta; revisar.");
  return d.contacts as Obj[];
 };
 const ph=phone10(f.phone);if(ph.length!==10)throw Error("Teléfono inválido.");
 const [a,b,e]=await Promise.all([lookup({phone:"+52"+ph}),lookup({phone:"+521"+ph}),f.email?lookup({email:f.email}):Promise.resolve([])]);
 const phones=[...new Map([...a,...b].map(c=>[c.id,c])).values()],emails=[...new Set(e.map(c=>c.id))];
 if(phones.length>1||emails.length>1)throw Error("Coincidencias múltiples; revisar.");
 if(phones.length===1){
  if(phone10(phones[0].phone)!==ph||emails.some(id=>id!==phones[0].id)||f.contactId&&f.contactId!==phones[0].id)throw Error("Identidad en conflicto; revisar.");
  return phones[0];
 }
 if(emails.length||f.contactId)throw Error("Identidad existente no verificable; revisar.");
 const r=await ghl(token,"/contacts/","POST",{locationId,name:f.name,phone:"+52"+ph,...(f.email?{email:f.email}:{}),source:"Open House DIC 2026 - Walk-in"},"v3");
 const c=r.contact;
 if(!c?.id||c.locationId!==locationId||phone10(c.phone)!==ph||f.email&&String(c.email??"").toLowerCase()!==String(f.email).toLowerCase())throw Error("Alta de contacto no verificable.");
 return c;
}
async function changeStage(token:string,cid:string,oid:string){
 const path="/opportunities/"+encodeURIComponent(oid),match=(o:Obj)=>o?.id===oid&&o.contactId===cid&&o.pipelineId===pipelineId;
 const current=(await ghl(token,path)).opportunity;
 if(!match(current))return {status:"blocked",detail:"Contacto/pipeline no coincide."};
 if(current.pipelineStageId===attended)return {status:"submitted",detail:"Ya estaba en Asistido; no se volvió a escribir."};
 if(current.status!=="open"||!early.has(current.pipelineStageId))return {status:"blocked",detail:"Etapa cerrada, avanzada o no permitida; conservada."};
 // Read after the write even when the request result is ambiguous.
 try{await ghl(token,path,"PUT",{pipelineStageId:attended});}catch{}
 const actual=(await ghl(token,path)).opportunity;
 return match(actual)&&actual.pipelineStageId===attended?{status:"submitted",detail:"Asistido verificado; WhatsApp no verificado."}:{status:"review",detail:"Cambio no confirmado; revisar GHL antes de repetir."};
}
export async function dispatchDecember(id:string,retryActor:string|null=null){
 const db=createSupabaseAdmin();
 // Claim walk-in first: the ordinary stage claim would mark missing opportunity as blocked.
 const walk=await db.rpc("milhano_oh_dec_walkin_claim_v1",{p_id:id,p_actor:retryActor});
 if(walk.error)return {status:"review"};
 const claim=walk.data?.claimed?null:await db.rpc("milhano_oh_dec_stage_v1",{p_action:retryActor?"retry":"claim",p_id:id,p_actor:retryActor,p_result:null,p_detail:null});
 if(claim?.error)return {status:"review"};
 let result={status:"review",detail:"Resultado no verificable; revisar antes de repetir."};
 if(claim?.data?.claimed){
  try{const token=await readToken(true);result=await changeStage(token,claim.data.contactId,claim.data.opportunityId);}catch{}
 }else{
  // Only an explicitly created, present December walk-in may enter this branch.
  if(!walk.data?.claimed)return {status:claim?.data?.reason??walk.data?.reason??"Sin cambios"};
  try{
   const token=await readToken(true),c=await exactContact(token,walk.data);
   const attach=await db.rpc("milhano_oh_dec_walkin_link_v1",{p_id:id,p_contact:c.id,p_opportunity:null,p_dnd:c.dnd===true});
   if(attach.error||!attach.data?.ok)throw Error("Contacto ya vinculado a otra familia; revisar.");
   if(c.dnd===true){result={status:"blocked",detail:"Contacto DND; no se cambió etapa."};}
   else{
    const list=await opportunities(token,c.id);
    if(list.length>1)throw Error("Varias oportunidades diciembre; revisar.");
    let oid=list[0]?.id;
    if(!oid){
     const created=await ghl(token,"/opportunities/","POST",{locationId,pipelineId,pipelineStageId:attended,contactId:c.id,name:String(walk.data.name).slice(0,150),status:"open",source:"Open House DIC 2026 - Walk-in"});
     const o=created.opportunity??created;
     if(!o?.id||o.pipelineId!==pipelineId||o.contactId!==c.id||o.pipelineStageId!==attended)throw Error("Alta de oportunidad incierta.");
     oid=o.id;
    }
    const link=await db.rpc("milhano_oh_dec_walkin_link_v1",{p_id:id,p_contact:c.id,p_opportunity:oid,p_dnd:false});
    if(link.error||!link.data?.ok)throw Error("No se guardó vínculo local; revisar.");
    result=await changeStage(token,c.id,oid);
   }
  }catch(e){result={status:"review",detail:e instanceof Error?e.message.slice(0,150):"Alta incierta; revisar antes de repetir."};}
 }
 const saved=await db.rpc("milhano_oh_dec_stage_v1",{p_action:"finish",p_id:id,p_actor:null,p_result:result.status,p_detail:result.detail});
 return {status:saved.error||!saved.data?.ok?"review":result.status};
}
