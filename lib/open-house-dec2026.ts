import "server-only";
import postgres from "postgres";
import { readToken } from "@/lib/open-house-ghl";
import { feedbackContact } from "@/lib/open-house-feedback-ghl";

export const CONSENT_VERSION = "oh-dic-2026-v1";
export const grades: Record<string,string> = {
 p1:"1° de Primaria",p2:"2° de Primaria",p3:"3° de Primaria",p4:"4° de Primaria",p5:"5° de Primaria",p6:"6° de Primaria",
 s1:"1° de Secundaria",s2:"2° de Secundaria",s3:"3° de Secundaria",prep:"Preparatoria"
};
const locationId="ZzRtp9n8n76ARy99VzJc";
const pipelineId="b1LWvtSjLQslRdEN2ZUl";
const agendado="679475e5-ee7d-4c64-ae99-ab8b24d838bd";
const early=new Set(["536019b1-cebf-4098-ad7c-a9c10a9e0edc","73a3dc50-d671-4680-8f1b-c9c9ef5f2285"]);
export const registrationClosed=()=>Date.now()>=Date.parse("2026-12-11T11:00:00-06:00");
type Input={phone:string;guardian:string;email:string;grade:string};
type Row=Input & {id:string;consent_at:Date|string;state:string;contact_id:string|null;opportunity_id:string|null;note_id:string|null;detail:string|null;updated_at:Date|string};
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
async function ghl(token:string,method:string,path:string,body?:Obj){
 const r=await fetch("https://services.leadconnectorhq.com"+path,{method,headers:{Authorization:"Bearer "+token,Version:"2021-07-28","Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw new SyncError("GHL HTTP "+r.status+" ("+method+" "+path.split("/")[1]+")");
 return await r.json() as Obj;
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
   // CTWA already creates the contact. Never create a second contact or match only by email.
   const c=await feedbackContact(token,{phone:row.phone});
   if(!c)throw new SyncError("Sin contacto único por WhatsApp; revisar manualmente.");
   cid=String(c.id);
   const result=await ghl(token,"POST","/opportunities/search",{locationId,limit:100,page:1,filters:[{field:"pipeline_id",operator:"eq",value:pipelineId},{field:"contact_id",operator:"eq",value:cid}]});
   if(!Array.isArray(result.opportunities)||!Number.isInteger(Number(result.total))||Number(result.total)!==result.opportunities.length||result.opportunities.some((o:Obj)=>o.pipelineId!==pipelineId||o.contactId!==cid||!o.id))throw new SyncError("Búsqueda de oportunidades no verificable.");
   if(result.opportunities.length>1)throw new SyncError("Múltiples oportunidades en diciembre; revisar.");
   const existing=result.opportunities[0] as Obj|undefined;
   if(existing){oid=String(existing.id);if(existing.status!=="open"&&!["won"].includes(String(existing.status)))throw new SyncError("Oportunidad cerrada; no se reabre.");}
   // Do not overwrite global contact name/email, other campaigns or old consent fields.
   // Campaign data is recorded in the new opportunity and a dated CRM note.
   const note=await ghl(token,"POST","/contacts/"+encodeURIComponent(cid)+"/notes",{title:"Open House DIC 2026 · Registro web",body:["Registro "+row.id,"Tutor: "+row.guardian,"Correo: "+row.email,"WhatsApp: +52"+row.phone,"Grado de interés: "+grades[row.grade],"Aviso aceptado: "+CONSENT_VERSION+" · "+new Date(row.consent_at).toISOString()].map(escapeHtml).join("<br>")});
   if(!note.note?.id)throw new SyncError("Nota CRM no verificable.");
   nid=String(note.note.id);
   const name=(row.guardian+" | "+grades[row.grade]).slice(0,150);
   const verify=(o:Obj)=>o?.id&&o.pipelineId===pipelineId&&o.contactId===cid&&o.pipelineStageId===agendado;
   if(!existing){
    const created=await ghl(token,"POST","/opportunities/",{locationId,pipelineId,pipelineStageId:agendado,contactId:cid,name,status:"open"});
    const o=created.opportunity??created;
    if(!verify(o))throw new SyncError("Alta GHL no verificable.");
    oid=String(o.id);
   }else if(existing.status==="open"&&early.has(existing.pipelineStageId)){
    // Re-read immediately before a stage change; never move advanced stages backwards.
    const latest=await ghl(token,"GET","/opportunities/"+encodeURIComponent(String(existing.id)));
    const current=latest.opportunity;
    if(!current||current.id!==oid||current.contactId!==cid||current.pipelineId!==pipelineId||current.status!=="open")throw new SyncError("Oportunidad cambió; revisar.");
    if(early.has(current.pipelineStageId)){
     const changed=await ghl(token,"PUT","/opportunities/"+encodeURIComponent(String(existing.id)),{pipelineStageId:agendado,name});
     if(!verify(changed.opportunity??changed))throw new SyncError("Cambio de etapa no verificable.");
    }else if(current.pipelineStageId!==agendado)throw new SyncError("La etapa cambió; se conservó sin sobrescribir.");
   }else if(existing.pipelineStageId!==agendado){
    throw new SyncError("Etapa distinta de Agendado conservada; revisar registro.");
   }
   await sql`update openhouse_dec2026.registrations set state='confirmed',contact_id=${cid},opportunity_id=${oid},note_id=${nid},detail='Registro y oportunidad verificados; entrega de WhatsApp no verificada.',updated_at=now() where id=${id} and state='processing'`;
  }catch(e){
   const detail=e instanceof SyncError?e.message:"API/credencial no disponible o resultado incierto; verificar antes de reintentar.";
   await sql`update openhouse_dec2026.registrations set state='review',contact_id=${cid},opportunity_id=${oid},note_id=${nid},detail=${detail},updated_at=now() where id=${id} and state='processing'`;
  }
 }finally{await sql.end({timeout:2});}
}
export async function listRegistrations(){
 const sql=db();try{return await sql<Row[]>`select * from openhouse_dec2026.registrations order by consent_at desc limit 1000`;}finally{await sql.end({timeout:2});}
}
