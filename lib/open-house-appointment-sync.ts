import "server-only";
import {createSupabaseAdmin} from "@/lib/supabase-admin";
import {readToken} from "@/lib/open-house-ghl";
import {feedbackContact,feedbackSlots} from "@/lib/open-house-feedback-ghl";
const locationId="ZzRtp9n8n76ARy99VzJc";
const calendars={trial:"a0bvCaXgCdVwSrgPELza",feedback:"Vkw8NTh2ag1QyEzu962b"} as const;
type Kind=keyof typeof calendars;
type Obj=Record<string,any>;
class GhlError extends Error{constructor(public status:number){super("GHL HTTP "+status);}}
async function request(token:string,path:string,body?:Obj){
 const r=await fetch("https://services.leadconnectorhq.com"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,Version:body?"v3":"2021-07-28","Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw new GhlError(r.status);
 return await r.json() as Obj;
}
function title(kind:Kind,child:string,grade:string){
 const prefix=kind==="trial"?"PASADÍA — ":"Retroalimentación — ",suffix=" | "+grade;
 return prefix+child.slice(0,150-prefix.length-suffix.length)+suffix;
}
function norm(v:unknown){return String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();}
const isActive=(a:Obj)=>!a.deleted&&!["cancelled","canceled","invalid","noshow","no_show"].includes(String(a.appointmentStatus??"").toLowerCase());
const isConfirmed=(a:Obj)=>isActive(a)&&["confirmed","showed","completed"].includes(String(a.appointmentStatus??"").toLowerCase());
const eventObject=(d:Obj)=>d.appointment??d.event??d;
const sameTime=(a:Obj,c:Obj)=>Date.parse(a.startTime)===Date.parse(c.start_at)&&Date.parse(a.endTime)===Date.parse(c.end_at);
function exact(a:Obj,c:Obj,kind:Kind){return sameTime(a,c)&&(norm(a.title)===norm(title(kind,c.child,c.grade))||String(a.description??"").includes("Referencia "+c.reference));}
export async function synchronizeQrAppointment(kind:Kind,id:string,mode:"auto"|"sync"|"verify"|"link",actor:string|null=null,extra:Obj={}){
 const db=createSupabaseAdmin();
 const {data:c,error}=await db.rpc("milhano_oh_appointment_sync_v1",{p_action:"claim",p_payload:{type:kind,id,mode,request_id:extra.request_id,start_at:extra.start_at},p_actor:actor});
 if(error)throw new Error("No se pudo reclamar la reserva.");
 if(!c?.claimed)return {ok:false,error:c?.error??"No se pudo reclamar la reserva."};
 async function finish(state:string,detail:string,appointment_id?:string){
  const {data,error}=await db.rpc("milhano_oh_appointment_sync_v1",{p_action:"finish",p_payload:{type:kind,id,nonce:c.nonce,state,detail,appointment_id},p_actor:null});
  if(error||!data?.ok)return {ok:false,error:"Resultado no guardado. Verifica GHL antes de reintentar.",state:"review"};
  return {ok:true,state,detail,appointment_id:appointment_id??c.existing_id??null};
 }
 let sent=false;
 const canCreate=mode==="auto"||mode==="sync";
 try{
  const token=await readToken(canCreate);
  const contact=await feedbackContact(token,c);
  if(!contact)return await finish(canCreate?"failed":"review","No hay un contacto GHL único con ese teléfono; revisar en admisiones.");
  const calendarId=calendars[kind];
  const matchesContact=(a:Obj)=>a.calendarId===calendarId&&a.contactId===contact.id&&isActive(a);
  // Explicitly linking an existing appointment never sends or changes a reminder.
  if(mode==="link"||c.existing_id){
   const aid=String(c.existing_id??extra.appointment_id??"");
   if(!/^[A-Za-z0-9_-]{5,150}$/.test(aid))return await finish("review","ID de cita inválido.");
   const a=eventObject(await request(token,"/calendars/events/appointments/"+encodeURIComponent(aid)));
   if(a.id!==aid||!matchesContact(a)||!sameTime(a,c)||!isConfirmed(a))return await finish("review","Cita existente no coincide en calendario, contacto, fecha, horario o estado.");
   return await finish("confirmed","Cita existente verificada; no se creó otra.",aid);
  }
  const from=Date.parse("2026-12-01T00:00:00-06:00"),to=Date.parse("2027-02-01T00:00:00-06:00");
  const d=await request(token,"/calendars/events?"+new URLSearchParams({locationId,calendarId,startTime:String(from),endTime:String(to)}));
  if(!Array.isArray(d.events)||d.events.some((a:Obj)=>!a.id||a.calendarId!==calendarId||!a.contactId||!Number.isFinite(Date.parse(a.startTime))))throw new Error("Calendario incompleto");
  const active=d.events.filter(isActive) as Obj[];
  const candidates=active.filter(matchesContact);
  const found=candidates.filter(a=>exact(a,c,kind));
  if(found.length===1&&isConfirmed(found[0]))return await finish("confirmed","Cita existente verificada; no se creó otra.",String(found[0].id));
  if(found.length>0)return await finish("review","Coincidencia ambigua o no confirmada. No se creó otra cita.");
  const day=(a:Obj)=>new Date(Date.parse(a.startTime)-21600000).toISOString().slice(0,10);
  const ambiguous=candidates.filter(a=>{
   if(norm(a.title)===norm(title(kind,c.child,c.grade))||String(a.description??"").includes("Referencia "+c.reference))return true;
   if(day(a)!==c.date)return false;
   return !(kind==="trial"&&c.siblings.some((s:Obj)=>s.date===c.date&&(norm(a.title)===norm(title(kind,s.child,s.grade))||String(a.description??"").includes("Referencia "+s.reference))));
  });
  if(ambiguous.length)return await finish("review","Mismo contacto/fecha o alumno ya agendado. Revisar ID: "+ambiguous.map(a=>a.id).join(", "));
  if(!canCreate)return await finish("review","No se encontró una cita verificable. No se reenvió ningún POST.");
  if(kind==="trial"&&mode==="auto"&&active.some(a=>day(a)===c.date&&!c.known_ids.includes(a.id)))return await finish("failed","Hay citas externas no conciliadas ese día. Administración debe revisar el cupo.");
  if(kind==="feedback"){
   const days=await feedbackSlots(token,[c.date]);
   if(!days.some(d=>d.slots.some(s=>Date.parse(s.start_at)===Date.parse(c.start_at))))return await finish("failed","Horario no disponible en GHL.");
  }
  sent=true;
  const a=eventObject(await request(token,"/calendars/events/appointments",{calendarId,locationId,contactId:contact.id,startTime:c.start_at,endTime:c.end_at,title:title(kind,c.child,c.grade),description:"Open House 2026 · Referencia "+c.reference,appointmentStatus:"confirmed",ignoreDateRange:false,ignoreFreeSlotValidation:kind==="trial",toNotify:true}));
  if(!a.id||!matchesContact(a)||!sameTime(a,c)||!isConfirmed(a))return await finish("review","GHL no confirmó el resultado. Verifica antes de reintentar.");
  return await finish("confirmed","GHL confirmó la cita.",String(a.id));
 }catch(e){
  const failed=canCreate&&(!sent||(e instanceof GhlError&&[400,401,403,409,422].includes(e.status)));
  return await finish(failed?"failed":"review",e instanceof GhlError?e.message:"Respuesta no verificable. "+(sent?"No reintentar sin conciliar.":"Revisar integración."));
 }
}
