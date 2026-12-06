import {getCurrentAppUser,isSupabaseAuthConfigured} from "@/lib/auth";
import {listRegistrations,grades} from "@/lib/open-house-dec2026";
export const dynamic="force-dynamic";
export default async function Page(){
 if(!isSupabaseAuthConfigured())return <main style={{padding:24}}>Acceso no disponible.</main>;
 const user=await getCurrentAppUser();
 if(!user||user.role!=="admin")return <main style={{padding:24}}>Acceso exclusivo de administración.</main>;
 try{
  const rows=await listRegistrations();
  return <main style={{padding:24}}><h1>Open House DIC 2026 · Registros</h1><p>Recibidos: {rows.length} (máximo 1,000) · Etiqueta verificada: {rows.filter(r=>!!r.tag_confirmed_at).length} · Sincronización completa: {rows.filter(r=>r.state==="confirmed").length} · Por revisar: {rows.filter(r=>r.state!=="confirmed").length}</p><p>Los registros pendientes, en procesamiento o en revisión requieren verificación en GHL antes de cualquier alta manual; no se reintentan automáticamente.</p><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}><thead><tr>{["Tutor","WhatsApp","Correo","Grado","Consentimiento (Mérida)","Estado","Tag verificada","Oportunidad GHL","Detalle"].map(s=><th key={s} style={{padding:8}}>{s}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} style={{borderTop:"1px solid #ddd"}}><td style={{padding:8}}>{r.guardian}</td><td>{r.phone}</td><td>{r.email}</td><td>{grades[r.grade]}</td><td>{new Date(r.consent_at).toLocaleString("es-MX",{timeZone:"America/Merida"})}</td><td>{r.state}</td><td>{r.tag_confirmed_at?new Date(r.tag_confirmed_at).toLocaleString("es-MX",{timeZone:"America/Merida"}):"—"}</td><td>{r.opportunity_id??"—"}</td><td>{r.detail??"—"}</td></tr>)}</tbody></table></div></main>;
 }catch{return <main style={{padding:24}}>No fue posible consultar los registros.</main>;}
}
