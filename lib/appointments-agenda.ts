import "server-only";
import postgres from "postgres";
import {readToken} from "@/lib/open-house-ghl";
import type {CurrentAppUser} from "@/lib/auth";
import {calendars,locationId,meridaDate,normalizedStatus,statuses} from "@/lib/appointments-types";
import type {AgendaRow,Opportunity,AuditEntry,Status} from "@/lib/appointments-types";

type Obj=Record<string,any>;
const dayMs=86400000;
function db(){
 const url=process.env.DATABASE_URL;
 if(!url)throw new Error("Conexión de datos no configurada.");
 return postgres(url,{max:1,connect_timeout:8,prepare:false,ssl:url.includes("localhost")?false:"require"});
}
const iso=(x:unknown)=>x&&Number.isFinite(Date.parse(String(x)))?new Date(String(x)).toISOString():null;
const str=(x:unknown)=>typeof x==="string"&&x.trim()?x.trim():null;
const phone10=(x:unknown)=>String(x??"").replace(/\D/g,"").replace(/^(?:521|52)(?=\d{10}$)/,"");
const sameTime=(a:unknown,b:unknown)=>!!iso(a)&&iso(a)===iso(b);
async function ghl(token:string,path:string,method="GET",body?:Obj){
 const r=await fetch("https://services.leadconnectorhq.com"+path,{method,headers:{Authorization:"Bearer "+token,Version:"2021-07-28","Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw new Error("GHL HTTP "+r.status);
 return await r.json() as Obj;
}
export function validateRange(from:string,to:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to))throw new Error("Fechas inválidas.");
 const start=Date.parse(from+"T00:00:00-06:00"),end=Date.parse(to+"T00:00:00-06:00")+dayMs;
 if(!Number.isFinite(start)||!Number.isFinite(end)||meridaDate(new Date(start))!==from||meridaDate(new Date(end-dayMs))!==to||end<=start||end-start>366*dayMs)throw new Error("Selecciona un rango válido de hasta 366 días.");
 return {start,end};
}
type EventRow={id:string;calendarId:string;contactId:string|null;title:string;start:string;end:string|null;bookedAt:string|null;status:string;live:boolean;syncedAt:string|null;ownerId:string|null;notes:string|null;address:string|null;sourceOpportunityId:string|null;recurring:boolean};
function liveEvent(e:Obj,calId:string,previous?:EventRow):EventRow|null{
 if(e.calendarId!==calId||e.locationId!==locationId||!str(e.id)||!str(e.contactId)||!iso(e.startTime))return null;
 return {id:e.id,calendarId:calId,contactId:e.contactId,title:str(e.title)??"Sin título",start:iso(e.startTime)!,end:iso(e.endTime),bookedAt:iso(e.dateAdded),status:normalizedStatus(e.appointmentStatus??e.appoinmentStatus),live:true,syncedAt:new Date().toISOString(),ownerId:str(e.assignedUserId),notes:str(e.notes??e.description),address:str(e.address),sourceOpportunityId:previous?.sourceOpportunityId??null,recurring:!!e.isRecurring};
}
export async function getAgenda(from:string,to:string,calendarKey:string){
 const {start,end}=validateRange(from,to);
 const selected=calendars.filter(c=>calendarKey==="all"||c.key===calendarKey);
 if(!selected.length)throw new Error("Calendario inválido.");
 const sql=db(),warnings:string[]=[];
 try{
  const ids=selected.map(c=>c.id);
  const replica=await sql<Obj[]>`select appointment_id,calendar_id,ghl_contact_id,ghl_opportunity_id,title,start_time,end_time,date_added,appointment_status,last_synced_at,assigned_user_id,address,notes,raw_payload->>'isRecurring' recurring from public.milhano_ghl_appointments where location_id=${locationId} and calendar_id in ${sql(ids)} and start_time>=${new Date(start).toISOString()}::timestamptz and start_time<${new Date(end).toISOString()}::timestamptz order by start_time,appointment_id`;
  const events=new Map<string,EventRow>(replica.map(a=>[String(a.appointment_id),{id:String(a.appointment_id),calendarId:a.calendar_id,contactId:str(a.ghl_contact_id),title:str(a.title)??"Sin título",start:iso(a.start_time)!,end:iso(a.end_time),bookedAt:iso(a.date_added),status:normalizedStatus(a.appointment_status),live:false,syncedAt:iso(a.last_synced_at),ownerId:str(a.assigned_user_id),notes:str(a.notes),address:str(a.address),sourceOpportunityId:str(a.ghl_opportunity_id),recurring:a.recurring==="true"}]));
  let token:string|null=null;
  try{token=await readToken();}catch{warnings.push("No se pudo obtener acceso de lectura a GHL. Se muestra la réplica.");}
  // Live range in 31-day chunks; avoid a fan-out for year-long historical browsing.
  if(token&&end-start<=93*dayMs){
   const ranges:Array<{calId:string;start:number;end:number}>=[];for(let a=start;a<end;a+=31*dayMs)for(const c of selected)ranges.push({calId:c.id,start:a,end:Math.min(end,a+31*dayMs)});
   const results=await Promise.allSettled(ranges.map(async r=>{
    const params=new URLSearchParams({locationId,calendarId:r.calId,startTime:String(r.start),endTime:String(r.end-1)});
    const result=await ghl(token!,"/calendars/events?"+params);
    if(!Array.isArray(result.events))throw new Error("Lista de eventos inválida.");
    const local:EventRow[]=[];
    for(const e of result.events){
     // Calendar blocks are not appointments.
     if(!e.contactId)continue;
     const row=liveEvent(e,r.calId,events.get(String(e.id)));
     if(!row||!row.status)throw new Error("Identidad de cita no verificable.");
     if(Date.parse(row.start)>=start&&Date.parse(row.start)<end)local.push(row);
    }
    return local;
   }));
   let failed=0;for(const result of results){if(result.status==="fulfilled"){for(const e of result.value)events.set(e.id,e);}else failed++;}
   if(failed)warnings.push("GHL no devolvió todos los calendarios/periodos ("+failed+" consultas). Los registros no verificados conservan la réplica.");
  }else if(token){warnings.push("Rango mayor de 93 días: se usa la réplica histórica. Acorta el periodo para consultar GHL en vivo.");}
  if(!events.size)return {rows:[] as AgendaRow[],warnings};
  const eventList=[...events.values()],eventIds=eventList.map(e=>e.id),contactIds=[...new Set(eventList.map(e=>e.contactId).filter((v):v is string=>!!v))];
  // Enrichment failures must never suppress actual appointments already retrieved.
  const enrichment=await Promise.allSettled([
   contactIds.length?sql<Obj[]>`select ghl_contact_id,contact_name,phone,email from public.milhano_contacts where ghl_contact_id in ${sql(contactIds)}`:Promise.resolve([]),
   contactIds.length?sql<Obj[]>`select ghl_opportunity_id,ghl_contact_id,opportunity_name,contact_name,phone,email,pipeline_name,current_stage,student_name,grade_interest,level,assigned_user,assigned_user_id from public.vw_milhano_opportunities_current where ghl_contact_id in ${sql(contactIds)} and (location_id=${locationId} or location_id is null) order by created_at desc nulls last`:Promise.resolve([]),
   sql<Obj[]>`select appointment_id,metric_opportunity_id,source_opportunity_id,attribution_mode from public.vw_milhano_appointment_events_v22 where appointment_id in ${sql(eventIds)}`,
   sql<Obj[]>`select 'pasadias' kind,t.id::text ref,t.ghl_appointment_id,t.phone,t.email,t.guardian_name,t.child_name,g.label grade,t.visit_date::text as visit_day,t.status,t.sync_state,null::timestamptz start_at from openhouse.trial_bookings t join openhouse.trial_grades g on g.code=t.grade_code where t.visit_date between ${from}::date and ${to}::date or t.ghl_appointment_id in ${sql(eventIds)} union all select 'retro',t.id::text,t.ghl_appointment_id,t.phone,t.email,t.guardian_name,t.child_name,g.label,t.visit_date::text,t.status,t.sync_state,t.start_at from openhouse.feedback_bookings t join openhouse.trial_grades g on g.code=t.grade_code where t.visit_date between ${from}::date and ${to}::date or t.ghl_appointment_id in ${sql(eventIds)}`,
   sql<Obj[]>`select appointment_id,actor_name,prior_status,requested_status,observed_status,outcome,created_at,detail from admissions_ops.appointment_status_audit where appointment_id in ${sql(eventIds)} order by created_at desc`,
   sql<Obj[]>`select appointment_id,appointment_status from public.milhano_appointment_status_overrides where appointment_id in ${sql(eventIds)}`,
  ]);
  const names=["contactos","oportunidades","vínculos canónicos","reservas QR","auditoría","overrides KPI"];
  const [contacts,opps,canonical,qr,audit,overrides]=enrichment.map((result,i)=>{
   if(result.status==="fulfilled")return result.value as Obj[];
   warnings.push("No se pudieron cargar "+names[i]+". Las citas se conservan visibles.");
   console.error("[citas] enrichment failed",names[i],(result.reason as {code?:string})?.code??"unknown");
   return [] as Obj[];
  });
  const contactMap=new Map(contacts.map(c=>[String(c.ghl_contact_id),c]));
  // Missing contact rows are frequent for Open House; query GHL in batches instead of using the appointment title.
  const missing=contactIds.filter(id=>!contactMap.get(id)?.contact_name||!contactMap.get(id)?.phone);
  if(token&&missing.length){
   try{for(let i=0;i<missing.length;i+=25){
    const batch=missing.slice(i,i+25);
    const result=await ghl(token,"/contacts/search","POST",{locationId,pageLimit:100,page:1,filters:[{group:"OR",filters:batch.map(id=>({field:"id",operator:"eq",value:id}))}]});
    if(!Array.isArray(result.contacts))throw new Error("Contactos no verificables.");
    for(const c of result.contacts){if(batch.includes(c.id)&&c.locationId===locationId)contactMap.set(c.id,{contact_name:str(c.name)??[c.firstName,c.lastName].filter(Boolean).join(" "),phone:str(c.phone),email:str(c.email)});}
   }}catch{warnings.push("Algunos contactos no están en la réplica y no se pudieron recuperar en vivo.");}
  }
  const canonicalById=new Map(canonical.map(v=>[v.appointment_id,v])),overrideById=new Map(overrides.map(v=>[v.appointment_id,v.appointment_status]));
  function oppView(o:Obj):Opportunity{return {id:o.ghl_opportunity_id,name:str(o.opportunity_name),pipeline:str(o.pipeline_name),stage:str(o.current_stage),student:str(o.student_name),grade:[str(o.grade_interest),str(o.level)].filter(Boolean).join(" · ")||null};}
  const rows:AgendaRow[]=eventList.map(e=>{
   const cal=calendars.find(c=>c.id===e.calendarId)!;
   const v=canonicalById.get(e.id);
   const related=opps.filter(o=>o.ghl_contact_id===e.contactId);
   const primaryId=v?.metric_opportunity_id??e.sourceOpportunityId;
   const primary=related.find(o=>o.ghl_opportunity_id===primaryId);
   const c=e.contactId?contactMap.get(e.contactId):undefined;
   const contactName=str(c?.contact_name)??str(primary?.contact_name)??str(related[0]?.contact_name);
   const phone=str(c?.phone)??str(primary?.phone)??str(related[0]?.phone),email=str(c?.email)??str(primary?.email)??str(related[0]?.email);
   const exact=qr.filter(q=>q.kind===cal.key&&q.ghl_appointment_id===e.id);
   const matching=qr.filter(q=>q.kind===cal.key&&!q.ghl_appointment_id&&q.visit_day===meridaDate(e.start)&&phone10(phone).length===10&&phone10(q.phone)===phone10(phone)&&q.status==="booked"&&(!q.start_at||sameTime(q.start_at,e.start)));
   // A phone/date match is displayed only when one appointment and one unlinked reservation remain.
   const sameDay=eventList.filter(a=>a.calendarId===e.calendarId&&a.contactId===e.contactId&&meridaDate(a.start)===meridaDate(e.start)&&!["cancelled","invalid"].includes(a.status));
   const q=exact.length===1?exact[0]:exact.length===0&&matching.length===1&&sameDay.length===1?matching[0]:undefined;
   const attribution=str(v?.attribution_mode)??(primary?"source_id":null);
   const direct=!!primary&&["direct","source_id"].includes(attribution??"");
   const child=str(q?.child_name)??(direct?str(primary?.student_name):null),grade=str(q?.grade)??(direct?oppView(primary!).grade:null);
   return {id:e.id,calendarId:e.calendarId,calendarKey:cal.key,calendarName:cal.label,contactId:e.contactId,contactName,phone,email,title:e.title,start:e.start,end:e.end,bookedAt:e.bookedAt,status:e.status||"unknown",live:e.live,syncedAt:e.syncedAt,guardian:str(q?.guardian_name),child,grade,identitySource:q?(exact.length===1?"Reserva QR · ID de cita":"Reserva QR · WhatsApp/fecha únicos"):direct?"Oportunidad vinculada":attribution==="sibling_rank"?"Vínculo por ranking de hermanos; verificar alumno":"Sin dato verificable",identityReview:!child||!grade||!!q&&exact.length!==1||!direct&&!!primary,opportunity:primary?oppView(primary):null,related:related.filter(o=>o.ghl_opportunity_id!==primary?.ghl_opportunity_id).map(oppView),attribution,override:str(overrideById.get(e.id)),qrLinked:exact.length>0,qrPossible:matching.length>0,qrState:str(q?.status),owner:str(primary?.assigned_user)??str(related.find(o=>o.assigned_user_id===e.ownerId)?.assigned_user),ownerId:e.ownerId,notes:e.notes,address:e.address,audit:audit.filter(a=>a.appointment_id===e.id).slice(0,15).map(a=>({actor_name:a.actor_name,prior_status:a.prior_status,requested_status:a.requested_status,observed_status:a.observed_status,outcome:a.outcome,created_at:iso(a.created_at)!,detail:a.detail})) as AuditEntry[]};
  });
  return {rows,warnings};
 }finally{await sql.end({timeout:2});}
}

export class AgendaConflict extends Error{}
export async function changeAppointmentStatus(user:CurrentAppUser,input:{id:string;calendarId:string;contactId:string;expected:string;expectedStart:string;expectedEnd:string|null;status:Status;confirm:boolean}){
 if(!["admin","advisor"].includes(user.role)||user.id==="basic-auth-fallback")throw new AgendaConflict("Sin permiso de escritura.");
 if(!/^[A-Za-z0-9_-]{5,100}$/.test(input.id)||!/^[A-Za-z0-9_-]{5,100}$/.test(input.contactId)||!calendars.some(c=>c.id===input.calendarId)||!statuses.some(s=>s.value===input.status)||!iso(input.expectedStart)||input.expectedEnd!==null&&!iso(input.expectedEnd))throw new AgendaConflict("Cita o estado inválidos.");
 const destructive=["cancelled","invalid"].includes(input.status);
 if(destructive&&!input.confirm)throw new AgendaConflict("Confirma la cancelación o invalidación.");
 const sql=db();let auditId:string|null=null,verified=false,writeStarted=false,observed:string|null=null;
 try{
  // A persisted claim avoids session locks across transaction-pooled database connections.
  await sql`update admissions_ops.appointment_status_audit set outcome='review',finished_at=now(),detail='Intento interrumpido; revisar GHL antes de otro cambio.' where appointment_id=${input.id} and outcome='pending' and created_at<now()-interval '5 minutes'`;
  const entry=await sql`insert into admissions_ops.appointment_status_audit(appointment_id,calendar_id,contact_id,actor_id,actor_name,prior_status,requested_status) values(${input.id},${input.calendarId},${input.contactId},${user.id},${user.displayName},${input.expected},${input.status}) on conflict(appointment_id) where outcome='pending' do nothing returning id`;
  if(!entry.length)throw new AgendaConflict("Otro usuario está modificando esta cita. Actualiza.");
  auditId=String(entry[0].id);
  const token=await readToken(true),path="/calendars/events/appointments/"+encodeURIComponent(input.id);
  const read=async()=>{const response=await ghl(token,path);const a=response.appointment??response.event??response;if(!a||a.id!==input.id||a.locationId!==locationId||a.calendarId!==input.calendarId||a.contactId!==input.contactId||!a.appointmentStatus||a.deleted||a.isRecurring)throw new AgendaConflict("La cita ya no coincide o pertenece a una serie. Ábrela en GHL.");return a as Obj;};
  const before=await read(),prior=normalizedStatus(before.appointmentStatus);
  if(prior!==input.expected||!sameTime(before.startTime,input.expectedStart)||(input.expectedEnd!==null&&!sameTime(before.endTime,input.expectedEnd)))throw new AgendaConflict("La fecha, hora o estado cambió en GHL. Actualiza antes de guardar.");
  if(prior===input.status){await sql`update admissions_ops.appointment_status_audit set outcome='verified',observed_status=${prior},finished_at=now(),detail='Sin cambio; ya estaba en el estado solicitado.' where id=${auditId}::uuid`;return {status:prior,mirror:false,message:"Ya estaba en ese estado en GHL."};}
  // Cancelling/reopening QR-backed dates needs coordinated availability changes. Do not release or reoccupy a slot implicitly.
  if(input.calendarId!==calendars[0].id&&(destructive||["cancelled","invalid"].includes(prior)))throw new AgendaConflict("Cancelación/reactivación de Pasadía o Retro requiere conciliación de cupos y agenda QR. Gestiona esa operación desde la agenda del Open House/GHL; aquí no se cambió nada.");
  writeStarted=true;
  // Status only; prevent duplicate notifications. No automated retry after an ambiguous write.
  try{await ghl(token,path,"PUT",{appointmentStatus:input.status,toNotify:false});}catch{/* Always verify against the source, even after an HTTP failure or timeout. */}
  const after=await read();observed=normalizedStatus(after.appointmentStatus);
  if(observed!==input.status||!sameTime(before.startTime,after.startTime)||!sameTime(before.endTime,after.endTime)||before.assignedUserId!==after.assignedUserId||before.title!==after.title)throw new Error("La lectura posterior no confirmó exclusivamente el cambio esperado.");
  verified=true;
  let mirror=false;
  try{
   // Preserve all local attribution and metric overrides. Only touch status evidence in the existing row.
   const changed=await sql`update public.milhano_ghl_appointments set appointment_status=${observed},raw_payload=coalesce(raw_payload,'{}'::jsonb)||jsonb_build_object('appointmentStatus',${observed}::text,'appoinmentStatus',${observed}::text),date_updated=coalesce(${iso(after.dateUpdated)}::timestamptz,date_updated),last_synced_at=now() where appointment_id=${input.id} and location_id=${locationId} and calendar_id=${input.calendarId} and ghl_contact_id=${input.contactId} and start_time=${iso(after.startTime)}::timestamptz and (appointment_status=${prior} or appointment_status=${observed}) and (date_updated is null or ${iso(after.dateUpdated)}::timestamptz is null or date_updated<=${iso(after.dateUpdated)}::timestamptz) returning appointment_id`;
   mirror=changed.length===1;
  }catch{/* Existing ingestion reconciles; don't claim the replica changed. */}
  await sql`update admissions_ops.appointment_status_audit set outcome='verified',observed_status=${observed},finished_at=now(),detail=${mirror?"GHL y réplica verificados; automatizaciones no solicitadas.":"GHL verificado; réplica pendiente de ingesta."} where id=${auditId}::uuid`;
  return {status:observed,mirror,message:mirror?"Estado verificado en GHL.":"Estado verificado en GHL; réplica pendiente de sincronización."};
 }catch(e){
  if(auditId){try{await sql`update admissions_ops.appointment_status_audit set outcome=${verified?"verified":writeStarted?"review":"rejected"},observed_status=${observed},finished_at=now(),detail=${verified?"GHL verificado; revisión de persistencia local.":writeStarted?"Resultado incierto: consulta GHL antes de reintentar.":"No se ejecutó ninguna escritura en GHL."} where id=${auditId}::uuid`;}catch{}}
  if(verified&&observed)return {status:observed,mirror:false,message:"GHL verificado; revisión de persistencia local."};
  if(e instanceof AgendaConflict&&!writeStarted)throw e;
  throw new Error("No se pudo confirmar el cambio. Revisa GHL y actualiza antes de intentar otra vez.");
 }finally{await sql.end({timeout:2});}
}
