import "server-only";
import {createSupabaseAdmin} from "@/lib/supabase-admin";
import {readToken} from "@/lib/open-house-ghl";
import {feedbackContact,feedbackSlots} from "@/lib/open-house-feedback-ghl";
const locationId="ZzRtp9n8n76ARy99VzJc";
const calendars={trial:"a0bvCaXgCdVwSrgPELza",feedback:"Vkw8NTh2ag1QyEzu962b"} as const;
type Kind=keyof typeof calendars;
type Obj=Record<string,any>;
class GhlError extends Error{constructor(public status:number,detail:string){super(detail);}}
async function providerError(r:Response,operation:string){
 // Only known field/category names and a validated trace ID leave this helper.
 // Do not return arbitrary provider text, payloads, credentials or contact data.
 let data:Obj={};
 try{data=await r.json();}catch{/* non-JSON response */}
 const message=[data?.message,data?.error,data?.errors].flat(2).map(x=>typeof x==="string"?x:typeof x?.message==="string"?x.message:"").join(" ");
 const fields=["assignedUserId","calendarId","locationId","contactId","startTime","endTime","appointmentStatus","ignoreFreeSlotValidation","ignoreDateRange","meetingLocationId","meetingLocationType","title","description","toNotify"].filter(k=>new RegExp("\\b"+k+"\\b","i").test(message));
 const categories:Array<[RegExp,string]>=[[/already exists|duplicate|already booked/i,"cita duplicada"],[/time slot|free slot|availability|not available|outside.*hours|working hours/i,"horario/disponibilidad"],[/assigned.?user|team member|host/i,"responsable"],[/date range|minimum scheduling notice/i,"rango de fechas"],[/permission|forbidden|scope|unauthorized/i,"permisos"],[/required|must be|should not be empty|invalid|validation/i,"validación de datos"]];
 const reasons=categories.filter(([pattern])=>pattern.test(message)).map(([,label])=>label);
 const trace=typeof data?.traceId==="string"&&/^[a-f0-9-]{16,64}$/i.test(data.traceId)?data.traceId:"";
 return ["GHL HTTP "+r.status+" ("+operation+")",fields.length?"campos: "+fields.join(", "):"",reasons.length?reasons.join(", "):"",trace?"trace: "+trace:""].filter(Boolean).join(" · ").slice(0,290);
}
async function request(token:string,path:string,body?:Obj){
 const r=await fetch("https://services.leadconnectorhq.com"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,Version:body?"v3":"2021-07-28","Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw new GhlError(r.status,await providerError(r,body?"crear cita":path.includes("/free-slots")?"consultar cupos":path.startsWith("/calendars/events")?"consultar citas":"consultar calendario"));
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
// Recognize the temporary 07:00–07:30 CRM window as well as the required
// 06:45–07:15 window when reconciling; creation still verifies 06:45 strictly.
function existingTime(a:Obj,c:Obj,kind:Kind){
 return sameTime(a,c)||(kind==="trial"&&Date.parse(a.startTime)===Date.parse(c.date+"T07:00:00-06:00")&&Date.parse(a.endTime)===Date.parse(c.date+"T07:30:00-06:00"));
}
function exact(a:Obj,c:Obj,kind:Kind){return existingTime(a,c,kind)&&(norm(a.title)===norm(title(kind,c.child,c.grade))||String(a.description??"").includes("Referencia "+c.reference));}
export async function synchronizeQrAppointment(kind:Kind,id:string,mode:"auto"|"sync"|"verify"|"link",actor:string|null=null,extra:Obj={}){
 const db=createSupabaseAdmin();
 const {data:c,error}=await db.rpc("milhano_oh_appointment_sync_v1",{p_action:"claim",p_payload:{type:kind,id,mode,request_id:extra.request_id,start_at:extra.start_at},p_actor:actor});
 if(error)throw new Error("No se pudo reclamar la reserva.");
 if(!c?.claimed)return {ok:false,error:c?.error??"No se pudo reclamar la reserva."};
 // SQL claim owns the 06:45–07:15 local window. Never shift it to 07:00.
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
   if(a.id!==aid||!matchesContact(a)||!existingTime(a,c,kind)||!isConfirmed(a))return await finish("review","Cita existente no coincide en calendario, contacto, fecha, horario o estado.");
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
  if(!canCreate){
   // A fresh, successful calendar read found neither this student's booking
   // nor an ambiguous same-family booking. Explicit verification never POSTs.
   // If no existing id is bound, an admin can retry individually afterward.
   if(kind==="trial"&&mode==="verify"&&!c.existing_id&&c.oldstate==="review")
    return await finish("failed","No se encontró cita propia ni coincidencia ambigua. Puedes sincronizar individualmente.");
   return await finish("review","No se encontró una cita verificable. No se reenvió ningún POST.");
  }
  if(kind==="trial"&&mode==="auto"&&active.some(a=>day(a)===c.date&&!c.known_ids.includes(a.id)))return await finish("failed","Hay citas externas no conciliadas ese día. Administración debe revisar el cupo.");
  if(kind==="feedback"){
   const days=await feedbackSlots(token,[c.date]);
   if(!days.some(d=>d.slots.some(s=>Date.parse(s.start_at)===Date.parse(c.start_at))))return await finish("failed","Horario no disponible en GHL.");
  }
  const trialFields:Obj={};
  if(kind==="trial"){
   // Pasadía arrival and CRM start are both 06:45. GHL standard availability
   // is not the capacity authority for simultaneous school visits; SQL is.
   // Assign the one verified selected calendar host explicitly.
   const raw=await request(token,"/calendars/"+calendarId);
   const calendar=raw.calendar??raw;
   const hosts=Array.isArray(calendar.teamMembers)?calendar.teamMembers.filter((m:Obj)=>m.selected===true&&typeof m.userId==="string"&&m.userId):[];
   if(calendar.id!==calendarId||calendar.calendarType!=="round_robin"||calendar.isActive===false||hosts.length!==1)return await finish("failed","Configuración del calendario Pasadía cambió: revisar responsable antes de crear la cita.");
   trialFields.assignedUserId=hosts[0].userId;
   const start=c.date+"T06:45:00-06:00",end=c.date+"T07:15:00-06:00";
   if(Date.parse(start)!==Date.parse(c.start_at)||Date.parse(end)!==Date.parse(c.end_at))return await finish("failed","Fecha/hora local no coincide con la reserva.");
   trialFields.startTime=start;trialFields.endTime=end;
  }
  sent=true;
  const a=eventObject(await request(token,"/calendars/events/appointments",{calendarId,locationId,contactId:contact.id,startTime:c.start_at,endTime:c.end_at,title:title(kind,c.child,c.grade),description:"Open House "+(c.event_key??"2026")+" · Referencia "+c.reference,appointmentStatus:"confirmed",ignoreDateRange:kind==="trial",ignoreFreeSlotValidation:kind==="trial",toNotify:true,...trialFields}));
  if(!a.id||!matchesContact(a)||!sameTime(a,c)||!isConfirmed(a))return await finish("review","GHL no confirmó el resultado. Verifica antes de reintentar.");
  if(kind==="trial"){const verified=eventObject(await request(token,"/calendars/events/appointments/"+encodeURIComponent(String(a.id))));if(verified.id!==a.id||!matchesContact(verified)||!sameTime(verified,c)||!isConfirmed(verified))return await finish("review","GHL devolvió ID, pero la lectura posterior no coincidió. Revisar.",String(a.id));}
  return await finish("confirmed","GHL confirmó la cita.",String(a.id));
 }catch(e){
  const failed=canCreate&&(!sent||(e instanceof GhlError&&[400,401,403,409,422].includes(e.status)));
  return await finish(failed?"failed":"review",e instanceof GhlError?e.message:"Respuesta no verificable. "+(sent?"No reintentar sin conciliar.":"Revisar integración."));
 }
}
