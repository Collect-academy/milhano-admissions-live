import { NextRequest, NextResponse } from "next/server";
import { getCurrentAppUser,isSupabaseAuthConfigured } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
import { csv,xlsx,surveyRows,surveyLabels,type FamilyExportRow } from "@/lib/reenrollment-export";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function GET(req:NextRequest){
 try{
 if(!isSupabaseAuthConfigured())return NextResponse.json({error:"Acceso no autorizado."},{status:403,headers});
 const user=await getCurrentAppUser();if(!user||!["admin","viewer"].includes(user.role))return NextResponse.json({error:"Acceso no autorizado."},{status:403,headers});
 const admin=createSupabaseAdmin();
 const {data:access,error:accessError}=await admin.from("milhano_student_module_access").select("can_access").eq("app_user_id",user.id).maybeSingle();
 if(accessError||!access?.can_access)return NextResponse.json({error:"Acceso no autorizado."},{status:403,headers});
 const format=req.nextUrl.searchParams.get("format")||"xlsx", status=req.nextUrl.searchParams.get("status")||"all";
 if(!["csv","xlsx"].includes(format)||(status!=="all"&&!Object.prototype.hasOwnProperty.call(surveyLabels,status)))return NextResponse.json({error:"Formato o filtro inválido."},{status:400,headers});
 const {data,error}=await admin.rpc("milhano_reenroll_family_v1",{p_action:"admin_list",p_payload:{}});
 if(error||!Array.isArray(data))return NextResponse.json({error:"No se pudieron consultar las respuestas."},{status:503,headers});
 const rows=surveyRows(data as FamilyExportRow[],status);
 const date=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Merida",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()).replace(/[^0-9-]/g,"-");
 const file="reinscripcion-anticipada-2027-2028-"+status+"-"+date+"."+format;
 const body=format==="csv"?csv(rows):Uint8Array.from(xlsx(rows));
 return new NextResponse(body,{headers:{...headers,"Content-Type":format==="csv"?"text/csv; charset=utf-8":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="'+file+'"'}});
 }catch{return NextResponse.json({error:"No se pudo generar la exportación."},{status:503,headers});}
}
