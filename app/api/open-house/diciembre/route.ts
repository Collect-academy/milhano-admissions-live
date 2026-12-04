import {NextResponse,after} from "next/server";
import {rateBucket} from "@/lib/open-house";
import {parseInput,saveRegistration,syncRegistration,registrationClosed} from "@/lib/open-house-dec2026";
export const dynamic="force-dynamic";
export const maxDuration=60;
function response(body:Record<string,unknown>,status=200){return NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(request:Request){
 try{
  const origin=request.headers.get("origin");
  if(!origin||new URL(origin).host!==new URL(request.url).host)return response({error:"Solicitud no válida."},403);
  if(registrationClosed())return response({error:"El registro en línea ha cerrado."},410);
  if(!request.headers.get("content-type")?.startsWith("application/json")||Number(request.headers.get("content-length")||0)>8192)return response({error:"Solicitud inválida."},400);
  const raw=await request.text();if(raw.length>8192)return response({error:"Solicitud inválida."},400);
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return response({error:"Solicitud inválida."},400);}
  const input=parseInput(parsed);if(!input)return response({error:"Revisa los datos y acepta el aviso de privacidad."},400);
  const saved=await saveRegistration(input,rateBucket(request));
  if(saved.limited)return response({error:"Demasiados intentos. Intenta de nuevo en unos minutos."},429);
  if(saved.id){const id=saved.id;after(async()=>{try{await syncRegistration(id);}catch{/* receipt remains available for manual reconciliation */}});}
  // Same response for repeats; no existing contact information is exposed.
  return response({ok:true});
 }catch{return response({error:"No pudimos recibir tu registro. Intenta nuevamente."},503);}
}
