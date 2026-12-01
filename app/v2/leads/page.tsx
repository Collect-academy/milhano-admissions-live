import Link from "next/link";

import { DashboardLayout } from "@/components/dashboard-layout";
import { ADMISSIONS_V2_CUTOVER, getAdmissionsV2MetricLeads, isAdmissionsV2EventMetric } from "@/lib/admissions-v2";
import { dateRangeQuery, resolveDateRange, type DateRange } from "@/lib/date-range";
import { dateLabel } from "@/lib/format";
import { getDashboardLocale } from "@/lib/i18n";
import { getManagementEvidenceRows, managementElapsed } from "@/lib/lead-timing";
import { tr } from "@/lib/locale";
import { formatMeridaDateTime, opportunityOperationalDate } from "@/lib/operational-date";

type SearchParams = Record<string, string | string[] | undefined>;
type Scope = "general" | "setter" | "closer";

function metricLabel(metric: string, locale: "en" | "es") {
  const labels: Record<string, [string, string]> = {
    new_leads: ["New Leads", "Nuevos Leads"],
    unique_contacted_leads: ["Contacted", "Contactados"],
    responded_leads: ["Responded", "Respondieron"],
    meaningful_conversations: ["Meaningful", "Conversación Significativa"],
    qualified_leads: ["Qualified", "Calificados"],
    school_tours_booked: ["Tour Booked", "Tour Agendado"],
    school_tours_scheduled: ["School Tour Scheduled", "School Tour Programado"],
    school_tours_attended: ["Tour Attended", "Tour Asistido"],
    trial_days_booked: ["Pasadía Booked", "Pasadía Agendada"],
    trial_days_scheduled: ["Pasadía Scheduled", "Pasadía Programada"],
    trial_days_showed: ["Pasadía Attended", "Pasadía Asistida"],
    feedback_booked: ["Retroalimentación Booked", "Retroalimentación Agendada"],
    feedback_scheduled: ["Retroalimentación Scheduled", "Retroalimentación Programada"],
    feedback_attended: ["Retroalimentación Attended", "Retroalimentación Asistida"],
    closed: ["Closed", "Inscritos / Closed"],
    no_answer: ["No Answer", "No Answer"],
    disqualified: ["Disqualified", "Descalificados"],
  };
  const pair = labels[metric] ?? [metric, metric];
  return locale === "es" ? pair[1] : pair[0];
}

export default async function V2MetricLeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const locale = await getDashboardLocale();
  const raw = resolveDateRange(params);
  const range: DateRange = { ...raw, start: raw.start < ADMISSIONS_V2_CUTOVER ? ADMISSIONS_V2_CUTOVER : raw.start };
  const metric = Array.isArray(params.metric) ? params.metric[0] : params.metric ?? "new_leads";
  const rawScope = Array.isArray(params.scope) ? params.scope[0] : params.scope;
  const scope: Scope = rawScope === "setter" || rawScope === "closer" ? rawScope : "general";
  const leads = await getAdmissionsV2MetricLeads(metric, scope, range.start, range.end);
  const eventMetric = isAdmissionsV2EventMetric(metric);
  const appointmentMetric = [
    "school_tours_booked", "school_tours_scheduled", "school_tours_attended",
    "trial_days_booked", "trial_days_scheduled", "trial_days_showed",
    "feedback_booked", "feedback_scheduled", "feedback_attended",
  ].includes(metric);
  const showContactTiming = ["unique_contacted_leads", "responded_leads", "no_answer"].includes(metric);
  const ids = showContactTiming ? leads.map((lead) => lead.ghl_opportunity_id) : [];
  const managementRows = showContactTiming ? await getManagementEvidenceRows(ids) : [];
  const managementByOpportunity = new Map(managementRows.map((item) => [item.ghl_opportunity_id, item]));
  const columnCount = (appointmentMetric ? 12 : eventMetric ? 11 : 9) + (showContactTiming ? 2 : 0);
  // For appointments, show both real dates and explain which one filters the period.
  // No synthetic "milestone date" is used for appointment metrics.
  const periodExplanation =
    metric === "closed"
      ? tr(locale,
          "Only observed, non-inferred transitions from a different stage into Closed / Enrolled during the selected period. Initial stage imports are excluded. A stage move is not independently verified enrollment.",
          "Solo movimientos reales, no inferidos, desde otra etapa hacia Closed / Enrolled durante el periodo. Se excluyen entradas iniciales de importación. Un cambio de etapa no demuestra por sí solo inscripción confirmada.")
      : metric === "feedback_booked"
      ? tr(locale,
          "Retroalimentación appointments BOOKED within the selected period (Mérida). Visit dates may be different.",
          "Citas de Retroalimentación AGENDADAS dentro del periodo (Mérida); pueden realizarse en otra fecha.")
      : metric === "feedback_scheduled"
        ? tr(locale,
            "Retroalimentación appointments SCHEDULED within the selected period (Mérida), excluding cancellations.",
            "Citas de Retroalimentación PROGRAMADAS para el periodo (Mérida), sin canceladas.")
        : metric === "feedback_attended"
          ? tr(locale,
              "Retroalimentación appointments ATTENDED during their scheduled date in the selected period (Mérida).",
              "Citas de Retroalimentación ASISTIDAS cuya fecha programada está dentro del periodo (Mérida).")
          : metric === "trial_days_scheduled"
            ? tr(locale,
                "Only official Pasadía appointments scheduled in the selected period (Mérida), excluding cancelled. Bookings from earlier periods may appear; no Retroalimentación.",
                "Solo citas del calendario Pasadía programadas para el periodo (Mérida), sin canceladas. Pueden haberse agendado antes; no incluye Retroalimentación.")
            : metric === "trial_days_booked"
              ? tr(locale,
                  "Only official Pasadía appointments booked in the selected period, regardless of visit date; Retroalimentación is counted separately.",
                  "Solo citas del calendario Pasadía agendadas dentro del periodo, independientemente de la fecha de visita; Retroalimentación se cuenta aparte.")
              : metric === "trial_days_showed"
                ? tr(locale,
                    "Only attended appointments from the Pasadía calendar, based on scheduled date inside the selected period.",
                    "Solo citas asistidas del calendario Pasadía cuya fecha programada está dentro del periodo.")
                : metric === "school_tours_booked"
                  ? tr(locale,
                      "The period filters the School Tour booking date, not when the tour takes place.",
                      "El periodo filtra la fecha en que se agendó School Tour, no cuándo se realizará.")
                  : metric === "school_tours_attended"
                    ? tr(locale,
                        "The period filters the scheduled School Tour date and requires recorded attendance.",
                        "El periodo filtra la fecha programada del School Tour y exige asistencia registrada.")
                    : metric === "school_tours_scheduled"
                      ? tr(locale,
                          "School Tours scheduled within the selected dates (Mérida), excluding cancelled. Booked on may be outside the period.",
                          "School Tours programados dentro del periodo (Mérida), sin cancelados. Agendada el puede ser de otro periodo.")
                      : tr(locale,
                          "Milestone events whose timestamp falls inside the selected period.",
                          "Eventos cuyo hito ocurrió dentro del periodo seleccionado.");

  return (
    <DashboardLayout
      eyebrow={`Admissions V2 · ${scope === "general" ? "General" : scope === "setter" ? "Setter" : "Closer"}`}
      title={metricLabel(metric, locale)}
      subtitle={eventMetric
        ? periodExplanation
        : tr(locale,
            "Opportunities included in this milestone under the selected cascade logic.",
            "Opportunities incluidas en este hito según la lógica de la cascada seleccionada.")}
      statusLabel={`${dateLabel(range.start)} – ${dateLabel(range.end)}`}
    >
      <div className="detail-actions">
        <Link className="secondary-button" href={`/?${dateRangeQuery(range)}`}>
          ← {tr(locale, "Back to V2", "Volver a V2")}
        </Link>
        <Link className="secondary-button" href={`/analisis-leads?${dateRangeQuery(range)}&scope=${scope}&metric=${
          metric === "school_tours_booked" || metric === "school_tours_attended" ? "st_wait" :
          metric === "trial_days_booked" || metric === "trial_days_scheduled" || metric === "trial_days_showed" ? "trial_wait" :
          metric === "closed" ? "trial_to_close" : "first_management"
        }`}>
          {tr(locale,"Explore stage timings →","Analizar tiempos del hito →")}
        </Link>
      </div>
      {showContactTiming ? <p className="panel-note">{tr(locale,"First management is the earliest observable stage change, booked appointment or manual outbound message. ≤ is an upper bound, not the exact call time. Initial imported stages are excluded.","Primera gestión = primer cambio real de stage, cita creada o mensaje manual. ≤ indica límite superior, no hora exacta de la llamada. No se cuentan stages iniciales importados.")}</p> : null}
      {leads.some((lead) => !lead.ghl_opportunity_id) ? (
        <p className="panel-note">
          {tr(locale,
            "Rows without a linked opportunity are identified by their GHL contact ID and show Pipeline: No tiene oportunidad. Check their identity in GHL; do not assume they are tests.",
            "Los registros sin opportunity vinculada se identifican con su contacto o ID de GHL y muestran Pipeline: No tiene oportunidad. Verifica su identidad en GHL; no se asume que sean pruebas.")}
        </p>
      ) : null}
      <section className="panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{tr(locale, "Lead / student", "Lead / alumno")}</th>
                <th>{tr(locale, "Contact", "Contacto")}</th>
                {eventMetric ? <th>{tr(locale, "Appointment / event", "Cita / evento")}</th> : null}
                {appointmentMetric ? <th>{tr(locale, "Booked on (Mérida)", "Agendada el (Mérida)")}</th> : null}
                {appointmentMetric ? <th>{tr(locale, "Scheduled for (Mérida)", "Programada para (Mérida)")}</th> : null}
                {eventMetric && !appointmentMetric ? <th>{tr(locale, "Milestone date (Mérida)", "Fecha del hito (Mérida)")}</th> : null}
                {eventMetric ? <th>{tr(locale, "Event status", "Estado del evento")}</th> : null}
                {showContactTiming ? <th>{tr(locale, "Lead → first observable management", "Ingreso → 1a gestión detectable")}</th> : null}
                {showContactTiming ? <th>{tr(locale, "Verified No Answer Day 2/3 follow-ups", "Seguimientos Day 2/3 verificados")}</th> : null}
                <th>{tr(locale, "Current owner", "Owner actual")}</th>
                <th>Pipeline</th>
                <th>{tr(locale, "Current stage", "Stage actual")}</th>
                <th>{tr(locale, "Status", "Estatus")}</th>
                <th>Source</th>
                <th>{tr(locale, "Opportunity created (Mérida)", "Opportunity creada (Mérida)")}</th>
                {!eventMetric ? <th>{tr(locale, "Opportunity cycle", "Ciclo de opportunity")}</th> : null}
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.metric_row_id ?? lead.ghl_opportunity_id}>
                  <td>
                    {lead.ghl_opportunity_id
                      ? <Link className="table-primary-link" href={`/leads/${encodeURIComponent(lead.ghl_opportunity_id)}`}><strong>{lead.lead_name}</strong></Link>
                      : <strong>{lead.lead_name}</strong>}
                    {lead.ghl_opportunity_id
                      ? <small style={{ display: "block", marginTop: 4 }}><Link href={`/analisis-leads/${encodeURIComponent(lead.ghl_opportunity_id)}`}>{tr(locale, "Lead timing →", "Tiempos del lead →")}</Link></small>
                      : <small style={{ display: "block", marginTop: 4 }}>{tr(locale, "Unmatched GHL contact", "Contacto GHL sin vincular")}</small>}
                  </td>
                  <td>
                    {lead.contact_name?.trim()
                      ? <strong>{lead.contact_name}</strong>
                      : !lead.ghl_opportunity_id
                        ? <strong>{lead.ghl_contact_id ? "Contacto GHL" : "Contacto no identificado"}</strong>
                        : "—"}
                    {!lead.ghl_opportunity_id && lead.ghl_contact_id
                      ? <small style={{ display: "block", marginTop: 4 }}>ID GHL: <strong>{lead.ghl_contact_id}</strong></small>
                      : null}
                  </td>
                  {eventMetric ? <td>{lead.metric_title ?? metricLabel(metric, locale)}{lead.metric_event_id ? <small style={{ display: "block", opacity: 0.65 }}>{lead.metric_event_id}</small> : null}</td> : null}
                  {appointmentMetric ? <td>{formatMeridaDateTime(lead.appointment_booked_at, locale)}</td> : null}
                  {appointmentMetric ? <td><strong>{formatMeridaDateTime(lead.appointment_scheduled_at, locale)}</strong></td> : null}
                  {eventMetric && !appointmentMetric ? <td><strong>{formatMeridaDateTime(lead.metric_at, locale)}</strong></td> : null}
                  {eventMetric ? <td>{lead.metric_status ?? "—"}</td> : null}
                  {showContactTiming ? <td><strong>{managementElapsed(lead.lead_at,managementByOpportunity.get(lead.ghl_opportunity_id))}</strong></td> : null}
                  {showContactTiming ? <td>{managementByOpportunity.has(lead.ghl_opportunity_id) ? managementByOpportunity.get(lead.ghl_opportunity_id)?.real_stage_followup_count ?? 0 : "—"}</td> : null}
                  <td>{lead.operational_owner ?? "—"}</td>
                  <td>
                    {!lead.ghl_opportunity_id
                      ? <strong style={{ color: "#b45309" }}>No tiene oportunidad</strong>
                      : lead.pipeline_name ?? lead.current_pipeline_role ?? "—"}
                  </td>
                  <td>{lead.current_stage ?? "—"}</td>
                  <td>{lead.opportunity_status ?? "—"}{lead.lost_reason ? ` · ${lead.lost_reason}` : ""}</td>
                  <td>{lead.source ?? "—"}</td>
                  <td>{formatMeridaDateTime(lead.lead_at, locale)}</td>
                  {!eventMetric ? <td>{dateLabel(opportunityOperationalDate(lead.lead_at) ?? lead.lead_at.slice(0, 10))}</td> : null}
                </tr>
              ))}
              {!leads.length ? (
                <tr><td colSpan={columnCount}>{tr(locale, "No opportunities for this milestone.", "Sin opportunities para este hito.")}</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardLayout>
  );
}
