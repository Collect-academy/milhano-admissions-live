-- December event isolated from November; keep all existing functions and records.
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_feedback_v1(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_actor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 g openhouse.trial_grades%rowtype; t openhouse.trial_bookings%rowtype; f openhouse.families%rowtype; b openhouse.feedback_bookings%rowtype;
 localday date:=(now() at time zone 'America/Merida')::date; earliest date; d date;
 ph text:=openhouse.phone10(p_payload->>'phone'); child text:=trim(coalesce(p_payload->>'child','')); ck text:=openhouse.norm(p_payload->>'child');
 guardian text:=trim(coalesce(p_payload->>'guardian','')); em text:=lower(trim(coalesce(p_payload->>'email','')));
 mode text:=p_payload->>'mode'; fid uuid; rid uuid; n int; k text; days jsonb; admin_ok boolean;
begin
 if p_action in ('list','cancel') then
  select exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and u.role='admin') into admin_ok;
  if not admin_ok and not exists(select 1 from public.milhano_app_users u join openhouse.staff s on s.app_user_id=u.id::text where u.id::text=p_actor and u.is_active) then return jsonb_build_object('error','Acceso no autorizado.','code','forbidden');end if;
  if p_action='list' then return jsonb_build_object('bookings',coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object('grade_label',gg.label,'trial_date',tt.visit_date) order by x.visit_date,gg.sort_order,x.child_name) from openhouse.feedback_bookings x join openhouse.trial_grades gg on gg.code=x.grade_code left join openhouse.trial_bookings tt on tt.id=x.trial_booking_id),'[]'::jsonb),'admin',admin_ok);end if;
  if not admin_ok then return jsonb_build_object('error','Solo administración puede cancelar.','code','forbidden');end if;
  perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-trial-2026-2027',0));
  update openhouse.feedback_bookings set status='cancelled',cancelled_at=now(),cancelled_by=p_actor where id=(p_payload->>'id')::uuid and status='booked';
  return jsonb_build_object('ok',found);
 end if;
 if p_action not in ('availability','book') then return jsonb_build_object('error','Operación inválida.');end if;
 if localday>date '2027-01-31' then return jsonb_build_object('error','El periodo de retroalimentación ha finalizado.');end if;
 if coalesce(p_payload->>'bucket','') !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','Solicitud inválida.');end if;
 foreach k in array array['feedback:global','feedback:'||(p_payload->>'bucket')] loop
  insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01'))
  on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
  if n>(case when k='feedback:global' then 500 else 80 end) then return jsonb_build_object('error','Demasiadas consultas. Intenta más tarde.','code','rate');end if;
 end loop;
 select * into g from openhouse.trial_grades where code=p_payload->>'grade';
 if not found or ph='' or length(ck)<3 or length(child)>150 or mode is null or mode not in ('prior','scheduled') then return jsonb_build_object('error','Indica alumno, grado, WhatsApp y situación de pasadía.');end if;
 if p_action='book' then
  perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-trial-2026-2027',0));
  if coalesce(p_payload->>'request_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' or coalesce(p_payload->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('error','Fecha o solicitud inválida.');end if;
  rid:=(p_payload->>'request_id')::uuid; d:=(p_payload->>'date')::date;
  select * into b from openhouse.feedback_bookings where request_id=rid;
  if found then
   if b.status='booked' and b.phone=ph and b.child_key=ck and b.grade_code=g.code and b.visit_date=d then return jsonb_build_object('ok',true,'reference',b.id,'date',b.visit_date,'grade',g.label,'already',true);end if;
   return jsonb_build_object('error','Solicitud ya utilizada.');end if;
 end if;
 select * into t from openhouse.trial_bookings x where x.phone=ph and x.child_key=ck and x.grade_code=g.code and x.status='booked' order by x.visit_date desc limit 1;
 if mode='scheduled' and t.id is null then return jsonb_build_object('error','No encontramos una pasadía activa para ese alumno y grado. Verifica el nombre tal como lo registraste o agenda primero la pasadía.','code','trial_missing');end if;
 earliest:=greatest(localday+1,coalesce(t.visit_date+1,localday+1));
 if p_action='availability' then
  select coalesce(jsonb_agg(jsonb_build_object('date',s.d,'remaining',1) order by s.d),'[]'::jsonb) into days
  from (select date '2026-12-02'+i as d from generate_series(0,60) i) s
  where s.d>=earliest and openhouse.trial_day_allowed(s.d,g.level)
    and not exists(select 1 from openhouse.trial_days_blocked x where x.visit_date=s.d and x.grade_code=g.code);
  return jsonb_build_object('days',days);
 end if;
 if d<earliest or not openhouse.trial_day_allowed(d,g.level) or exists(select 1 from openhouse.trial_days_blocked x where x.visit_date=d and x.grade_code=g.code) then return jsonb_build_object('error','Elige una fecha habilitada posterior a la pasadía.','code','date_unavailable');end if;
 if nullif(p_payload->>'family_id','') is not null then
  if p_payload->>'family_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return jsonb_build_object('error','Familia inválida.','code','family_changed');end if;
  fid:=(p_payload->>'family_id')::uuid;
  select * into f from openhouse.families ff where ff.id=fid and ff.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(ff.phone)=ph;
  if not found then return jsonb_build_object('error','La familia seleccionada ya no coincide.','code','family_changed');end if;
  guardian:=f.name; em:=coalesce(f.email,'');
 elsif t.id is not null then guardian:=t.guardian_name;em:=t.email;
 end if;
 if length(guardian)<3 or length(guardian)>150 or length(em)>254 or (em<>'' and em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then return jsonb_build_object('error','Completa los datos del tutor.');end if;
 if exists(select 1 from openhouse.feedback_bookings x where x.phone=ph and x.child_key=ck and x.grade_code=g.code and x.status='booked') then return jsonb_build_object('error','Ya existe una retroalimentación para este alumno. Acércate al equipo para cambiarla.');end if;
 insert into openhouse.feedback_bookings(grade_code,visit_date,child_name,child_key,guardian_name,phone,email,family_id,trial_booking_id,prior_declared,request_id)
 values(g.code,d,child,ck,guardian,ph,em,fid,t.id,mode='prior' and (t.id is null or t.visit_date<localday),rid) returning * into b;
 return jsonb_build_object('ok',true,'reference',b.id,'date',d,'grade',g.label);
end $function$;
revoke all on function public.milhano_oh_dec_feedback_v1(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_feedback_v1(text,jsonb,text) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_merge_v1(p_rows jsonb, p_actor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r jsonb; cid text; n int; conflicts int:=0; linked uuid; ev constant date:='2026-12-11';
begin
 if not exists(select 1 from public.milhano_app_users where id::text=p_actor and is_active and role='admin') then return jsonb_build_object('error','Solo administración puede sincronizar.'); end if;
 if jsonb_typeof(p_rows) is distinct from 'array' then return jsonb_build_object('error','Respuesta inválida.'); end if;
 n:=jsonb_array_length(p_rows);
 if n<1 or n>5000 or n<>(select count(distinct x->>'ghl_contact_id') from jsonb_array_elements(p_rows) x) then return jsonb_build_object('error','Fuente incompleta o duplicada.'); end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x where coalesce(x->>'name','')='' or coalesce(x->>'ghl_contact_id','')='' or jsonb_typeof(x->'reservation_slots') is distinct from 'array' or jsonb_typeof(x->'appointment_ids') is distinct from 'array' or jsonb_typeof(x->'fields') is distinct from 'object') then return jsonb_build_object('error','Fuente inválida.'); end if;
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-2026-12-11',0));
 -- The complete live pipeline is validated by the server; historical participants remain retained.
 for r in select value from jsonb_array_elements(p_rows) loop
   cid:=r->>'ghl_contact_id'; linked:=null;
   if not exists(select 1 from openhouse.families where event_key=ev and ghl_contact_id=cid) then
     select count(*) into n from openhouse.families f where f.event_key=ev and f.ghl_contact_id is null and ((openhouse.phone10(r->>'phone')<>'' and openhouse.phone10(f.phone)=openhouse.phone10(r->>'phone')) or (coalesce(r->>'email','')<>'' and lower(f.email)=lower(r->>'email')));
     if n>0 then conflicts:=conflicts+1; continue; end if;
   end if;
   insert into openhouse.families(event_key,ghl_contact_id,ghl_opportunity_id,name,phone,email,fields,reservation_slots,appointment_ids,dnd)
   values(ev,cid,nullif(r->>'ghl_opportunity_id',''),r->>'name',coalesce(r->>'phone',''),coalesce(r->>'email',''),r->'fields',array(select jsonb_array_elements_text(r->'reservation_slots')),array(select jsonb_array_elements_text(r->'appointment_ids')),coalesce((r->>'dnd')::boolean,false))
   on conflict(event_key,ghl_contact_id) do update set
     ghl_opportunity_id=coalesce(excluded.ghl_opportunity_id,openhouse.families.ghl_opportunity_id),
     name=case when openhouse.families.corrected then openhouse.families.name else excluded.name end,
     phone=case when openhouse.families.corrected then openhouse.families.phone else excluded.phone end,
     email=case when openhouse.families.corrected then openhouse.families.email else excluded.email end,
     fields=excluded.fields,reservation_slots=excluded.reservation_slots,appointment_ids=excluded.appointment_ids,dnd=excluded.dnd,updated_at=now();
 end loop;
 -- Records that disappeared are retained for audit; do not erase any recorded attendance.
 -- Retain disappeared rows: a lead may have moved into admissions; never remove historical registration evidence.
 insert into openhouse.sync_state(event_key,last_synced_at,source_count) values(ev,now(),jsonb_array_length(p_rows)) on conflict(event_key) do update set last_synced_at=excluded.last_synced_at,source_count=excluded.source_count;
 return jsonb_build_object('ok',true,'contacts',jsonb_array_length(p_rows),'manual_conflicts',conflicts,'reserved',(select count(*) from openhouse.families where event_key=ev and cardinality(reservation_slots)>0));
end $function$;
revoke all on function public.milhano_oh_dec_merge_v1(jsonb,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_merge_v1(jsonb,text) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_revision_v1(p_actor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
 if not exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and (u.role='admin' or exists(select 1 from openhouse.staff s where s.app_user_id=u.id::text))) then
  return jsonb_build_object('error','Acceso no autorizado.','code','forbidden');
 end if;
 return jsonb_build_object('revision',(select revision::text from openhouse.change_revision where event_key=date '2026-12-11'));
end $function$;
revoke all on function public.milhano_oh_dec_revision_v1(text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_revision_v1(text) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_stage_v1(p_action text, p_id uuid, p_actor text DEFAULT NULL::text, p_result text DEFAULT NULL::text, p_detail text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare f openhouse.families%rowtype; ob openhouse.outbox%rowtype; d date:=(now() at time zone 'America/Merida')::date; admin_ok boolean:=false;
begin
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-2026-12-11',0));
 if p_action='finish' and p_result in ('submitted','review','blocked') then
  update openhouse.outbox set status=p_result,sent_at=case when p_result='submitted' then now() else null end,last_error=left(p_detail,200) where family_id=p_id and status='dispatching' and exists(select 1 from openhouse.families f where f.id=p_id and f.event_key=date '2026-12-11');
  return jsonb_build_object('ok',found);
 end if;
 if p_action not in ('claim','retry') then return jsonb_build_object('claimed',false);end if;
 if p_action='retry' then
  select exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and u.role='admin') into admin_ok;
  if not admin_ok then return jsonb_build_object('claimed',false,'reason','Solo administración puede reintentar.');end if;
 end if;
 select * into f from openhouse.families where id=p_id and event_key='2026-12-11' and attendance='present' for update;
 if not found then return jsonb_build_object('claimed',false,'reason','Sin asistencia registrada.');end if;
 -- Pre-event only the exact test opportunity can dispatch. On later days only an explicit admin retry can reconcile.
 if not (d=date '2026-12-11' or (d>date '2026-12-11' and admin_ok)) then return jsonb_build_object('claimed',false,'reason','Fuera de la fecha operativa.');end if;
 if f.dnd or f.ghl_contact_id is null or f.ghl_opportunity_id is null then
  update openhouse.outbox set status='blocked',last_error=case when f.dnd then 'DND: verificar antes de enviar bienvenida' else 'Sin oportunidad GHL única y vinculada' end where family_id=p_id and status in ('pending','review','blocked');
  return jsonb_build_object('claimed',false,'reason','DND o falta oportunidad única.');
 end if;
 update openhouse.outbox set status='dispatching',last_error=null,attempted_at=now(),attempts=attempts+1
 where family_id=p_id and (status='pending' or (admin_ok and (status='review' or (status='dispatching' and attempted_at<now()-interval '2 minutes'))))
 returning * into ob;
 if not found then return jsonb_build_object('claimed',false,'reason','Ya sincronizado, bloqueado o en proceso.');end if;
 return jsonb_build_object('claimed',true,'contactId',f.ghl_contact_id,'opportunityId',f.ghl_opportunity_id,'attempt',ob.attempts);
end $function$;
revoke all on function public.milhano_oh_dec_stage_v1(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_stage_v1(text,uuid,text,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_trial_book_family_v2(p_payload jsonb, p_family_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare f openhouse.families%rowtype; ph text:=openhouse.phone10(p_payload->>'phone');
begin
 if ph='' then return jsonb_build_object('error','WhatsApp inválido.');end if;
 select * into f from openhouse.families ff where ff.id=p_family_id and ff.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(ff.phone)=ph;
 if not found then return jsonb_build_object('error','La familia seleccionada ya no coincide. Busca nuevamente.','code','family_changed');end if;
 return public.milhano_oh_trial_v1('book',p_payload||jsonb_build_object('guardian',f.name,'email',coalesce(f.email,'')),null);
end $function$;
revoke all on function public.milhano_oh_dec_trial_book_family_v2(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_trial_book_family_v2(jsonb,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_trial_match_v2(p_phone text, p_verified_id uuid, p_bucket text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ph text:=openhouse.phone10(p_phone); localday date:=(now() at time zone 'America/Merida')::date; k text; n int; matches jsonb;
begin
 if ph='' or coalesce(p_bucket,'') !~ '^[a-f0-9]{64}$' or localday not between date '2026-11-26' and date '2027-01-31' then return jsonb_build_object('matches','[]'::jsonb);end if;
 foreach k in array array['trial-profile:global','trial-profile:'||p_bucket] loop
  insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01'))
  on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
  if n>(case when k='trial-profile:global' then 300 else 30 end) then return jsonb_build_object('error','Demasiadas consultas. Puedes completar los datos manualmente.','code','rate');end if;
 end loop;
 select coalesce(jsonb_agg(q.item order by q.priority,q.sort_name,q.id),'[]'::jsonb) into matches
 from (select ff.id,ff.name as sort_name,case when ff.event_key=date '2026-12-11' and ff.attendance='present' then 0 when ff.attendance='present' then 1 when ff.event_key=date '2026-12-11' then 2 else 3 end as priority,
 jsonb_build_object('id',ff.id,'label',ff.name,'email_label',case when coalesce(ff.email,'')<>'' then left(ff.email,1)||'•••@•••' else '' end,'verified',false)
 ||jsonb_build_object('guardian',ff.name) as item
 from openhouse.families ff where ff.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(ff.phone)=ph and not exists(select 1 from openhouse.families newer where newer.event_key=date '2026-12-11' and ff.event_key=date '2026-11-27' and ff.ghl_contact_id is not null and newer.ghl_contact_id=ff.ghl_contact_id and openhouse.phone10(newer.phone)=ph) order by priority,ff.name,ff.id limit 20) q;
 return jsonb_build_object('matches',matches);
end $function$;
revoke all on function public.milhano_oh_dec_trial_match_v2(text,uuid,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_trial_match_v2(text,uuid,text) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_v1(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_actor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
 ev constant date := '2026-12-11';
 slots constant text[] := array['11:00'];
 coords constant text[] := array['José Lugo','Miguel','Aurora'];
 is_public boolean := p_action in ('lookup','confirm');
 phone text := openhouse.phone10(p_payload->>'phone');
 email text := lower(trim(coalesce(p_payload->>'email','')));
 nm text := trim(coalesce(p_payload->>'name',''));
 fid uuid; f openhouse.families%rowtype; oldf jsonb; slot text; coord text; st text; n int; k text;
 localnow timestamp := now() at time zone 'America/Merida';
 begin
 if is_public then
   if localnow::date<>ev-1 and (localnow::date<>ev or localnow::time<time '07:00' or localnow::time>time '15:30') then return jsonb_build_object('error','El registro estará disponible el viernes 11 de diciembre, de 07:00 a 15:30.','code','closed'); end if;
   if coalesce(p_payload->>'bucket','') !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','Solicitud inválida.'); end if;
   delete from openhouse.rate_limits where window_start<now()-interval '1 day';
   foreach k in array array['global','ip:'||(p_payload->>'bucket')] loop
     insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01'))
     on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
     if n>(case when k='global' then 500 else 100 end) then return jsonb_build_object('error','Demasiadas solicitudes. Acércate al equipo.','code','rate'); end if;
   end loop;
   if phone='' and length(openhouse.norm(nm))<3 then return jsonb_build_object('matches','[]'::jsonb); end if;
   if p_action='lookup' then
     return jsonb_build_object('matches',coalesce((select jsonb_agg(v) from (select jsonb_build_object('id',ff.id,'label',ff.name,'email_label',case when ff.email<>'' then left(ff.email,1)||'•••@•••' else '' end,'slots',ff.reservation_slots,'present',ff.attendance='present') v from openhouse.families ff where ff.event_key=ev and ((phone<>'' and openhouse.phone10(ff.phone)=phone) or (phone='' and length(openhouse.norm(nm))>=3 and openhouse.norm(ff.name)=openhouse.norm(nm))) order by ff.name limit 5) q),'[]'::jsonb));
   end if;
 else
   if not exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and (u.role='admin' or exists(select 1 from openhouse.staff s where s.app_user_id=u.id::text))) then return jsonb_build_object('error','Acceso no autorizado.','code','forbidden'); end if;
   if p_action='list' then
     return jsonb_build_object('families',coalesce((select jsonb_agg(to_jsonb(ff)||jsonb_build_object('notification_status',ob.status,'previously_attended',exists(select 1 from openhouse.families prev where prev.event_key=date '2026-11-27' and prev.attendance='present' and ff.ghl_contact_id is not null and prev.ghl_contact_id=ff.ghl_contact_id),'previously_lead',exists(select 1 from openhouse.families prev where prev.event_key=date '2026-11-27' and ff.ghl_contact_id is not null and prev.ghl_contact_id=ff.ghl_contact_id)) order by ff.name) from openhouse.families ff left join openhouse.outbox ob on ob.family_id=ff.id where ff.event_key=ev),'[]'::jsonb));
   end if;
 end if;
 if not is_public and p_payload ? 'coordinator' and (p_payload->>'coordinator' is null or not((p_payload->>'coordinator')=any(coords))) then return jsonb_build_object('error','Coordinación inválida.'); end if;
 if not is_public and p_payload ? 'slot' and (p_payload->>'slot' is null or not((p_payload->>'slot')=any(slots))) then return jsonb_build_object('error','Horario inválido.'); end if;
 if p_payload ? 'actual_total' and p_payload->>'actual_total' is not null then
   if (p_payload->>'actual_total') !~ '^[0-9]{1,3}$' then return jsonb_build_object('error','Indica un número entero de asistentes.');end if;
   if (p_payload->>'actual_total')::int not between 1 and 100 then return jsonb_build_object('error','Indica entre 1 y 100 asistentes.');end if;
 end if;
 -- Serialize all event writes: duplicate clicks and concurrent allocations share one transaction lock.
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-2026-12-11',0));
 if p_action='create' then
   slot:=p_payload->>'slot';
   if length(nm)<3 or length(nm)>150 or phone='' or length(email)>254 or (email<>'' and email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') or slot is null or not(slot=any(slots)) then return jsonb_build_object('error','Nombre, WhatsApp y horario válidos requeridos.'); end if;
   if exists(select 1 from openhouse.families ff where ff.event_key=ev and (openhouse.phone10(ff.phone)=phone or (email<>'' and lower(ff.email)=email))) then return jsonb_build_object('error','Ya existe un registro con ese teléfono o correo. Busca y corrige el existente.'); end if;
   insert into openhouse.families(event_key,name,phone,email,origin,corrected) values(ev,nm,'+52'||phone,email,'walkin',true) returning * into f;
   fid:=f.id; oldf:=null; st:='present';
 elsif p_action in ('confirm','update') then
   if coalesce(p_payload->>'id','') !~ '^[0-9a-fA-F-]{36}$' then return jsonb_build_object('error','Registro inválido.'); end if;
   fid:=(p_payload->>'id')::uuid;
   select * into f from openhouse.families where id=fid and event_key=ev for update;
   if not found then return jsonb_build_object('error','Registro no encontrado.'); end if;
   oldf:=to_jsonb(f);
   if is_public then
     if not ((phone<>'' and openhouse.phone10(f.phone)=phone) or (phone='' and length(openhouse.norm(nm))>=3 and openhouse.norm(f.name)=openhouse.norm(nm))) then return jsonb_build_object('error','Selecciona un registro que coincida con tu WhatsApp o nombre completo.'); end if;
     if localnow::date=ev-1 then return jsonb_build_object('error','Prueba exitosa: tus datos coinciden. La asistencia real se habilita mañana a las 07:00. No se guardó ninguna asistencia ni se envió WhatsApp.','code','preview_verified'); end if;
     if f.attendance='present' then
       if f.actual_total is null and p_payload->>'actual_total' is not null then
         update openhouse.families set actual_total=(p_payload->>'actual_total')::int,updated_at=now() where id=fid;
         select * into f from openhouse.families where id=fid;
         insert into openhouse.audit(family_id,actor,action,before_value,after_value) values(fid,'qr','confirm',oldf,to_jsonb(f));
       end if;
       return jsonb_build_object('ok',true,'already',true);
     end if;
     select z into slot from unnest(slots) z order by abs(extract(epoch from (localnow::time-z::time))) limit 1;
     st:='present';
   else
     st:=coalesce(p_payload->>'attendance',f.attendance);
     slot:=coalesce(p_payload->>'slot',f.actual_slot,f.reservation_slots[1]);
     if st not in ('pending','present','absent') or (st='present' and (slot is null or not(slot=any(slots)))) then return jsonb_build_object('error','Selecciona un horario válido.'); end if;
     if p_payload ? 'name' or p_payload ? 'phone' or p_payload ? 'email' then
       nm:=coalesce(p_payload->>'name',f.name); phone:=openhouse.phone10(coalesce(p_payload->>'phone',f.phone)); email:=lower(trim(coalesce(p_payload->>'email',f.email)));
       if length(trim(nm))<3 or length(nm)>150 or (p_payload ? 'phone' and phone='') or length(email)>254 or (email<>'' and email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then return jsonb_build_object('error','Datos de contacto inválidos.'); end if;
       if exists(select 1 from openhouse.families ff where ff.event_key=ev and ff.id<>fid and ((phone<>'' and openhouse.phone10(ff.phone)=phone) or (email<>'' and lower(ff.email)=email))) then return jsonb_build_object('error','Otro registro ya tiene ese teléfono o correo.'); end if;
       update openhouse.families set name=nm,phone=case when phone<>'' then '+52'||phone else f.phone end,email=email,corrected=true where id=fid;
     end if;
   end if;
 else return jsonb_build_object('error','Operación inválida.');
 end if;
 if st='present' then
   if not is_public and p_payload ? 'coordinator' then
     coord:=p_payload->>'coordinator';
     if coord is null or not(coord=any(coords)) then return jsonb_build_object('error','Coordinación inválida.'); end if;
   elsif f.attendance='present' and f.actual_slot=slot and f.coordinator is not null then coord:=f.coordinator;
   else
     select z into coord from unnest(coords) with ordinality a(z,ord) order by (select count(*) from openhouse.families ff where ff.event_key=ev and ff.attendance='present' and ff.actual_slot=slot and ff.coordinator=z and ff.id<>fid), (select count(*) from openhouse.families ff where ff.event_key=ev and ff.attendance='present' and ff.coordinator=z and ff.id<>fid),ord limit 1;
   end if;
   update openhouse.families ff set attendance='present',actual_slot=slot,coordinator=coord,checked_at=coalesce(ff.checked_at,now()),method=coalesce(ff.method,case when is_public then 'qr' else 'staff' end),updated_at=now() where ff.id=fid;
   insert into openhouse.outbox(family_id,status,last_error) values(fid,case when f.dnd or f.ghl_contact_id is null then 'blocked' else 'pending' end,case when f.dnd then 'DND' when f.ghl_contact_id is null then 'Sin contacto GHL' end) on conflict(family_id) do update set status=case when openhouse.outbox.status='cancelled' then excluded.status else openhouse.outbox.status end;
 else
   update openhouse.families set attendance=st,actual_slot=null,coordinator=null,checked_at=null,method=null,updated_at=now() where id=fid;
   update openhouse.outbox set status='cancelled' where family_id=fid and status in ('pending','failed');
 end if;
 if not is_public and (p_payload ? 'actual_adults' or p_payload ? 'actual_children') then
   update openhouse.families ff set actual_adults=case when p_payload ? 'actual_adults' then (p_payload->>'actual_adults')::int else ff.actual_adults end,actual_children=case when p_payload ? 'actual_children' then (p_payload->>'actual_children')::int else ff.actual_children end where ff.id=fid;
 end if;
 if p_payload ? 'actual_total' then
   update openhouse.families set actual_total=(p_payload->>'actual_total')::int where id=fid;
 end if;
 select * into f from openhouse.families where id=fid;
 insert into openhouse.audit(family_id,actor,action,before_value,after_value) values(fid,case when is_public then 'qr' else p_actor end,p_action,oldf,to_jsonb(f));
 return case when is_public then jsonb_build_object('ok',true) else jsonb_build_object('ok',true,'family_id',fid) end;
 end $function$;
revoke all on function public.milhano_oh_dec_v1(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_v1(text,jsonb,text) to service_role;

insert into openhouse.change_revision(event_key,revision) values(date '2026-12-11',0) on conflict do nothing;
-- Separate revision trigger: only December rows can update the December counter.
create or replace function openhouse.emit_dec_event_change() returns trigger language plpgsql set search_path to '' as $$
declare ev date; localnow timestamp:=clock_timestamp() at time zone 'America/Merida';
begin
 if tg_table_name='families' then ev:=case when tg_op='DELETE' then old.event_key else new.event_key end;
 else select f.event_key into ev from openhouse.families f where f.id=case when tg_op='DELETE' then old.family_id else new.family_id end; end if;
 if ev=date '2026-12-11' and localnow>=timestamp '2026-12-11 06:00:00' and localnow<timestamp '2026-12-11 16:00:00' and coalesce(current_setting('milhano.oh_dec_signal_sent',true),'')<>'1' then
  update openhouse.change_revision set revision=revision+1 where event_key=ev;
  perform set_config('milhano.oh_dec_signal_sent','1',true);
 end if;
 return null;
end $$;
revoke all on function openhouse.emit_dec_event_change() from public,anon,authenticated;
create trigger oh_dec_signal_families after insert or update or delete on openhouse.families for each row execute function openhouse.emit_dec_event_change();
create trigger oh_dec_signal_outbox after insert or update or delete on openhouse.outbox for each row execute function openhouse.emit_dec_event_change();
