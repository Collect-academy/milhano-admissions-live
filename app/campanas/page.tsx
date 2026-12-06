import Link from "next/link";
import { DashboardLayout } from "@/components/dashboard-layout";
import { requireAdmissionsAppUser } from "@/lib/auth";
import { getCampaignRegistry, getCampaignReport } from "@/lib/campaigns";
import { getDashboardLocale } from "@/lib/i18n";
import { tr } from "@/lib/locale";
import { DEC_PIPELINE_ID, getDecCampaignReport } from "@/lib/open-house-dec2026";

export const dynamic = "force-dynamic";
type Params = { campaign?: string; page?: string };
export default async function CampaignsPage({searchParams}:{searchParams:Promise<Params>}) {
 await requireAdmissionsAppUser();
 const params=await searchParams, locale=await getDashboardLocale();
 const t=(en:string,es:string)=>tr(locale,en,es);
 const {campaigns,unavailable}=await getCampaignRegistry();
 const campaign=campaigns.find(c=>c.pipeline_id===params.campaign)??campaigns[0];
 const page=typeof params.page==="string"&&/^\d{1,6}$/.test(params.page)?Math.max(1,Number(params.page)):1;
 const isDec=campaign?.pipeline_id===DEC_PIPELINE_ID;
 const dec=isDec?await getDecCampaignReport().catch(()=>null):null;
 const report=campaign&&!isDec?await getCampaignReport(campaign.pipeline_id,(page-1)*50):null;
 const s=report?.summary;
 const oh=report?.open_house;
 const url=(p:number)=>`/campanas?campaign=${encodeURIComponent(campaign?.pipeline_id??"")}&page=${p}`;
 return <DashboardLayout eyebrow="Milhano · CRM" title={t("Campaigns","Campañas")} subtitle={t("Campaign cohorts by GHL pipeline, preserving original opportunities and verified downstream evidence.","Cohortes por pipeline de GHL, conservando la oportunidad de origen y las conversiones posteriores verificadas.")} statusLabel={campaign?.name??t("Campaign registry","Registro de campañas")}>
  <section className="panel">
    <div className="panel-heading"><h2>{t("Campaign selection","Seleccionar campaña")}</h2><Link className="secondary-button" href="/pipeline">{t("Original pipeline detail","Detalle original de Pipeline")}</Link></div>
    {campaigns.length?<div className="filter-actions">{campaigns.map(c=><Link key={c.pipeline_id} className={campaign?.pipeline_id===c.pipeline_id?"primary-button":"secondary-button"} href={`/campanas?campaign=${encodeURIComponent(c.pipeline_id)}`}>{c.name}</Link>)}</div>:<p>{unavailable?t("Campaign source unavailable.","Fuente de campañas no disponible."):t("No campaign pipelines configured.","No hay pipelines de campaña configurados.")}</p>}
    <p className="panel-note">{t("Historical coverage is partial. Only explicitly registered event pipelines are included. Workshop history and cross-opportunity attribution require additional source synchronization.","La cobertura histórica es parcial. Solo se incluyen pipelines de eventos registrados explícitamente. Los workshops históricos y la atribución entre oportunidades requieren sincronización adicional.")}</p>
  </section>
  {campaign&&!report&&!isDec?<section className="panel" role="alert">{t("Campaign data unavailable; no zeros are inferred.","Datos de campaña no disponibles; no se infieren ceros.")}</section>:null}

  {isDec&&!dec?<section className="panel" role="alert">{t("December campaign unavailable; no zeros inferred. Refresh to retry.","Campaña de diciembre no disponible; no se infieren ceros. Actualiza para reintentar.")}</section>:null}
  {isDec&&dec?<DecemberCampaign report={dec} page={page} url={url} t={t}/>:null}
  {s&&report?<>
    <section className="panel"><div className="panel-heading"><h2>{t("Campaign cohort","Cohorte de campaña")}</h2></div>
      <div className="kpi-grid">
       {[[t("Original opportunities","Oportunidades de origen"),s.opportunities],[t("Unique contacts","Contactos únicos"),s.contacts],[t("Known entry date","Fecha de entrada conocida"),s.known_entry],[t("In admissions replica","En réplica de admisiones"),s.current_replica]].map(([label,value])=><div className="panel" key={label}><p className="eyebrow">{label}</p><h2>{value}</h2></div>)}
      </div>
      {oh?<div><h3>Open House</h3><div className="kpi-grid">
        {[[t("GHL registered families","Familias registradas GHL"),oh.registered],[t("Registered families attended","Registradas que asistieron"),oh.registered_present],[t("Walk-ins attended","Walk-ins que asistieron"),oh.walk_ins],[t("Total families attended","Familias asistentes totales"),oh.present_total],[t("Registered attendance rate","Tasa de asistencia registradas"),oh.registered?((oh.registered_present/oh.registered)*100).toFixed(1)+"%":"—"]].map(([label,value])=><div className="panel" key={label}><p className="eyebrow">{label}</p><h2>{value}</h2></div>)}
      </div><Link className="button-link" href="/open-house">{t("Open event operations","Abrir operación del evento")}</Link></div>:null}
    </section>
    <section className="panel"><div className="panel-heading"><h2>{t("Verified downstream evidence","Conversiones posteriores verificadas")}</h2></div>
      <p className="panel-note">{t("Lower-bound counts: each original opportunity counted once per milestone, only after a known entry timestamp and through the same opportunity or an explicitly verified link. Zero means no verified evidence, not no conversion. Closed is a real stage change, not proof of enrollment.","Conteos mínimos: una oportunidad de origen por hito, después de su fecha de entrada conocida, por la misma oportunidad o un vínculo validado explícitamente. Cero significa ausencia de evidencia verificada, no ausencia de conversiones. Closed es un cambio de stage real, no una inscripción comprobada.")}</p>
      <div className="kpi-grid">{[["ST Booked",s.st_booked],["Pasadía Booked",s.trial_booked],["Retroalimentación Booked",s.feedback_booked],["Closed / Enrolled",s.closed],[t("Opportunities with possible duplicates","Oportunidades con posibles duplicados"),s.possible_duplicates]].map(([label,value])=><div key={label} className="panel"><p className="eyebrow">{label}</p><h2>{value}</h2></div>)}</div>
    </section>
    <section className="panel"><div className="panel-heading"><h2>{t("Opportunity lifetime evidence","Historial de oportunidades")}</h2></div>
      <div className="table-scroll"><table><thead><tr><th>{t("Original opportunity","Oportunidad de origen")}</th><th>{t("Contact ID","ID contacto")}</th><th>{t("First evidence","Primera evidencia")}</th><th>{t("Current stage","Stage actual")}</th><th>{t("Verified movements","Movimientos verificados")}</th><th>{t("Possible duplicates","Posibles duplicados")}</th></tr></thead><tbody>
        {report.members.map(m=><tr key={m.opportunity_id}><td>{m.in_replica?<Link className="lead-name-link" href={`/leads/${encodeURIComponent(m.opportunity_id)}`}>{m.opportunity_id}</Link>:m.opportunity_id}</td><td>{m.contact_id??"—"}</td><td>{m.first_observed_at?new Date(m.first_observed_at).toLocaleString("es-MX",{timeZone:"America/Merida"}):t("Unknown","Desconocida")}</td><td>{m.current_pipeline??t("Outside admissions replica","Fuera de réplica de admisiones")}<span className="secondary-cell">{m.current_stage??"—"}</span></td><td>{m.stage_changes}{m.history.length?<details><summary>{t("View history","Ver historial")}</summary>{m.history.map((h,i)=><p key={i}>{new Date(h.at).toLocaleString("es-MX",{timeZone:"America/Merida"})} · {h.from} → {h.to}</p>)}</details>:null}</td><td>{m.possible_duplicates}</td></tr>)}
      </tbody></table></div>
      <div className="pagination-row"><span>{t("Page","Página")} {page} · {s.opportunities} {t("opportunities","oportunidades")}</span><div>{page>1?<Link className="secondary-button" href={url(page-1)}>{t("Previous","Anterior")}</Link>:null}{page*50<s.opportunities?<Link className="secondary-button" href={url(page+1)}>{t("Next","Siguiente")}</Link>:null}</div></div>
    </section>
  </>:null}
 </DashboardLayout>;
}

type DecReport=Awaited<ReturnType<typeof getDecCampaignReport>>;
function DecemberCampaign({report:r,page,url,t}:{report:DecReport;page:number;url:(p:number)=>string;t:(en:string,es:string)=>string}){
 const rate=(num:number,den:number)=>den?((num/den)*100).toFixed(1)+"%":"—";
 const aggregate=new Map<string,{leads:number;registered:number;attended:number}>();
 for(const a of r.groups){
  const row=aggregate.get(a.group)??{leads:0,registered:0,attended:0};
  row.leads+=a.leads;row.registered+=a.registered;row.attended+=a.attended;aggregate.set(a.group,row);
 }
 return <>
  <section className="panel">
   <div className="panel-heading"><h2>Open House · 11 diciembre 2026</h2><Link href={url(page)} className="secondary-button">{t("Refresh","Actualizar")}</Link></div>
   <p className="panel-note">{t("Live GHL cohort · unique contacts, verified web registrations and campaign-specific Ad IDs. GHL stage evidence is separate from check-in; spend is not imported.","Cohorte en vivo de GHL · contactos únicos, registros web y Ad IDs específicos de la campaña. La etapa de GHL no sustituye el check-in; no se importa gasto publicitario.")}</p>
   <div className="kpi-grid">
    {[[t("Total leads","Leads totales"),r.leads],[t("Web registrations","Registros web vinculados"),r.registered],[t("Pending registration","Sin registro web vinculado"),r.leads-r.registered],[t("Registration rate","Tasa de registro web"),rate(r.registered,r.leads)],[t("Ad attribution","Atribución publicitaria"),rate(r.attributed,r.leads)],[t("Registered tag verified","Etiqueta de registro verificada"),r.tagVerified],[t("Registered stage","Agendado / Asistido en GHL"),r.stageRegistered],[t("Attended stage","Asistido en GHL"),r.attended]].map(([label,value])=><div className="panel" key={label}><p className="eyebrow">{label}</p><h2>{value}</h2></div>)}
   </div>
   <p className="panel-note">{t("Historical opportunities","Oportunidades históricas")}: {r.opportunities} · {t("Current pipeline","Pipeline actual")}: {r.liveOpportunities} · {t("Forms received","Formularios recibidos")}: {r.forms} · {t("Unlinked forms","Formularios sin vínculo")}: {r.unlinked} · {t("Sync review","Sincronizaciones por revisar")}: {r.review}. <Link href="/open-house/diciembre/registros">{t("Registration audit (admin)","Auditoría de registros (admin)")}</Link></p>
  </section>
  <section className="panel"><div className="panel-heading"><h2>{t("Verified downstream conversions","Conversiones posteriores verificadas")}</h2></div>
   <div className="kpi-grid">{[["Pasadía Booked",r.trialBooked],["Pasadía Attended",r.trialAttended],["Retroalimentación Booked",r.feedbackBooked],["Closed / Enrolled",r.closed]].map(([label,value])=><div className="panel" key={label}><p className="eyebrow">{label}</p><h2>{value}</h2></div>)}</div>
   <p className="panel-note">{t("Minimum verified counts from the same opportunity or explicitly linked opportunities. Closed is stage evidence, not proof of enrollment. Calendar attendance requires showed status.","Conteos mínimos verificados mediante la misma oportunidad o vínculos explícitos. Closed es evidencia de etapa, no prueba de inscripción. La asistencia a pasadía requiere estado showed en el calendario.")}</p>
  </section>
  <section className="panel"><div className="panel-heading"><h2>{t("Ad set performance","Rendimiento por conjunto")}</h2></div>
   <div className="kpi-grid">{[...aggregate].map(([name,a])=><div key={name} className="panel"><p className="eyebrow">{name}</p><h2>{a.leads} <small>leads</small></h2><p>{a.registered} {t("registered","registrados")} · {rate(a.registered,a.leads)}</p><progress max={Math.max(a.leads,1)} value={a.registered} aria-label={t("Registration rate","Tasa de registro")}/><p className="panel-note">{a.attended} {t("attended (stage)","asistidos (etapa)")}</p></div>)}</div>
  </section>
  <section className="panel"><div className="panel-heading"><h2>{t("Ad performance","Rendimiento por anuncio")}</h2></div>
   <div className="table-scroll"><table><thead><tr><th>{t("Ad","Anuncio")}</th><th>{t("Ad set","Conjunto")}</th><th>Leads</th><th>{t("Web registered","Registro web")}</th><th>{t("Conversion","Conversión")}</th><th>{t("Tag verified","Tag verificada")}</th><th>{t("Attended stage","Asistido (etapa)")}</th><th>Pasadía booked</th><th>Pasadía attended</th><th>Retro booked</th><th>Closed</th></tr></thead><tbody>{r.groups.map(a=><tr key={a.id}><td>{a.name}<span className="secondary-cell">{a.id==="unknown"?"—":a.id}</span></td><td>{a.group}</td><td>{a.leads}</td><td>{a.registered}</td><td>{rate(a.registered,a.leads)}</td><td>{a.tagVerified}</td><td>{a.attended}</td><td>{a.trialBooked}</td><td>{a.trialAttended}</td><td>{a.feedbackBooked}</td><td>{a.closed}</td></tr>)}</tbody></table></div>
   <p className="panel-note">{t("An Ad ID is saved only when it is unambiguous within this campaign. A later campaign cannot overwrite it. Unknown and conflicting IDs are shown separately.","El Ad ID se guarda solo con evidencia inequívoca de esta campaña. Otra campaña posterior no lo sobrescribe. Los IDs desconocidos o ambiguos se muestran por separado.")}</p>
  </section>
  <section className="panel"><div className="panel-heading"><h2>{t("Lead details","Detalle de leads")}</h2></div>
   <div className="table-scroll"><table><thead><tr><th>{t("Lead","Prospecto")}</th><th>{t("Ad","Anuncio")}</th><th>{t("Stage","Etapa")}</th><th>{t("Web registration","Registro web")}</th><th>{t("Tag","Etiqueta")}</th><th>{t("Entry date","Entrada")}</th></tr></thead><tbody>{r.members.slice((page-1)*50,page*50).map(m=><tr key={m.id}><td>{m.name}<span className="secondary-cell">{m.opportunityId}{m.opportunities>1?" · "+m.opportunities+" opps":""}</span></td><td>{m.adName}<span className="secondary-cell">{m.group}</span></td><td>{m.stage}</td><td>{m.registered?t("Received","Recibido"):t("Pending","Pendiente")}</td><td>{m.tagVerified?t("Verified","Verificada"):m.needsReview?t("Review","Revisar"):"—"}</td><td>{m.createdAt&&!Number.isNaN(Date.parse(m.createdAt))?new Date(m.createdAt).toLocaleString("es-MX",{timeZone:"America/Merida"}):"—"}</td></tr>)}</tbody></table></div>
   <div className="pagination-row"><span>{t("Page","Página")} {page} · {r.leads} leads</span><div>{page>1?<Link className="secondary-button" href={url(page-1)}>{t("Previous","Anterior")}</Link>:null}{page*50<r.leads?<Link className="secondary-button" href={url(page+1)}>{t("Next","Siguiente")}</Link>:null}</div></div>
  </section>
 </>;
}
