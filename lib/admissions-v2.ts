import "server-only";

import { createSupabaseAdmin } from "@/lib/supabase-admin";
import {
  calendarMetricSummary,
  calendarRowsAsLeads,
  getCalendarAppointmentRows,
  isCalendarAppointmentMetric,
} from "@/lib/admissions-calendar-metrics";

export const ADMISSIONS_V2_CUTOVER = "2026-09-01";

export type V2CascadeMetric = {
  metric_key: string;
  label: string;
  value: number;
};

export type V2CurrentStage = {
  stage_name: string;
  canonical_key: string;
  display_order: number;
  stage_group: string;
  opportunity_count: number;
  open_count: number;
};

export type AdmissionsV2Payload = {
  meta: {
    version: string;
    cutover_date: string;
    effective_start: string;
    effective_end: string;
    legacy_pipeline_id: string | null;
    setter_pipeline_id: string | null;
    closer_pipeline_id: string | null;
    pasadia_calendar_id: string;
  };
  inventory: {
    total_opportunities: number;
    legacy_opportunities: number;
    setter_opportunities: number;
    closer_opportunities: number;
    open_opportunities: number;
    unmapped_stage_opportunities: number;
  };
  general: V2CascadeMetric[];
  informational: {
    disqualified: number;
    no_answer: number;
  };
  booking_breakdown: {
    school_tours: { total: number; cohort: number; external: number };
    trial_days: { total: number; cohort: number; external: number; scheduled?: number };
    retroalimentacion: { total: number; cohort: number; external: number; scheduled: number };
  };
  response_breakdown: {
    total: number;
    in_period: number;
    after_period: number;
  };
  setter: {
    owner: string;
    pipeline_id: string;
    funnel: V2CascadeMetric[];
    current_stages: V2CurrentStage[];
  };
  closer: {
    owner: string;
    pipeline_id: string;
    funnel: V2CascadeMetric[];
    current_stages: V2CurrentStage[];
  };
  today: {
    school_tours_today: number;
    trial_days_today: number;
    retroalimentacion_today: number;
  };
  manual: {
    new_leads: number;
    contacted: number;
    responded: number;
    meaningful: number;
    qualified: number;
    tour_booked: number;
    tour_attended: number;
    trial_booked: number;
    trial_attended: number;
    closed: number;
    reported_days: number;
  };
  stage_map: {
    expected_stage_rows: number;
    resolved_stage_ids: number;
  };
  health: Array<Record<string, unknown>>;
  quality: Array<Record<string, unknown>>;
};

export type AdmissionsV2Lead = {
  metric_row_id?: string | null;
  ghl_opportunity_id: string;
  ghl_contact_id: string | null;
  lead_name: string;
  contact_name: string | null;
  student_name: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  operational_owner: string | null;
  current_pipeline_role: string | null;
  pipeline_name: string | null;
  current_stage: string | null;
  opportunity_status: string | null;
  lost_reason: string | null;
  lead_at: string;
  metric_at?: string | null;
  appointment_booked_at?: string | null;
  appointment_scheduled_at?: string | null;
  metric_event_id?: string | null;
  metric_title?: string | null;
  metric_status?: string | null;
};

const ADMISSIONS_V2_EVENT_METRICS = new Set([
  "school_tours_booked",
  "school_tours_scheduled",
  "school_tours_attended",
  "trial_days_booked",
  "trial_days_scheduled",
  "trial_days_showed",
  "feedback_booked",
  "feedback_scheduled",
  "feedback_attended",
  "closed",
]);

export function isAdmissionsV2EventMetric(metricKey: string): boolean {
  return ADMISSIONS_V2_EVENT_METRICS.has(metricKey);
}

function normalizeNumericValues(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeNumericValues);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        normalizeNumericValues(item),
      ]),
    );
  }
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value);
  }
  return value;
}

export function clampV2Range(start: string, end: string) {
  if (end < ADMISSIONS_V2_CUTOVER) {
    return { start: ADMISSIONS_V2_CUTOVER, end: ADMISSIONS_V2_CUTOVER };
  }

  return {
    start: start < ADMISSIONS_V2_CUTOVER ? ADMISSIONS_V2_CUTOVER : start,
    end,
  };
}

export async function getAdmissionsV2Payload(
  start: string,
  end: string,
  signal?: AbortSignal,
): Promise<AdmissionsV2Payload> {
  const effective = clampV2Range(start, end);
  const supabase = createSupabaseAdmin();
  // Preserve V2's official non-calendar milestones and Manual EOD.
  // Calendar-specific metrics are overlaid from one independent read-only RPC.
  const abort = signal ?? AbortSignal.timeout(20_000);
  const [result, rows, verifiedClosings] = await Promise.all([
    supabase.rpc("milhano_get_admissions_v2_payload", {
      p_start: effective.start,
      p_end: effective.end,
    }).abortSignal(abort),
    getCalendarAppointmentRows(effective.start, effective.end, abort),
    // Count actual stage transitions, not the initial stage of imported opportunities.
    supabase.rpc("milhano_get_verified_closed_events_v1", {
      p_start: effective.start,
      p_end: effective.end,
      p_scope: "closer",
    }).abortSignal(abort),
  ]);
  if (result.error) {
    throw new Error(`Unable to load Admissions V2: ${result.error.message}`);
  }
  if (verifiedClosings.error) {
    throw new Error(`Unable to verify real Closed transitions: ${verifiedClosings.error.message}`);
  }
  const payload = normalizeNumericValues(result.data) as AdmissionsV2Payload;
  const { pasadia, retroalimentacion } = calendarMetricSummary(
    rows, effective.start, effective.end,
  );

  const updateValue = (metrics: V2CascadeMetric[], key: string, value: number) => {
    const target = metrics.find((metric) => metric.metric_key === key);
    if (!target) throw new Error(`Admissions V2 is missing ${key}`);
    target.value = value;
  };
  const insertAfter = (metrics: V2CascadeMetric[], after: string, metric: V2CascadeMetric) => {
    if (metrics.some((existing) => existing.metric_key === metric.metric_key)) {
      throw new Error(`Duplicate Admissions V2 calendar metric: ${metric.metric_key}`);
    }
    const index = metrics.findIndex((item) => item.metric_key === after);
    if (index < 0) throw new Error(`Admissions V2 is missing ${after}`);
    metrics.splice(index + 1, 0, metric);
  };
  for (const metrics of [payload.general, payload.closer.funnel]) {
    // Use identical verified events in scorecards and /v2/leads drilldown.
    updateValue(metrics, "closed", (verifiedClosings.data ?? []).length);
    updateValue(metrics, "trial_days_booked", pasadia.booked);
    updateValue(metrics, "trial_days_showed", pasadia.attended);
    insertAfter(metrics, "trial_days_booked", {
      metric_key: "trial_days_scheduled", label: "Pasadía Scheduled", value: pasadia.scheduled,
    });
    insertAfter(metrics, "trial_days_showed", {
      metric_key: "feedback_booked", label: "Retroalimentación Booked", value: retroalimentacion.booked,
    });
    insertAfter(metrics, "feedback_booked", {
      metric_key: "feedback_scheduled", label: "Retroalimentación Scheduled", value: retroalimentacion.scheduled,
    });
    insertAfter(metrics, "feedback_scheduled", {
      metric_key: "feedback_attended", label: "Retroalimentación Attended", value: retroalimentacion.attended,
    });
  }

  payload.booking_breakdown.trial_days = {
    total: pasadia.booked, cohort: pasadia.cohort,
    external: pasadia.external, scheduled: pasadia.scheduled,
  };
  payload.booking_breakdown.retroalimentacion = {
    total: retroalimentacion.booked, cohort: retroalimentacion.cohort,
    external: retroalimentacion.external, scheduled: retroalimentacion.scheduled,
  };
  // Do not classify a feedback session as a Pasadía in today's agenda.
  payload.today.trial_days_today = pasadia.today;
  payload.today.retroalimentacion_today = retroalimentacion.today;
  return payload;
}

export async function getAdmissionsV2MetricLeads(
  metricKey: string,
  scope: "general" | "setter" | "closer",
  start: string,
  end: string,
): Promise<AdmissionsV2Lead[]> {
  const effective = clampV2Range(start, end);
  const supabase = createSupabaseAdmin();

  // The same real transitions drive the Closed count and its drilldown.
  // A stage_entry at opportunity creation is NOT an enrollment event.
  if (metricKey === "closed") {
    if (scope === "setter") return [];
    const { data, error } = await supabase.rpc("milhano_get_verified_closed_events_v1", {
      p_start: effective.start,
      p_end: effective.end,
      p_scope: scope,
    });
    if (error) throw new Error(`Unable to load verified Closed events: ${error.message}`);
    return (data ?? []) as AdmissionsV2Lead[];
  }

  // The same calendar rows drive scorecards and drilldowns in V2 and Agentes.
  if (isCalendarAppointmentMetric(metricKey)) {
    if (scope === "setter") return [];
    const appointments = await getCalendarAppointmentRows(effective.start, effective.end);
    return calendarRowsAsLeads(appointments, metricKey, effective.start, effective.end);
  }

  if (isAdmissionsV2EventMetric(metricKey)) {
    const result = await supabase.rpc("milhano_get_v2_closer_metric_events", {
      p_metric_key: metricKey,
      p_scope: scope,
      p_start: effective.start,
      p_end: effective.end,
    });

    if (result.error) {
      throw new Error(`Unable to load V2 metric events: ${result.error.message}`);
    }

    const leads = (result.data ?? []) as AdmissionsV2Lead[];

    // Scheduled School Tours are counted by calendar_id + scheduled_date, even
    // without a linked GHL opportunity. The legacy detail RPC uses an INNER JOIN
    // with opportunities, which silently omits those appointments. Recover only
    // those unmatched appointments; keep the official KPI and RPC unchanged.
    let unmatchedTours: AdmissionsV2Lead[] = [];
    if (metricKey === "school_tours_scheduled" && scope !== "setter") {
      const { data: unlinked, error: unlinkedError } = await supabase
        .from("vw_milhano_appointment_events_v22")
        .select("appointment_id,ghl_contact_id,title,appointment_status,date_added,start_time,scheduled_date")
        .eq("canonical_type", "school_tour")
        .eq("calendar_id", "t1zZRpZ6fyGt09fWUjur")
        .is("metric_opportunity_id", null)
        .gte("scheduled_date", effective.start)
        .lte("scheduled_date", effective.end);
      if (unlinkedError) {
        throw new Error(`Unable to load unlinked School Tours: ${unlinkedError.message}`);
      }
      unmatchedTours = (unlinked ?? [])
        .filter((appointment) =>
          !["cancelled", "canceled"].includes((appointment.appointment_status ?? "").toLowerCase()),
        )
        .map((appointment): AdmissionsV2Lead => ({
          metric_row_id: `appointment:${appointment.appointment_id}`,
          ghl_opportunity_id: "",
          ghl_contact_id: appointment.ghl_contact_id ?? null,
          lead_name: "Cita sin opportunity vinculada",
          contact_name: null,
          student_name: null,
          phone: null,
          email: null,
          source: null,
          operational_owner: null,
          current_pipeline_role: null,
          pipeline_name: null,
          current_stage: null,
          opportunity_status: null,
          lost_reason: null,
          lead_at: "", // Unknown: never invent an opportunity creation date.
          metric_at: appointment.start_time ?? null,
          metric_event_id: appointment.appointment_id,
          metric_title: appointment.title ?? "School Tour",
          metric_status: appointment.appointment_status,
          appointment_booked_at: appointment.date_added ?? null,
          appointment_scheduled_at: appointment.start_time ?? null,
        }));
    }
    // Only read appointment dates for the events already selected by the existing metric RPC.
    // The metrics view retains historical booking-date overrides, exclusions and sibling mappings.
    const appointmentIds = Array.from(new Set(leads.map((lead) => lead.metric_event_id).filter((id): id is string => Boolean(id))));
    if (!appointmentIds.length) return unmatchedTours;

    const { data: appointments, error: datesError } = await supabase
      .from("vw_milhano_appointment_events_v22")
      .select("appointment_id,date_added,start_time")
      .in("appointment_id", appointmentIds);
    if (datesError) throw new Error(`Unable to read appointment dates: ${datesError.message}`);

    const dates = new Map((appointments ?? []).map((item) => [item.appointment_id, item]));
    return [
      ...leads.map((lead) => ({
        ...lead,
        appointment_booked_at: dates.get(lead.metric_event_id ?? "")?.date_added ?? null,
        appointment_scheduled_at: dates.get(lead.metric_event_id ?? "")?.start_time ?? null,
      })),
      ...unmatchedTours,
    ].sort((left, right) =>
      (right.metric_at ?? "").localeCompare(left.metric_at ?? "") ||
      (left.metric_event_id ?? "").localeCompare(right.metric_event_id ?? ""),
    );
  }

  const result = await supabase.rpc("milhano_get_v2_metric_leads_scoped", {
    p_metric_key: metricKey,
    p_scope: scope,
    p_start: effective.start,
    p_end: effective.end,
  });

  if (result.error) {
    throw new Error(`Unable to load V2 metric leads: ${result.error.message}`);
  }

  return ((result.data ?? []) as AdmissionsV2Lead[]).map((lead) => ({
    ...lead,
    metric_row_id: `opportunity:${lead.ghl_opportunity_id}`,
  }));
}
