import "server-only";
import {createSupabaseAdmin} from "@/lib/supabase-admin";
import {readToken} from "@/lib/open-house-ghl";
import {feedbackContact} from "@/lib/open-house-feedback-ghl";
function escapeHtml(s:unknown){return String(s??"").replace(/[&<>"']/g,c=>(({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"} as Record<string,string>)[c]??c));}
export async function syncTrialInterestNote(id:string,mode:"auto"|"admin",actor:string|null=null,requestId?:string){
 const db=createSupabaseAdmin();
 const {data:c,error}=await db.rpc("milhano_oh_trial_interest_note_v1",{p_action:"claim",p_payload:{id,mode,request_id:requestId},p_actor:actor});
 if(error)return {ok:false,error:"No se pudo reclamar la nota."};
 if(!c?.claimed)return {ok:false,error:c?.reason??c?.error??"Sin nota pendiente."};
 async function finish(state:string,noteId?:string){
  const {data,error}=await db.rpc("milhano_oh_trial_interest_note_v1",{p_action:"finish",p_payload:{id,nonce:c.nonce,state,note_id:noteId},p_actor:null});
  return {ok:!error&&!!data?.ok&&state==="confirmed",state,error:error||!data?.ok?"Resultado no guardado; revisar GHL antes de repetir.":state==="failed"?"Nota pendiente: revisar contacto o permisos.":state==="review"?"Resultado incierto: revisar notas GHL antes de repetir.":undefined};
 }
 let sent=false;
 try{
  const token=await readToken(true),contact=await feedbackContact(token,c);
  if(!contact)return await finish("failed");
  const body=["Feedback de familia · Pasadía", "Open House: "+(c.event_key??"Sin evento vinculado"), "Alumno: "+c.child,"Fecha de Pasadía: "+c.date,"Referencia de reserva: "+c.reference,"¿Consideras a Milhano una opción? Tu feedback es necesario para que mejoremos.",c.feedback].map(escapeHtml).join("<br>");
  sent=true;
  const response=await fetch("https://services.leadconnectorhq.com/contacts/"+encodeURIComponent(contact.id)+"/notes",{method:"POST",headers:{Authorization:"Bearer "+token,Version:"2021-07-28","Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({title:"Feedback · Pasadía Milhano",body}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000)});
  if(!response.ok)return await finish([400,401,403,422].includes(response.status)?"failed":"review");
  const data=await response.json(),noteId=data?.note?.id;
  if(typeof noteId!=="string"||!noteId)return await finish("review");
  return await finish("confirmed",noteId);
 }catch{return await finish(sent?"review":"failed");}
}
