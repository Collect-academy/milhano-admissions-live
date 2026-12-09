import {DashboardLayout} from "@/components/dashboard-layout";
import {requireAdmissionsAppUser} from "@/lib/auth";
import {getAgenda,validateRange} from "@/lib/appointments-agenda";
import {meridaDate,calendars,statuses} from "@/lib/appointments-types";
import Agenda from "@/components/appointments-agenda";
export const dynamic="force-dynamic";
export const maxDuration=60;
type Params=Record<string,string|string[]|undefined>;
const first=(v:string|string[]|undefined)=>Array.isArray(v)?v[0]??"":v??"";
export default async function CitasPage({searchParams}:{searchParams:Promise<Params>}){
 const user=await requireAdmissionsAppUser(),p=await searchParams;
 const today=meridaDate(new Date()),now=new Date(today+"T12:00:00-06:00");
 const monday=new Date(now.getTime()-((now.getUTCDay()+6)%7)*86400000),sunday=new Date(monday.getTime()+6*86400000);
 let from=first(p.from)||meridaDate(monday),to=first(p.to)||meridaDate(sunday),rangeError="";
 try{validateRange(from,to);}catch{rangeError="Rango inválido. Selecciona fechas válidas (máximo 366 días).";from=meridaDate(monday);to=meridaDate(sunday);}
 const calendar=calendars.some(c=>c.key===first(p.calendar))?first(p.calendar):"all";
 const status=statuses.some(s=>s.value===first(p.status))?first(p.status):"all";
 const sort=first(p.sort)==="desc"?"desc":"asc",q=first(p.q).slice(0,160);
 let result:Awaited<ReturnType<typeof getAgenda>>|null=null;
 try{result=await getAgenda(from,to,"all");}catch(error){console.error("[citas] load failed",(error as {code?:string})?.code??"unknown");}
 return <DashboardLayout eyebrow="Milhano · Admisiones" title="Citas" subtitle="School Tours, Pasadías y Retroalimentación en una sola agenda." statusLabel="GHL · Hora de Mérida">
  {rangeError?<p role="alert">{rangeError}</p>:null}
  <Agenda initialRows={result?.rows??[]} warnings={result?.warnings??["No se pudo cargar la agenda. Actualiza para reintentar; no se infieren ceros."]} unavailable={!result} from={from} to={to} initialCalendar={calendar} initialStatus={status} initialSort={sort} initialQuery={q} canEdit={["admin","advisor"].includes(user.role)&&user.id!=="basic-auth-fallback"}/>
 </DashboardLayout>;
}
