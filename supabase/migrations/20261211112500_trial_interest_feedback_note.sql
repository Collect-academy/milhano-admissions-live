alter table openhouse.trial_bookings add column if not exists interest_feedback text, add column if not exists interest_note_state text, add column if not exists interest_note_id text, add column if not exists interest_note_nonce uuid, add column if not exists interest_note_updated_at timestamptz;
CREATE OR REPLACE FUNCTION public.milhano_oh_trial_v1(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_actor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 g openhouse.trial_grades%rowtype; b openhouse.trial_bookings%rowtype; d date; localnow timestamp:=now() at time zone 'America/Merida'; n int; k text; phone10 text:=openhouse.phone10(p_payload->>'phone'); child text:=trim(coalesce(p_payload->>'child','')); guardian text:=trim(coalesce(p_payload->>'guardian','')); em text:=lower(trim(coalesce(p_payload->>'email',''))); rid uuid; fid uuid; fcount int; is_admin boolean:=false; days jsonb;
begin
 if p_action in ('availability','book') then
   if localnow::date>date '2027-01-31' then return jsonb_build_object('error','El periodo de pasadías ha finalizado.');end if;
   if coalesce(p_payload->>'bucket','') !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','Solicitud inválida.');end if;
   foreach k in array array['trial:global','trial:'||(p_payload->>'bucket')] loop
     insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01'))
     on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
     if n>(case when k='trial:global' then 500 else 80 end) then return jsonb_build_object('error','Demasiadas solicitudes. Intenta más tarde.','code','rate');end if;
   end loop;
   select * into g from openhouse.trial_grades where code=p_payload->>'grade';
   if not found then return jsonb_build_object('error','Selecciona un grado válido.');end if;
   if p_action='availability' then
     select coalesce(jsonb_agg(jsonb_build_object('date',s.d,'remaining',greatest(0,g.capacity-coalesce(q.used,0))) order by s.d),'[]'::jsonb) into days
     from (select (date '2026-12-02'+i)::date d from generate_series(0,60) i) s
     left join lateral(select count(*)::int used from openhouse.trial_bookings t where t.grade_code=g.code and t.visit_date=s.d and t.status='booked') q on true
     where openhouse.trial_day_allowed(s.d,g.level) and s.d>localnow::date
       and not exists(select 1 from openhouse.trial_days_blocked x where x.visit_date=s.d and x.grade_code=g.code)
       and not exists(select 1 from public.milhano_ghl_appointments a where a.calendar_id='a0bvCaXgCdVwSrgPELza' and a.start_time>=s.d::timestamp at time zone 'America/Merida' and a.start_time<(s.d+1)::timestamp at time zone 'America/Merida' and lower(coalesce(a.appointment_status,'')) not in ('cancelled','canceled','noshow','no_show','no show') and not exists(select 1 from openhouse.trial_bookings linked where linked.ghl_appointment_id=a.appointment_id and linked.status='booked' and linked.sync_state='confirmed'));
     return jsonb_build_object('days',days,'capacity',g.capacity);
   end if;
 else
   select exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and u.role='admin') into is_admin;
   if not is_admin and not exists(select 1 from public.milhano_app_users u join openhouse.staff s on s.app_user_id=u.id::text where u.id::text=p_actor and u.is_active) then return jsonb_build_object('error','Acceso no autorizado.','code','forbidden');end if;
   if p_action='list' then
     return jsonb_build_object('bookings',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('grade_label',gg.label,'event_key',f.event_key,'event_contact_id',f.ghl_contact_id,'event_attendance',f.attendance,'booked_today',t.created_at>=timestamptz '2026-12-11 00:00:00-06' and t.created_at<timestamptz '2026-12-12 00:00:00-06') order by t.visit_date,gg.sort_order,t.child_name) from openhouse.trial_bookings t join openhouse.trial_grades gg on gg.code=t.grade_code left join openhouse.families f on f.id=t.family_id),'[]'::jsonb),'blocks',coalesce((select jsonb_agg(to_jsonb(t) order by visit_date,grade_code) from openhouse.trial_days_blocked t),'[]'::jsonb),'admin',is_admin);
   end if;
   if not is_admin then return jsonb_build_object('error','Solo administración puede cancelar o bloquear.','code','forbidden');end if;
 end if;
 -- All capacity-changing actions serialized; no stale availability can overbook.
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-trial-2026-2027',0));
 if p_action='book' then
   if coalesce(p_payload->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_payload->>'request_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' or length(child)<3 or length(child)>150 or length(guardian)<3 or length(guardian)>150 or phone10='' or length(em)>254 or (em<>'' and em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then return jsonb_build_object('error','Completa los datos requeridos correctamente.');end if;
   d:=(p_payload->>'date')::date; rid:=(p_payload->>'request_id')::uuid;
   select * into b from openhouse.trial_bookings where request_id=rid;
   if found then
     if b.status='booked' and b.phone=phone10 and b.child_key=openhouse.norm(child) and b.grade_code=g.code and b.visit_date=d then return jsonb_build_object('ok',true,'reference',b.id,'date',d,'grade',g.label,'already',true);end if;
     return jsonb_build_object('error','Solicitud ya utilizada. Actualiza el formulario.');
   end if;
   if d<=localnow::date or not openhouse.trial_day_allowed(d,g.level) or exists(select 1 from openhouse.trial_days_blocked x where x.visit_date=d and x.grade_code=g.code) or exists(select 1 from public.milhano_ghl_appointments a where a.calendar_id='a0bvCaXgCdVwSrgPELza' and a.start_time>=d::timestamp at time zone 'America/Merida' and a.start_time<(d+1)::timestamp at time zone 'America/Merida' and lower(coalesce(a.appointment_status,'')) not in ('cancelled','canceled','noshow','no_show','no show') and not exists(select 1 from openhouse.trial_bookings linked where linked.ghl_appointment_id=a.appointment_id and linked.status='booked' and linked.sync_state='confirmed')) then return jsonb_build_object('error','La fecha no está disponible. Elige otra.');end if;
   if exists(select 1 from openhouse.trial_bookings where phone=phone10 and child_key=openhouse.norm(child) and grade_code=g.code and status='booked') then return jsonb_build_object('error','Ya existe una pasadía activa para este alumno. Acércate al equipo si necesitas cambiarla.');end if;
   select count(*) into n from openhouse.trial_bookings where grade_code=g.code and visit_date=d and status='booked';
   if n>=g.capacity then return jsonb_build_object('error','El último lugar ya fue reservado. Elige otra fecha.','code','full');end if;
   -- Explicit family selection wins; manual entry today can match one present December family by exact WhatsApp.
   if nullif(p_payload->>'family_id','') is not null then
    if (p_payload->>'family_id') !~ '^[0-9a-fA-F-]{36}$' then return jsonb_build_object('error','Familia inválida.','code','family_changed');end if;
    select f.id into fid from openhouse.families f where f.id=(p_payload->>'family_id')::uuid and f.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(f.phone)=phone10;
    if fid is null then return jsonb_build_object('error','La familia seleccionada ya no coincide.','code','family_changed');end if;
   elsif localnow::date=date '2026-12-11' then
    select count(*) into fcount from openhouse.families f where f.event_key=date '2026-12-11' and f.attendance='present' and openhouse.phone10(f.phone)=phone10;
    if fcount=1 then select f.id into fid from openhouse.families f where f.event_key=date '2026-12-11' and f.attendance='present' and openhouse.phone10(f.phone)=phone10;end if;
   end if;
   insert into openhouse.trial_bookings(grade_code,visit_date,child_name,child_key,guardian_name,phone,email,request_id,family_id,interest_feedback,interest_note_state) values(g.code,d,child,openhouse.norm(child),guardian,phone10,em,rid,fid,nullif(left(trim(coalesce(p_payload->>'interest_feedback','')),1500),''),case when trim(coalesce(p_payload->>'interest_feedback',''))<>'' then 'pending' else null end) returning * into b;
   return jsonb_build_object('ok',true,'reference',b.id,'date',d,'grade',g.label);
 elsif p_action='cancel' then
   update openhouse.trial_bookings set status='cancelled',cancelled_at=now(),cancelled_by=p_actor where id=(p_payload->>'id')::uuid and status='booked' and sync_state in ('pending','failed') and ghl_appointment_id is null;
   return jsonb_build_object('ok',found);
 elsif p_action in ('block','unblock') then
   d:=(p_payload->>'date')::date;
   select * into g from openhouse.trial_grades where code=p_payload->>'grade';
   if not found or not openhouse.trial_day_allowed(d,g.level) then return jsonb_build_object('error','Fecha o grado inválido.');end if;
   if p_action='block' then
     if exists(select 1 from openhouse.trial_bookings where visit_date=d and grade_code=g.code and status='booked') then return jsonb_build_object('error','Hay reservas activas. Revisa esas familias primero.');end if;
     insert into openhouse.trial_days_blocked values(d,g.code,left(coalesce(nullif(p_payload->>'reason',''),'Bloqueo administrativo'),200)) on conflict do nothing;
   else delete from openhouse.trial_days_blocked where visit_date=d and grade_code=g.code;
   end if;
   return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','Operación inválida.');
end $function$;
create or replace function public.milhano_oh_trial_interest_note_v1(p_action text,p_payload jsonb,p_actor text default null) returns jsonb language plpgsql set search_path to '' as $$
declare t openhouse.trial_bookings%rowtype; fid uuid; nonce uuid; cid text; n int; ev date; mode text:=p_payload->>'mode'; st text:=p_payload->>'state';
begin
 if coalesce(p_payload->>'id','') !~ '^[0-9a-fA-F-]{36}$' then return jsonb_build_object('error','Reserva inválida.'); end if;
 fid:=(p_payload->>'id')::uuid;
 if p_action='finish' then
  if st not in ('confirmed','failed','review') or coalesce(p_payload->>'nonce','') !~ '^[0-9a-fA-F-]{36}$' or (st='confirmed' and nullif(p_payload->>'note_id','') is null) then return jsonb_build_object('error','Resultado inválido.');end if;
  update openhouse.trial_bookings set interest_note_state=st,interest_note_id=coalesce(nullif(p_payload->>'note_id',''),interest_note_id),interest_note_nonce=null,interest_note_updated_at=now() where id=fid and interest_note_state='sending' and interest_note_nonce=(p_payload->>'nonce')::uuid;
  return jsonb_build_object('ok',found);
 end if;
 if p_action<>'claim' or mode not in ('auto','admin') then return jsonb_build_object('error','Operación inválida.');end if;
 if mode='admin' and not exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and u.role='admin') then return jsonb_build_object('error','No autorizado.');end if;
 select * into t from openhouse.trial_bookings where id=fid for update;
 if not found or t.status<>'booked' or nullif(t.interest_feedback,'') is null then return jsonb_build_object('claimed',false,'reason','Sin respuesta pendiente.');end if;
 if mode='auto' and (t.request_id::text is distinct from p_payload->>'request_id' or t.created_at<now()-interval '10 minutes') then return jsonb_build_object('claimed',false,'reason','Solicitud no válida.');end if;
 if t.interest_note_state not in ('pending','failed') or t.interest_note_id is not null then return jsonb_build_object('claimed',false,'reason','Nota ya enviada o requiere conciliación.');end if;
 if t.family_id is not null then select f.ghl_contact_id,f.event_key into cid,ev from openhouse.families f where f.id=t.family_id and openhouse.phone10(f.phone)=t.phone;
 else select count(distinct f.ghl_contact_id),min(f.ghl_contact_id) into n,cid from openhouse.families f where f.event_key in(date '2026-11-27',date '2026-12-11') and openhouse.phone10(f.phone)=t.phone and f.ghl_contact_id is not null; if n<>1 then cid:=null;end if;end if;
 nonce:=gen_random_uuid();
 update openhouse.trial_bookings set interest_note_state='sending',interest_note_nonce=nonce,interest_note_updated_at=now() where id=fid;
 return jsonb_build_object('claimed',true,'nonce',nonce,'contact_id',cid,'phone',t.phone,'feedback',t.interest_feedback,'child',t.child_name,'date',t.visit_date,'event_key',ev,'reference',fid);
end $$;
revoke all on function public.milhano_oh_trial_interest_note_v1(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_trial_interest_note_v1(text,jsonb,text) to service_role;