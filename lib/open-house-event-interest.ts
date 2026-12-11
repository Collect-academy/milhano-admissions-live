import "server-only";
import {createSupabaseAdmin} from "@/lib/supabase-admin";
import {readToken} from "@/lib/open-house-ghl";
import {feedbackContact} from "@/lib/open-house-feedback-ghl";
const esc=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>(({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"} as Record<string,string>)[c]??c));
export async function eventInterest(action:string,payload:Record<string,unknown>={},actor:string|null=null){
 const {data,error}=await createSupabaseAdmin().rpc("milhano_oh_event_interest_v1",{p_action:action,p_payload:payload,p_actor:actor});
 if(error)throw Error("No se pudo completar la operación de feedback.");
 return data;
}
export async function syncEventInterest(id:string,mode:"auto"|"admin",actor:string|null=null,phone?:string){
 const c=await eventInterest("claim",{id,mode,phone},actor);
 if(!c?.claimed)return {ok:false,error:c?.reason??c?.error??"Sin nota pendiente."};
 let contactId:string|undefined,sent=false;
 async function finish(state:string,noteId?:string){
  const d=await eventInterest("finish",{id,nonce:c.nonce,state,note_id:noteId,contact_id:contactId});
  return {ok:!!d?.ok&&state==="confirmed",state,error:state==="confirmed"&&d?.ok?undefined:"Nota pendiente de revisión en GHL."};
 }
 try{
  const token=await readToken(true),contact=await feedbackContact(token,c);
  if(!contact)return await finish("failed");
  contactId=String(contact.id);
  const body=["Feedback de familia · Open House diciembre 2026","¿Consideras a Milhano una opción? Tu feedback es necesario para que mejoremos.",c.feedback,"Referencia de feedback: "+c.reference].map(esc).join("<br>");
  sent=true;
  const r=await fetch("https://services.leadconnectorhq.com/contacts/"+encodeURIComponent(contactId)+"/notes",{method:"POST",headers:{Authorization:"Bearer "+token,Version:"2021-07-28","Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({title:"Feedback · Open House diciembre",body}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000)});
  if(!r.ok)return await finish([400,401,403,422].includes(r.status)?"failed":"review");
  const d=await r.json(),noteId=d?.note?.id;
  if(typeof noteId!=="string"||!noteId)return await finish("review");
  return await finish("confirmed",noteId);
 }catch{return await finish(sent?"review":"failed");}
}
