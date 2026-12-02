-- Additive isolated modules. No financial source data belongs in this public repository.
create table if not exists public.milhano_billing_vendors_v1 (
 company text not null check(company in ('collect','milhano')),
 sort_order integer not null check(sort_order>0),
 concept text not null,
 category text not null,
 portal_url text check(portal_url is null or portal_url like 'https://%'),
 gmail_terms text,
 account_verified boolean not null default false,
 primary key(company,sort_order)
);
create table if not exists public.milhano_campaign_registry_v1 (
 pipeline_id text primary key,
 name text not null,
 event_key text
);
create table if not exists public.milhano_campaign_members_v1 (
 pipeline_id text not null references public.milhano_campaign_registry_v1(pipeline_id),
 opportunity_id text not null,
 contact_id text,
 first_observed_at timestamptz,
 primary key(pipeline_id,opportunity_id)
);
create table if not exists public.milhano_campaign_links_v1 (
 pipeline_id text not null,
 opportunity_id text not null,
 downstream_opportunity_id text not null,
 evidence text not null check(length(trim(evidence))>0),
 verified_at timestamptz not null default now(),
 primary key(pipeline_id,opportunity_id,downstream_opportunity_id),
 unique(pipeline_id,downstream_opportunity_id),
 foreign key(pipeline_id,opportunity_id) references public.milhano_campaign_members_v1(pipeline_id,opportunity_id)
);
alter table public.milhano_billing_vendors_v1 enable row level security;
alter table public.milhano_campaign_registry_v1 enable row level security;
alter table public.milhano_campaign_members_v1 enable row level security;
alter table public.milhano_campaign_links_v1 enable row level security;
revoke all on public.milhano_billing_vendors_v1,public.milhano_campaign_registry_v1,public.milhano_campaign_members_v1,public.milhano_campaign_links_v1 from public,anon,authenticated;
grant select,insert,update on public.milhano_billing_vendors_v1,public.milhano_campaign_registry_v1,public.milhano_campaign_members_v1,public.milhano_campaign_links_v1 to service_role;

create or replace function public.milhano_get_campaign_report_v1(p_pipeline_id text,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path = '' as $$
with registry as (
 select * from public.milhano_campaign_registry_v1 where pipeline_id=p_pipeline_id
), observations as (
 select m.opportunity_id,m.contact_id,m.first_observed_at from public.milhano_campaign_members_v1 m join registry r on r.pipeline_id=m.pipeline_id
 union all
 select o.ghl_opportunity_id,o.ghl_contact_id,o.created_at from public.milhano_opportunities o join registry r on r.pipeline_id=o.pipeline_id
 union all
 select e.ghl_opportunity_id,e.ghl_contact_id,e.event_timestamp from public.vw_milhano_stage_events_metrics e join registry r on r.pipeline_id=e.pipeline_id where e.is_valid and not coalesce(e.is_inferred,false)
 union all
 select f.ghl_opportunity_id,f.ghl_contact_id,null::timestamptz from openhouse.families f join registry r on r.event_key=f.event_key::text where f.origin='ghl'
), cohort as (
 select opportunity_id,case when count(distinct contact_id)=1 then max(contact_id) end contact_id,min(first_observed_at) first_observed_at
 from observations where opportunity_id is not null and opportunity_id<>'' group by opportunity_id
), identities as (
 select opportunity_id,opportunity_id as linked_id from cohort
 union
 select c.opportunity_id,l.downstream_opportunity_id from cohort c join public.milhano_campaign_links_v1 l on l.pipeline_id=p_pipeline_id and l.opportunity_id=c.opportunity_id
), changes as (
 select i.opportunity_id,e.event_id,e.event_timestamp,e.from_stage,e.to_stage,
        exists(select 1 from public.milhano_v2_stage_map m where m.stage_id=e.to_stage_id and m.pipeline_id=e.pipeline_id and m.canonical_key='closer_closed_enrolled') as is_closed
 from identities i join cohort c on c.opportunity_id=i.opportunity_id
 join public.vw_milhano_stage_events_metrics e on e.ghl_opportunity_id=i.linked_id
 where e.is_valid and not coalesce(e.is_inferred,false) and e.event_type='stage_change' and e.from_stage is not null and e.from_stage is distinct from e.to_stage
 and c.first_observed_at is not null and e.event_timestamp>=c.first_observed_at
), history as (
 select opportunity_id,count(distinct event_id) stage_changes,bool_or(is_closed) closed,
 jsonb_agg(jsonb_build_object('at',event_timestamp,'from',from_stage,'to',to_stage) order by event_timestamp,event_id) history
 from changes group by opportunity_id
), bookings as (
 select i.opportunity_id,
 bool_or(a.calendar_id='t1zZRpZ6fyGt09fWUjur') st_booked,
 bool_or(a.calendar_id='a0bvCaXgCdVwSrgPELza') trial_booked,
 bool_or(a.calendar_id='Vkw8NTh2ag1QyEzu962b') feedback_booked
 from identities i join cohort c on c.opportunity_id=i.opportunity_id
 join public.vw_milhano_appointment_events_v22 a on coalesce(a.metric_opportunity_id,a.source_opportunity_id)=i.linked_id
 where c.first_observed_at is not null and a.date_added>=c.first_observed_at
 group by i.opportunity_id
), possible as (
 select c.opportunity_id,count(distinct o.ghl_opportunity_id) possible_duplicates
 from cohort c join public.milhano_opportunities o on o.ghl_contact_id=c.contact_id
 where c.first_observed_at is not null and o.created_at>=c.first_observed_at and o.pipeline_id in (
 select distinct pipeline_id from public.milhano_v2_stage_map where pipeline_role in ('setter','closer')
 ) and not exists(select 1 from identities i where i.opportunity_id=c.opportunity_id and i.linked_id=o.ghl_opportunity_id)
 group by c.opportunity_id
), members as (
 select c.*,o.pipeline_name current_pipeline,o.current_stage,
 (o.ghl_opportunity_id is not null) in_replica,coalesce(h.stage_changes,0) stage_changes,coalesce(h.history,'[]'::jsonb) history,
 coalesce(h.closed,false) closed,coalesce(b.st_booked,false) st_booked,coalesce(b.trial_booked,false) trial_booked,coalesce(b.feedback_booked,false) feedback_booked,
 coalesce(p.possible_duplicates,0) possible_duplicates
 from cohort c left join public.milhano_opportunities o on o.ghl_opportunity_id=c.opportunity_id
 left join history h on h.opportunity_id=c.opportunity_id left join bookings b on b.opportunity_id=c.opportunity_id left join possible p on p.opportunity_id=c.opportunity_id
), stats as (
 select jsonb_build_object('opportunities',count(*),'contacts',count(distinct contact_id),'known_entry',count(first_observed_at),
 'current_replica',count(*) filter(where in_replica),'st_booked',count(*) filter(where st_booked),'trial_booked',count(*) filter(where trial_booked),
 'feedback_booked',count(*) filter(where feedback_booked),'closed',count(*) filter(where closed),'possible_duplicates',count(*) filter(where possible_duplicates>0)) summary from members
), oh as (
 select case when exists(select 1 from registry where event_key is not null) then jsonb_build_object(
 'registered',count(*) filter(where f.origin='ghl'),'registered_present',count(*) filter(where f.origin='ghl' and f.attendance='present'),
 'walk_ins',count(*) filter(where f.origin='walkin' and f.attendance='present'),'present_total',count(*) filter(where f.attendance='present')) end data
 from openhouse.families f join registry r on r.event_key=f.event_key::text
)
select case when exists(select 1 from registry) then jsonb_build_object('summary',stats.summary,'open_house',oh.data,'members',
 coalesce((select jsonb_agg(to_jsonb(m) order by m.first_observed_at nulls last,m.opportunity_id) from
 (select * from members order by first_observed_at nulls last,opportunity_id limit 50 offset greatest(0,least(coalesce(p_offset,0),1000000))) m),'[]'::jsonb)) end
from stats cross join oh;
$$;
revoke all on function public.milhano_get_campaign_report_v1(text,integer) from public,anon,authenticated;
grant execute on function public.milhano_get_campaign_report_v1(text,integer) to service_role;
