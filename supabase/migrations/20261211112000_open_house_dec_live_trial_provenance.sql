-- Track new trial bookings by event without rewriting historic reservations.
CREATE OR REPLACE FUNCTION public.milhano_oh_appointment_sync_v1(p_action text, p_payload jsonb, p_actor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 t openhouse.trial_bookings%rowtype; b openhouse.feedback_bookings%rowtype; g openhouse.trial_grades%rowtype;
 rid uuid; nonce uuid; typ text:=p_payload->>'type'; mode text:=p_payload->>'mode'; state text:=p_payload->>'state';
 aid text:=nullif(p_payload->>'appointment_id',''); ph text; cid text; d date; s timestamptz; e timestamptz;
 child text; oldstate text; known jsonb; siblings jsonb; existing_id text; detail text; n int;
begin
 if typ is null or typ not in ('trial','feedback') or coalesce(p_payload->>'id','') !~ '^[0-9a-fA-F-]{36}$' then return jsonb_build_object('error','Solicitud inválida.');end if;
 rid:=(p_payload->>'id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-trial-2026-2027',0));
 if p_action='finish' then
   if coalesce(p_payload->>'nonce','') !~ '^[0-9a-fA-F-]{36}$' or state is null or state not in ('confirmed','review','failed') or (state='confirmed' and aid is null) then return jsonb_build_object('error','Resultado inválido.');end if;
   nonce:=(p_payload->>'nonce')::uuid;detail:=left(coalesce(p_payload->>'detail',''),300);
   if typ='trial' then
    update openhouse.trial_bookings set sync_state=state,sync_detail=detail,ghl_appointment_id=coalesce(aid,ghl_appointment_id),sync_updated_at=now(),sync_nonce=null where id=rid and status='booked' and sync_state='sending' and sync_nonce=nonce;
   else
    update openhouse.feedback_bookings set sync_state=case when state='failed' then 'legacy' else state end,sync_detail=detail,ghl_appointment_id=coalesce(aid,ghl_appointment_id),sync_updated_at=now(),sync_nonce=null where id=rid and status='booked' and sync_state='sending' and sync_nonce=nonce;
   end if;
   return jsonb_build_object('ok',found);
 end if;
 if p_action<>'claim' or mode is null or mode not in ('auto','sync','verify','link') then return jsonb_build_object('error','Operación inválida.');end if;
 if mode<>'auto' and not exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and u.role='admin') then return jsonb_build_object('error','No autorizado.','code','forbidden');end if;
 if typ='trial' then
  select * into t from openhouse.trial_bookings where id=rid for update;
  if not found or t.status<>'booked' then return jsonb_build_object('error','Reserva no activa.');end if;
  if mode='auto' and (t.request_id::text is distinct from p_payload->>'request_id' or t.sync_state<>'pending' or t.created_at<now()-interval '10 minutes') then return jsonb_build_object('error','Reserva no disponible para envío automático.');end if;
  if t.sync_state='sending' and t.sync_updated_at>now()-interval '2 minutes' then return jsonb_build_object('error','Sincronización en curso.');end if;
  if mode in ('auto','sync') and (t.sync_state not in ('pending','failed') or t.ghl_appointment_id is not null or t.visit_date<=(now() at time zone 'America/Merida')::date) then return jsonb_build_object('error','No se puede reenviar; verifica primero en GHL.');end if;
  select * into g from openhouse.trial_grades where code=t.grade_code;
  if mode in ('auto','sync') and (not openhouse.trial_day_allowed(t.visit_date,g.level) or exists(select 1 from openhouse.trial_days_blocked x where x.visit_date=t.visit_date and x.grade_code=t.grade_code) or (select count(*) from openhouse.trial_bookings x where x.status='booked' and x.visit_date=t.visit_date and x.grade_code=t.grade_code)>g.capacity) then return jsonb_build_object('error','Revisar cupo o fecha antes de sincronizar.');end if;
  if exists(select 1 from openhouse.trial_bookings x where x.id<>rid and x.phone=t.phone and x.status='booked' and x.sync_state='sending' and x.sync_updated_at>now()-interval '2 minutes') then return jsonb_build_object('error','Otra reserva de esta familia se está sincronizando.');end if;
  ph:=t.phone;child:=t.child_name;d:=t.visit_date;s:=(d+time '06:45') at time zone 'America/Merida';e:=s+interval '30 minutes';existing_id:=t.ghl_appointment_id;oldstate:=t.sync_state;
  select coalesce(jsonb_agg(x.ghl_appointment_id),'[]'::jsonb) into known from openhouse.trial_bookings x where x.status='booked' and x.sync_state='confirmed' and x.ghl_appointment_id is not null and x.id<>rid;
  select coalesce(jsonb_agg(jsonb_build_object('child',x.child_name,'grade',gg.label,'date',x.visit_date,'reference',x.id)),'[]'::jsonb) into siblings from openhouse.trial_bookings x join openhouse.trial_grades gg on gg.code=x.grade_code where x.id<>rid and x.phone=t.phone and x.status='booked';
  nonce:=gen_random_uuid();
  update openhouse.trial_bookings set sync_state='sending',sync_nonce=nonce,sync_updated_at=now(),sync_detail='Comprobando GHL' where id=rid;
 else
  if mode='auto' then return jsonb_build_object('error','Retroalimentación usa su propio flujo automático.');end if;
  select * into b from openhouse.feedback_bookings where id=rid for update;
  if not found or b.status<>'booked' then return jsonb_build_object('error','Reserva no activa.');end if;
  if b.sync_state='sending' and greatest(b.created_at,b.sync_updated_at)>now()-interval '2 minutes' then return jsonb_build_object('error','Sincronización en curso.');end if;
  if mode='sync' and (b.sync_state<>'legacy' or b.ghl_appointment_id is not null) then return jsonb_build_object('error','Verifica la cita existente antes de crear otra.');end if;
  s:=b.start_at;
  if s is null and mode in ('sync','link') then
   if coalesce(p_payload->>'start_at','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[-+]\d{2}:\d{2})$' then return jsonb_build_object('error','Selecciona la hora local de la retroalimentación.');end if;
   s:=(p_payload->>'start_at')::timestamptz;
  end if;
  if s is null or (s at time zone 'America/Merida')::date<>b.visit_date or (mode='sync' and s<=now()) then return jsonb_build_object('error','Horario no válido.');end if;
  e:=s+interval '1 hour';
  if exists(select 1 from openhouse.feedback_bookings x where x.id<>rid and x.status='booked' and x.sync_state in ('sending','review','confirmed') and x.start_at<e and x.end_at>s) then return jsonb_build_object('error','Horario ocupado por otra retroalimentación.');end if;
  select * into g from openhouse.trial_grades where code=b.grade_code;
  ph:=b.phone;child:=b.child_name;d:=b.visit_date;existing_id:=b.ghl_appointment_id;oldstate:=b.sync_state;known:='[]';siblings:='[]';nonce:=gen_random_uuid();
  update openhouse.feedback_bookings set sync_state='sending',sync_nonce=nonce,sync_updated_at=now(),start_at=s,end_at=e,sync_detail='Comprobando GHL' where id=rid;
 end if;
 if typ='trial' and t.family_id is not null then
   select f.ghl_contact_id into cid from openhouse.families f where f.id=t.family_id and openhouse.phone10(f.phone)=ph;
 elsif typ='trial' then
   select count(distinct f.ghl_contact_id),min(f.ghl_contact_id) into n,cid from openhouse.families f where f.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(f.phone)=ph and f.ghl_contact_id is not null;
   if n<>1 then cid:=null;end if;
 else
   select count(distinct f.ghl_contact_id),min(f.ghl_contact_id) into n,cid from openhouse.families f where f.event_key=date '2026-11-27' and openhouse.phone10(f.phone)=ph and f.ghl_contact_id is not null;
   if n<>1 then cid:=null;end if;
 end if;
 return jsonb_build_object('claimed',true,'id',rid,'reference',rid,'nonce',nonce,'type',typ,'mode',mode,'date',d,'start_at',s,'end_at',e,'contact_id',cid,'phone',ph,'child',child,'grade',g.label,'known_ids',known,'siblings',siblings,'existing_id',existing_id,'oldstate',oldstate,'event_key',case when typ='trial' then (select f.event_key from openhouse.families f where f.id=t.family_id) else null end);
end $function$;
CREATE OR REPLACE FUNCTION public.milhano_oh_dec_trial_book_family_v2(p_payload jsonb, p_family_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare result jsonb; f openhouse.families%rowtype; ph text:=openhouse.phone10(p_payload->>'phone');
begin
 if ph='' then return jsonb_build_object('error','WhatsApp inválido.');end if;
 select * into f from openhouse.families ff where ff.id=p_family_id and ff.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(ff.phone)=ph;
 if not found then return jsonb_build_object('error','La familia seleccionada ya no coincide. Busca nuevamente.','code','family_changed');end if;
 result:=public.milhano_oh_trial_v1('book',p_payload||jsonb_build_object('guardian',f.name,'email',coalesce(f.email,''),'family_id',f.id),null);
 return result;
end $function$;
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
   insert into openhouse.trial_bookings(grade_code,visit_date,child_name,child_key,guardian_name,phone,email,request_id,family_id) values(g.code,d,child,openhouse.norm(child),guardian,phone10,em,rid,fid) returning * into b;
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
