import {NextResponse} from "next/server";
import {openHouseActor} from "@/lib/open-house";
import {syncTrialInterestNote} from "@/lib/open-house-trial-interest";
import {synchronizeQrAppointment} from "@/lib/open-house-appointment-sync";
export const dynamic="force-dynamic";
export const maxDuration=60;
const reply=(d:any,status=200)=>NextResponse.json(d,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 try{
  const origin=request.headers.get("origin");if(!origin||new URL(origin).host!==new URL(request.url).host)return reply({error:"Origen no autorizado."},403);
  const actor=await openHouseActor();if(!actor||actor.role!=="admin")return reply({error:"No autorizado."},403);
  const b=await request.json();
  if(b.type==="trial"&&b.mode==="interest_note"&&/^[0-9a-f-]{36}$/i.test(String(b.id))){const d=await syncTrialInterestNote(String(b.id),"admin",actor.id);return reply(d,d.ok?200:409);}
  if(!["trial","feedback"].includes(b.type)||!["sync","verify","link"].includes(b.mode)||!(/^[0-9a-f-]{36}$/i.test(String(b.id))))return reply({error:"Solicitud inválida."},400);
  const d=await synchronizeQrAppointment(b.type,b.id,b.mode,actor.id,{appointment_id:String(b.appointment_id??"").slice(0,150),start_at:String(b.start_at??"").slice(0,40)});
  return reply(d,d.ok?200:409);
 }catch{return reply({error:"No se pudo comprobar la cita. Revisa GHL antes de reintentar."},503);}
}
