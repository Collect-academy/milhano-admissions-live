-- Independent December Open House feedback; no appointment or capacity mutations.
create table if not exists openhouse.event_interest_feedback (
 id uuid primary key default gen_random_uuid(),
 event_key date not null default date '2026-12-11',
 phone text not null,
 guardian text,
 family_id uuid references openhouse.families(id),
 contact_id text,
 feedback text not null check(length(feedback) between 1 and 1500),
 created_at timestamptz not null default now(),
 note_state text not null default 'pending' check(note_state in ('pending','sending','confirmed','failed','review')),
 note_id text,
 nonce uuid,
 updated_at timestamptz not null default now(),
 unique(event_key,phone,feedback)
);
alter table openhouse.event_interest_feedback enable row level security;
revoke all on openhouse.event_interest_feedback from public,anon,authenticated;
create or replace function public.milhano_oh_event_interest_v1(p_action text,p_payload jsonb default '{}'::jsonb,p_actor text default null) returns jsonb language plpgsql set search_path to '' as $$
declare r openhouse.event_interest_feedback%rowtype; ph text:=openhouse.phone10(p_payload->>'phone'); fb text:=trim(coalesce(p_payload->>'feedback','')); ev constant date:=date '2026-12-11'; k text; n int; fid uuid; cid text; nam text; rid uuid; claim_nonce uuid; mode text:=p_payload->>'mode'; st text:=p_payload->>'state'; admin_ok boolean;
begin
 if p_action='submit' then
  if (now() at time zone 'America/Merida')::date not between ev and date '2027-01-31' or coalesce(p_payload->>'bucket','') !~ '^[a-f0-9]{64}$' or ph='' or length(fb) not between 1 and 1500 then return jsonb_build_object('error','Escribe un WhatsApp válido y tu comentario.');end if;
  foreach k in array array['interest:global','interest:'||(p_payload->>'bucket')] loop
   insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01')) on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
   if n>(case when k='interest:global' then 500 else 40 end) then return jsonb_build_object('error','Demasiadas solicitudes. Intenta más tarde.','code','rate');end if;
  end loop;
  select count(*),min(f.id::text)::uuid,min(f.ghl_contact_id),min(f.name) into n,fid,cid,nam from openhouse.families f where f.event_key=ev and openhouse.phone10(f.phone)=ph;
  if n<>1 then fid:=null;cid:=null;nam:=null;end if;
  insert into openhouse.event_interest_feedback(event_key,phone,guardian,family_id,contact_id,feedback) values(ev,ph,coalesce(nam,nullif(left(trim(coalesce(p_payload->>'guardian','')),150),'')),fid,cid,fb)
  on conflict(event_key,phone,feedback) do nothing returning * into r;
  if not found then select * into r from openhouse.event_interest_feedback where event_key=ev and phone=ph and feedback=fb;end if;
  return jsonb_build_object('ok',true,'reference',r.id,'created_at',r.created_at);
 end if;
 if p_action='list' then
  select exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and (u.role='admin' or exists(select 1 from openhouse.staff s where s.app_user_id=u.id::text))) into admin_ok;
  if not admin_ok then return jsonb_build_object('error','No autorizado.','code','forbidden');end if;
  return jsonb_build_object('responses',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'phone',r.phone,'guardian',r.guardian,'family_id',r.family_id,'contact_id',r.contact_id,'feedback',r.feedback,'created_at',r.created_at,'note_state',r.note_state,'note_id',r.note_id,'attended',f.attendance='present','booked',exists(select 1 from openhouse.trial_bookings b where b.status='booked' and b.family_id=r.family_id and b.created_at>=timestamptz '2026-12-11 00:00:00-06' and b.created_at<timestamptz '2026-12-12 00:00:00-06')) order by r.created_at desc) from openhouse.event_interest_feedback r left join openhouse.families f on f.id=r.family_id where r.event_key=ev),'[]'::jsonb));
 end if;
 if coalesce(p_payload->>'id','') !~ '^[0-9a-fA-F-]{36}$' then return jsonb_build_object('error','Referencia inválida.');end if;
 rid:=(p_payload->>'id')::uuid;
 if p_action='finish' then
  if st not in ('confirmed','failed','review') or coalesce(p_payload->>'nonce','') !~ '^[0-9a-fA-F-]{36}$' or (st='confirmed' and nullif(p_payload->>'note_id','') is null) then return jsonb_build_object('error','Resultado inválido.');end if;
  update openhouse.event_interest_feedback set note_state=st,note_id=coalesce(nullif(p_payload->>'note_id',''),note_id),contact_id=coalesce(nullif(p_payload->>'contact_id',''),contact_id),nonce=null,updated_at=now() where id=rid and note_state='sending' and nonce=(p_payload->>'nonce')::uuid;
  return jsonb_build_object('ok',found);
 end if;
 if p_action<>'claim' or mode not in ('auto','admin') then return jsonb_build_object('error','Operación inválida.');end if;
 if mode='admin' and not exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and u.role='admin') then return jsonb_build_object('error','No autorizado.');end if;
 select * into r from openhouse.event_interest_feedback where id=rid and event_key=ev for update;
 if not found or r.note_state not in ('pending','failed') or r.note_id is not null or (mode='auto' and (r.created_at<now()-interval '10 minutes' or r.phone is distinct from ph)) then return jsonb_build_object('claimed',false,'reason','Nota ya enviada o requiere revisión.');end if;
 claim_nonce:=gen_random_uuid();
 update openhouse.event_interest_feedback set note_state='sending',nonce=claim_nonce,updated_at=now() where id=rid;
 return jsonb_build_object('claimed',true,'nonce',claim_nonce,'contact_id',r.contact_id,'phone',r.phone,'feedback',r.feedback,'guardian',r.guardian,'reference',r.id,'event_key',r.event_key);
end $$;
revoke all on function public.milhano_oh_event_interest_v1(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_event_interest_v1(text,jsonb,text) to service_role;