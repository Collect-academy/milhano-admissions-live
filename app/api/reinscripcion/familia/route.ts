import { NextRequest, NextResponse } from "next/server";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const cookie="milhano_family_reenroll";
const hash=(v:string)=>createHash("sha256").update(v).digest("hex");
function json(v:unknown,status=200){return NextResponse.json(v,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});}
async function rpc(action:string,payload:Record<string,unknown>){const {data,error}=await createSupabaseAdmin().rpc("milhano_reenroll_family_v1",{p_action:action,p_payload:payload});if(error)throw new Error("Database error");return data;}
function respond(data:{error?:string}){if(!data?.error)return json(data);const messages:Record<string,[string,number]>={closed:["El formulario aún no está disponible.",503],session:["Tu sesión ha expirado. Ingresa nuevamente.",401],rate:["Demasiados intentos. Intenta en 15 minutos.",429],invalid:["Verifica el código o los datos ingresados.",400]};const [message,status]=messages[data.error]||["No se pudo completar la solicitud.",400];return json({error:message},status);}
export async function GET(req:NextRequest){const t=req.cookies.get(cookie)?.value;if(!t)return json({error:"Ingresa tu código familiar."},401);try{return respond(await rpc("get",{token:hash(t)}));}catch{return json({error:"Servicio temporalmente no disponible."},503);}}
export async function POST(req:NextRequest){try{
const origin=req.headers.get("origin");if(!origin||new URL(origin).host!==req.headers.get("host")||!req.headers.get("content-type")?.startsWith("application/json"))return json({error:"Solicitud inválida."},403);
const raw=await req.text();if(raw.length>12000)return json({error:"Solicitud demasiado grande."},413);
const b=JSON.parse(raw);const old=req.cookies.get(cookie)?.value;
if(b.action==="login"){const code=typeof b.code==="string"?b.code.trim().toUpperCase():"";if(!/^[A-Z0-9-]{14}$/.test(code))return json({error:"Verifica tu código familiar."},400);
const key=process.env.SUPABASE_SECRET_KEY;if(!key)throw new Error("Missing secret");
const h=(v:string)=>createHmac("sha256",key).update("reenrollment:"+v).digest("hex");
const token=randomBytes(32).toString("base64url");
const data=await rpc("login",{code,token:hash(token),ip:h(req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()||"shared"),code_hash:h(code)});
const response=respond(data);if(!data?.error){response.cookies.set(cookie,token,{httpOnly:true,secure:true,sameSite:"strict",path:"/api/reinscripcion/familia",maxAge:1800});}return response;}
if(!old)return json({error:"Ingresa tu código familiar."},401);
if(b.action==="logout"){await rpc("logout",{token:hash(old)});const r=json({ok:true});r.cookies.set(cookie,"",{httpOnly:true,secure:true,sameSite:"strict",path:"/api/reinscripcion/familia",maxAge:0});return r;}
if(b.action==="save")return respond(await rpc("save",{token:hash(old),decision:b.decision,respondent:b.respondent,month:b.month,reason:b.reason,feedback:b.feedback,ack:b.ack===true}));
return json({error:"Solicitud inválida."},400);
}catch{return json({error:"No se pudo completar la solicitud. Vuelve a intentar."},503);}}
