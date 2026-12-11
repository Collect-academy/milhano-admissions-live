import { NextResponse, after } from "next/server";
import { oh, rateBucket } from "@/lib/open-house";
import {attachVerifiedFamily} from "@/lib/open-house-session";
import {dispatchDecember} from "@/lib/open-house-dec-operations";
export const dynamic = "force-dynamic";
export const maxDuration=60;
export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") && new URL(request.headers.get("origin")!).host !== new URL(request.url).host) return NextResponse.json({error:"Solicitud no válida."},{status:403});
    const b = await request.json();
    if (!["lookup","confirm"].includes(b.action)) return NextResponse.json({error:"Operación inválida."},{status:400});
    const data = await oh(b.action,{ id:String(b.id??"").slice(0,36), phone:String(b.phone??"").slice(0,25), email:String(b.email??"").slice(0,254), name:String(b.name??"").slice(0,150), ...(b.action==="confirm"&&b.actual_total!=null?{actual_total:b.actual_total}:{}), bucket:rateBucket(request) });
    // A successful durable check-in must not wait for a CRM request.
    if(b.action==="confirm"&&data.ok&&!data.already) after(async()=>{try{await dispatchDecember(String(b.id));}catch{console.error("[openhouse] deferred stage dispatch failed");}});
    const response=NextResponse.json(data,{status:data.error ? (data.code==="rate"?429:400) : 200,headers:{"Cache-Control":"no-store"}});
    if(b.action==="confirm"&&(data.ok||data.code==="preview_verified"))try{attachVerifiedFamily(response,String(b.id??""));}catch{console.error("[openhouse] optional profile session failed");}
    return response;
  } catch { return NextResponse.json({error:"No se pudo conectar. Acércate al equipo de registro."},{status:503}); }
}
