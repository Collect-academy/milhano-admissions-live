-- Independent December Open House registration receipts; no historical tables altered.
create schema if not exists openhouse_dec2026;
revoke all on schema openhouse_dec2026 from public, anon, authenticated;
create table if not exists openhouse_dec2026.registrations (
 id uuid primary key default gen_random_uuid(),
 phone text not null unique check (phone ~ '^[0-9]{10}$'),
 guardian text not null check (char_length(guardian) between 3 and 120),
 email text not null check (char_length(email) between 5 and 254),
 grade text not null check (grade in ('p1','p2','p3','p4','p5','p6','s1','s2','s3','prep')),
 consent_version text not null check (consent_version='oh-dic-2026-v1'),
 consent_at timestamptz not null default now(),
 state text not null default 'pending' check (state in ('pending','processing','confirmed','review')),
 contact_id text,
 opportunity_id text,
 note_id text,
 detail text,
 updated_at timestamptz not null default now()
);
create table if not exists openhouse_dec2026.rate_buckets (
 bucket text primary key, window_start timestamptz not null, hits integer not null check (hits>0)
);
alter table openhouse_dec2026.registrations enable row level security;
alter table openhouse_dec2026.rate_buckets enable row level security;
revoke all on all tables in schema openhouse_dec2026 from public, anon, authenticated;
