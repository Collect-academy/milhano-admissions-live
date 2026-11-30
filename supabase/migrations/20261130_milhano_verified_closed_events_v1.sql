-- 2026-11-30 · Closed/Enrolled only after real, non-inferred stage transitions.
-- Applied in Supabase as milhano_closed_only_real_stage_change_20261130.
-- Additive, read-only function. No changes to original V2 or Agents SQL.
-- IMPORTANT: a stage transition is not independent proof of Won/enrolled status.
CREATE OR REPLACE FUNCTION public.milhano_get_verified_closed_events_v1(p_start date, p_end date, p_scope text DEFAULT 'closer'::text)
 RETURNS TABLE(metric_row_id text, ghl_opportunity_id text, ghl_contact_id text, lead_name text, contact_name text, student_name text, phone text, email text, source text, operational_owner text, current_pipeline_role text, pipeline_name text, current_stage text, opportunity_status text, lost_reason text, lead_at timestamp with time zone, metric_at timestamp with time zone, metric_event_id text, metric_title text, metric_status text)
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
 SELECT metric_row_id,ghl_opportunity_id,ghl_contact_id,lead_name,contact_name,student_name,phone,email,source,
        operational_owner,current_pipeline_role,pipeline_name,current_stage,opportunity_status,lost_reason,
        lead_at,metric_at,metric_event_id,metric_title,metric_status
 FROM (
   SELECT DISTINCT ON (o.ghl_opportunity_id)
    ('closed:' || o.ghl_opportunity_id)::text AS metric_row_id,
    o.ghl_opportunity_id,
    o.ghl_contact_id,
    coalesce(nullif(trim(o.student_name),''),nullif(trim(o.opportunity_name),''),
             nullif(trim(o.contact_name),''),o.ghl_contact_id,'Lead sin identificar')::text AS lead_name,
    o.contact_name,o.student_name,o.phone,o.email,o.source,
    coalesce(nullif(trim(o.assigned_user),''),nullif(trim(o.historical_advisor),''),
             'Sin asignar')::text AS operational_owner,
    (case when o.pipeline_id='L9nSVkwjFsHN5WFDs3Aa' then 'legacy'
          when o.pipeline_id='GYqHbZyWUxxc3K03efVT' then 'setter'
          when o.pipeline_id='z1FEJfbtOHusjdwe40Ko' then 'closer'
          else null end)::text AS current_pipeline_role,
    o.pipeline_name,o.current_stage,o.status::text AS opportunity_status,
    o.lost_reason,o.created_at AS lead_at,e.event_timestamp AS metric_at,
    null::text AS metric_event_id,
    'Closed / Enrolled · stage_change verificado'::text AS metric_title,
    o.status::text AS metric_status
   FROM public.vw_milhano_stage_events_metrics e
   JOIN public.vw_milhano_opportunities_current o ON o.ghl_opportunity_id=e.ghl_opportunity_id
   WHERE p_scope IN ('general','closer')
     AND p_start IS NOT NULL AND p_end IS NOT NULL AND p_start<=p_end
     AND e.is_valid=true
     AND e.event_type='stage_change'
     AND e.is_inferred=false
     AND e.from_stage IS NOT NULL
     AND lower(trim(e.from_stage)) IS DISTINCT FROM lower(trim(e.to_stage))
     AND lower(trim(coalesce(e.to_stage,''))) IN ('closed/enrolled','closed / enrolled','inscrito')
     AND (e.event_timestamp AT TIME ZONE 'America/Merida')::date
        BETWEEN greatest(p_start,date '2026-09-01') AND p_end
   ORDER BY o.ghl_opportunity_id,e.event_timestamp DESC,e.event_id DESC
 ) verified
 ORDER BY metric_at DESC NULLS LAST,lead_name,metric_row_id;
$function$

REVOKE ALL ON FUNCTION public.milhano_get_verified_closed_events_v1(date,date,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.milhano_get_verified_closed_events_v1(date,date,text)
  TO service_role;
