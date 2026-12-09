"use client";
import {useEffect,useMemo,useRef,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {ExternalLink,RefreshCw,Search,ChevronLeft,ChevronRight,X,Copy,AlertCircle} from "lucide-react";
import {calendars,statuses,statusLabel,contactLink,opportunityLink,calendarLink} from "@/lib/appointments-types";
import type {AgendaRow,Status,Opportunity} from "@/lib/appointments-types";
import s from "./appointments-agenda.module.css";

type Props={initialRows:AgendaRow[];warnings:string[];unavailable:boolean;from:string;to:string;initialCalendar:string;initialStatus:string;initialSort:string;initialQuery:string;canEdit:boolean};
const dateFmt=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Merida",day:"numeric",month:"short",weekday:"short"});
const timeFmt=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Merida",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const fullFmt=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Merida",dateStyle:"medium",timeStyle:"short"});
const fmt=(d:string|null)=>d?fullFmt.format(new Date(d)):"Sin dato";
const norm=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const PAGE=50;
function GhlLink({href,children,title}:{href:string;children:React.ReactNode;title?:string}){
 return <a className={s.ghlLink} href={href} target="_blank" rel="noopener noreferrer" title={title}>{children}<ExternalLink size={12} aria-hidden="true"/></a>;
}
function OppLink({opp}:{opp:Opportunity}){return <GhlLink href={opportunityLink(opp.id)} title="Abrir oportunidad en GHL">{opp.name||opp.id}</GhlLink>;}
export default function Agenda(props:Props){
 const router=useRouter();const [pending,startTransition]=useTransition();
 const [rows,setRows]=useState(props.initialRows),[from,setFrom]=useState(props.from),[to,setTo]=useState(props.to),[calendar,setCalendar]=useState(props.initialCalendar),[status,setStatus]=useState(props.initialStatus),[sort,setSort]=useState(props.initialSort),[query,setQuery]=useState(props.initialQuery),[page,setPage]=useState(1);
 const [selected,setSelected]=useState<string|null>(null),[busy,setBusy]=useState<string|null>(null),[notice,setNotice]=useState<{text:string;error:boolean}|null>(null),[copy,setCopy]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{setRows(props.initialRows);},[props.initialRows]);
 useEffect(()=>{setFrom(props.from);setTo(props.to);setCalendar(props.initialCalendar);setStatus(props.initialStatus);setSort(props.initialSort);setQuery(props.initialQuery);setPage(1);},[props.from,props.to,props.initialCalendar,props.initialStatus,props.initialSort,props.initialQuery]);
 const filtered=useMemo(()=>rows.filter(r=>(calendar==="all"||r.calendarKey===calendar)&&(status==="all"||r.status===status)&&(!query||norm([r.child,r.grade,r.contactName,r.guardian,r.title,r.phone,r.email,r.id,r.contactId,r.opportunity?.name,...r.related.map(o=>[o.name,o.student,o.grade].join(" "))].filter(Boolean).join(" ")).includes(norm(query.trim())))).sort((a,b)=>(sort==="asc"?1:-1)*(Date.parse(a.start)-Date.parse(b.start)||a.id.localeCompare(b.id))),[rows,calendar,status,sort,query]);
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE)),safePage=Math.min(page,pages);
 const detail=rows.find(r=>r.id===selected);
 useEffect(()=>{if(detail&&!dialog.current?.open)dialog.current?.showModal();if(!detail&&dialog.current?.open)dialog.current.close();},[detail]);
 const saveFilters=(event:React.FormEvent)=>{event.preventDefault();if(!from||!to||from>to){setNotice({text:"Revisa las fechas.",error:true});return;}const params=new URLSearchParams({from,to,calendar,status,sort,q:query.trim()});setPage(1);setNotice(null);startTransition(()=>router.push("/citas?"+params));};
 const refresh=()=>{setNotice(null);startTransition(()=>router.refresh());};
 const close=()=>{setSelected(null);dialog.current?.close();};
 const change=async(r:AgendaRow,value:string)=>{
  if(busy||!props.canEdit||!r.contactId||!statuses.some(x=>x.value===value)||value===r.status)return;
  const destructive=["cancelled","invalid"].includes(value);
  if(destructive&&!window.confirm("¿Confirmas "+statusLabel(value)+" para esta cita? Puede afectar la disponibilidad. No se enviarán notificaciones adicionales."))return;
  setNotice(null);setBusy(r.id);
  try{
   const response=await fetch("/api/citas/status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:r.id,calendarId:r.calendarId,contactId:r.contactId,expected:r.status,expectedStart:r.start,expectedEnd:r.end,status:value as Status,confirm:destructive})});
   const body=await response.json();
   if(!response.ok||body.status!==value){setNotice({text:body.error||"Resultado no confirmado. Actualiza y revisa GHL.",error:true});return;}
   setRows(old=>old.map(a=>a.id===r.id?{...a,status:body.status,live:true,syncedAt:new Date().toISOString()}:a));
   setNotice({text:body.message,error:false});startTransition(()=>router.refresh());
  }catch{setNotice({text:"No se pudo confirmar el cambio. Revisa GHL antes de reintentar.",error:true});}
  finally{setBusy(null);}
 };
 function picker(r:AgendaRow){
  const can=props.canEdit&&!!r.contactId&&!props.unavailable;
  const restricted=r.calendarKey!=="st";
  return <div className={s.statusCell}><select aria-label={"Estado de "+(r.child||r.contactName||r.title)} className={s.statusSelect} data-status={r.status} value={r.status} disabled={!can||busy!==null||restricted&&["cancelled","invalid"].includes(r.status)} onChange={e=>void change(r,e.target.value)} title={restricted?"Show/No show y confirmación. Cancelación/reactivación requiere revisión de cupos QR.":"Actualizar estado en GHL"}>
   {!statuses.some(st=>st.value===r.status)?<option value={r.status}>{statusLabel(r.status)}</option>:null}
   {statuses.map(st=><option key={st.value} value={st.value} disabled={restricted&&["cancelled","invalid"].includes(st.value)&&st.value!==r.status}>{st.label}</option>)}
  </select>{busy===r.id?<small>Verificando GHL…</small>:!r.live?<small>Réplica</small>:null}{r.override&&r.override!==r.status?<small className={s.warningText}>Override KPI: {statusLabel(r.override)}</small>:null}</div>;
 }
 const stats=[["Citas",filtered.length],["Confirmed",filtered.filter(r=>r.status==="confirmed").length],["Show",filtered.filter(r=>r.status==="showed").length],["No show",filtered.filter(r=>r.status==="noshow").length]];
 return <section className={s.agenda} aria-busy={pending}>
  <form className={s.toolbar} onSubmit={saveFilters}>
   <label>Desde<input required type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label>Hasta<input required type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="all">Todos</option>{statuses.map(st=><option key={st.value} value={st.value}>{st.label}</option>)}</select></label>
   <label>Calendario<select value={calendar} onChange={e=>{setCalendar(e.target.value);setPage(1)}}><option value="all">Todos</option>{calendars.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
   <label>Orden<select value={sort} onChange={e=>{setSort(e.target.value);setPage(1)}}><option value="asc">Más antiguas primero</option><option value="desc">Más recientes primero</option></select></label>
   <label className={s.search}>Buscar<span><Search size={15}/><input value={query} placeholder="Alumno, tutor, opp…" onChange={e=>{setQuery(e.target.value);setPage(1)}}/></span></label>
   <button className={s.apply} type="submit" disabled={pending||!!busy}>Aplicar</button>
   <button className={s.iconButton} type="button" onClick={refresh} disabled={pending||!!busy} aria-label="Actualizar desde GHL" title="Actualizar desde GHL"><RefreshCw size={17}/></button>
  </form>
  <div className={s.summary}>
   {stats.map(([label,n])=><div key={label}><span>{label}</span><strong>{props.unavailable?"—":n}</strong></div>)}
   <div className={s.source}><span>{props.from} — {props.to}</span><small>{props.unavailable?"Fuente no disponible":rows.filter(r=>r.live).length+" verificadas en vivo · "+rows.filter(r=>!r.live).length+" de réplica"}</small>{!props.canEdit?<small>Solo lectura</small>:null}</div>
  </div>
  {props.warnings.map(w=><p role="status" className={s.alert} key={w}><AlertCircle size={15}/>{w}</p>)}
  {notice?<p role={notice.error?"alert":"status"} className={notice.error?s.alert:s.success}>{notice.text}</p>:null}
  <div className={s.tableWrap}>
   <table className={s.table}>
    <thead><tr><th>Fecha / hora</th><th>Calendario / cita</th><th>Alumno / grado</th><th>Contacto / tutor</th><th>Oportunidad</th><th>Status</th></tr></thead>
    <tbody>{filtered.slice((safePage-1)*PAGE,safePage*PAGE).map(r=><tr key={r.id}>
     <td className={s.date}><button className={s.textButton} onClick={()=>setSelected(r.id)}>{dateFmt.format(new Date(r.start))}</button><small>{timeFmt.format(new Date(r.start))}{r.end?" – "+timeFmt.format(new Date(r.end)):""}</small></td>
     <td><button className={s.textButton} onClick={()=>setSelected(r.id)}>{r.calendarName}</button><small title={r.title}>{r.title}</small></td>
     <td><button className={s.textButton} onClick={()=>setSelected(r.id)}>{r.child||"Alumno sin identificar"}</button><small>{r.grade||"Grado sin dato"}</small>{r.identityReview?<small className={s.warningText}>Revisar identidad</small>:null}</td>
     <td>{r.contactId?<GhlLink href={contactLink(r.contactId)} title="Abrir contacto en GHL">{r.contactName||"Contacto GHL"}</GhlLink>:<span>Sin contacto</span>}{r.guardian&&norm(r.guardian)!==norm(r.contactName||"")?<small>{r.guardian}</small>:null}</td>
     <td>{r.opportunity?<><OppLink opp={r.opportunity}/><small>{[r.opportunity.pipeline,r.opportunity.stage].filter(Boolean).join(" · ")}</small>{r.attribution==="sibling_rank"?<small className={s.warningText}>Vínculo por ranking</small>:null}</>:<span className={s.muted}>Sin oportunidad vinculada</span>}{r.related.length?<button className={s.related} onClick={()=>setSelected(r.id)}>+{r.related.length} del contacto</button>:null}</td>
     <td>{picker(r)}</td>
    </tr>)}</tbody>
   </table>
   {!filtered.length?<p className={s.empty}>{props.unavailable?"No fue posible consultar las citas.":"No hay citas en este rango con los filtros aplicados."}</p>:null}
  </div>
  <div className={s.pagination}><span>{filtered.length?((safePage-1)*PAGE+1)+"–"+Math.min(safePage*PAGE,filtered.length)+" de "+filtered.length:"0"} citas</span><div><button type="button" className={s.iconButton} disabled={safePage<=1} onClick={()=>setPage(safePage-1)} aria-label="Página anterior"><ChevronLeft size={17}/></button><span>{safePage} / {pages}</span><button type="button" className={s.iconButton} disabled={safePage>=pages} onClick={()=>setPage(safePage+1)} aria-label="Página siguiente"><ChevronRight size={17}/></button></div></div>
  <dialog ref={dialog} className={s.drawer} onCancel={e=>{e.preventDefault();close();}} onClose={()=>setSelected(null)} aria-labelledby="cita-detail-heading">
   {detail?<><header className={s.drawerHead}><div><small>{detail.calendarName} · Detalle de cita</small><h2 id="cita-detail-heading">{detail.child||detail.contactName||detail.title}</h2><p>{detail.grade||"Grado sin dato"} · {fmt(detail.start)}</p></div><button className={s.iconButton} onClick={close} aria-label="Cerrar detalle"><X size={21}/></button></header>
   <div className={s.drawerBody}>
    <section className={s.detailSection}><h3>Estado en GHL</h3>{picker(detail)}{notice?<p role={notice.error?"alert":"status"} className={notice.error?s.alert:s.success}>{notice.text}</p>:null}<small>{detail.live?"Consulta en vivo":"Réplica"} · {fmt(detail.syncedAt)}</small></section>
    <section className={s.detailSection}><h3>Identidad</h3><dl><dt>Alumno</dt><dd>{detail.child||"Sin identificar"}</dd><dt>Grado</dt><dd>{detail.grade||"Sin dato"}</dd><dt>Tutor registrado</dt><dd>{detail.guardian||"Sin dato"}</dd><dt>Nombre público GHL</dt><dd>{detail.contactId?<GhlLink href={contactLink(detail.contactId)}>{detail.contactName||detail.contactId}</GhlLink>:"Sin contacto"}</dd><dt>WhatsApp</dt><dd>{detail.phone||"Sin dato"}</dd><dt>Correo</dt><dd>{detail.email||"Sin dato"}</dd><dt>Fuente</dt><dd>{detail.identitySource}</dd></dl>{detail.identityReview?<p className={s.alert}><AlertCircle size={15}/>Identidad no totalmente verificada. No se vinculan alumnos por nombre público.</p>:null}</section>
    <section className={s.detailSection}><h3>Oportunidades</h3>{detail.opportunity?<div><OppLink opp={detail.opportunity}/><small>{[detail.opportunity.pipeline,detail.opportunity.stage].filter(Boolean).join(" · ")}</small>{detail.attribution==="sibling_rank"?<small>Vínculo por ranking; alumno candidato: {detail.opportunity.student||"Sin dato"}</small>:null}</div>:<p>Sin oportunidad vinculada a la cita.</p>}{detail.related.length?<><small>Otras oportunidades del contacto (no necesariamente de este alumno)</small>{detail.related.map(o=><div className={s.oppItem} key={o.id}><OppLink opp={o}/><small>{[o.student,o.grade,o.pipeline,o.stage].filter(Boolean).join(" · ")}</small></div>)}</>:null}</section>
    <section className={s.detailSection}><h3>Calendarios</h3><dl><dt>Título GHL</dt><dd>{detail.title}</dd><dt>Inicio</dt><dd>{fmt(detail.start)}</dd><dt>Fin</dt><dd>{fmt(detail.end)}</dd><dt>Agendada el</dt><dd>{fmt(detail.bookedAt)}</dd><dt>Responsable</dt><dd>{detail.owner||detail.ownerId||"Sin dato"}</dd><dt>Reserva QR</dt><dd>{detail.qrState||"Sin vincular"}</dd><dt>Google Calendar</dt><dd>Evento no vinculado por ID verificable</dd></dl>
     <div className={s.recordId}><code>{detail.id}</code><button type="button" className={s.iconButton} title="Copiar Appointment ID" onClick={async()=>{try{await navigator.clipboard.writeText(detail.id);setCopy("ID copiado");}catch{setCopy("Selecciona el ID para copiarlo.");}}}><Copy size={15}/></button><small role="status">{copy}</small></div>
     <div className={s.links}>{detail.contactId?<GhlLink href={contactLink(detail.contactId)}>Citas del contacto en GHL</GhlLink>:null}<GhlLink href={calendarLink}>Calendarios GHL</GhlLink></div>
     {detail.notes?<><small>Notas de cita</small><p className={s.notes}>{detail.notes}</p></>:null}{detail.address?<small>{detail.address}</small>:null}</section>
    <section className={s.detailSection}><h3>Historial de cambios del dashboard</h3>{detail.audit.length?detail.audit.map((a,i)=><div className={s.audit} key={a.created_at+i}><strong>{statusLabel(a.prior_status)} → {statusLabel(a.requested_status)}</strong><small>{a.actor_name} · {fmt(a.created_at)} · {a.outcome}</small>{a.detail?<small>{a.detail}</small>:null}</div>):<p>No hay cambios auditados desde este módulo.</p>}</section>
   </div></>:null}
  </dialog>
 </section>;
}
