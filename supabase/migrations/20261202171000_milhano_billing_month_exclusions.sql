-- Add month-specific exclusions without deleting vendors. Private data loaded separately.
alter table public.milhano_billing_vendors_v1 add column if not exists excluded_months text[] not null default '{}'::text[];
