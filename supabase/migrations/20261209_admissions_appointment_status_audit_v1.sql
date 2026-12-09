-- Audit for status-only mutations initiated from the private admissions agenda.
create schema if not exists admissions_ops;
revoke all on schema admissions_ops from public, anon, authenticated;
create table if not exists admissions_ops.appointment_status_audit (
 id uuid primary key default gen_random_uuid(),
 appointment_id text not null,
 calendar_id text not null,
 contact_id text not null,
 actor_id text not null,
 actor_name text not null,
 prior_status text not null,
 requested_status text not null,
 observed_status text,
 outcome text not null default 'pending' check(outcome in ('pending','verified','review','rejected')),
 detail text,
 created_at timestamptz not null default now(),
 finished_at timestamptz
);
alter table admissions_ops.appointment_status_audit enable row level security;
revoke all on admissions_ops.appointment_status_audit from public, anon, authenticated;
create index if not exists appointment_status_audit_by_appointment on admissions_ops.appointment_status_audit(appointment_id,created_at desc);
