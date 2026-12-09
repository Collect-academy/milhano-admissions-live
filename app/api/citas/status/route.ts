import {NextResponse} from "next/server";
import {getCurrentAdmissionsAppUser} from "@/lib/auth";
import {AgendaConflict,changeAppointmentStatus} from "@/lib/appointments-agenda";
import {statuses} from "@/lib/appointments-types";
import type {Status} from "@/lib/appointments-types";
export const dynamic="force-dynamic";
export const maxDuration=60;
function reply(data:unknown,status=200){return NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(request:Request){
 try{
  const origin=request.headers.get("origin");
  if(!origin||new URL(origin).origin!==new URL(request.url).origin)return reply({error:"Origen no autorizado."},403);
  const user=await getCurrentAdmissionsAppUser();
  if(!user||!["admin","advisor"].includes(user.role)||user.id==="basic-auth-fallback")return reply({error:"No autorizado."},403);
  const b=await request.json();
  if(!b||!["id","calendarId","contactId","expected","expectedStart","status"].every(k=>typeof b[k]==="string"&&b[k].length<=100)||!(b.expectedEnd===null||typeof b.expectedEnd==="string"&&b.expectedEnd.length<=100)||!statuses.some(s=>s.value===b.status))return reply({error:"Solicitud inválida."},400);
  const data=await changeAppointmentStatus(user,{id:b.id,calendarId:b.calendarId,contactId:b.contactId,expected:b.expected,expectedStart:b.expectedStart,expectedEnd:b.expectedEnd,status:b.status as Status,confirm:b.confirm===true});
  return reply(data);
 }catch(e){if(e instanceof AgendaConflict)return reply({error:e.message},409);return reply({error:"No se confirmó el cambio. Actualiza y verifica en GHL antes de reintentar."},502);}
}
