CREATE OR REPLACE FUNCTION public.milhano_oh_dec_interest_match_v1(p_phone text, p_verified_id uuid, p_bucket text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ph text:=openhouse.phone10(p_phone); localday date:=(now() at time zone 'America/Merida')::date; k text; n int; matches jsonb;
begin
 if ph='' or coalesce(p_bucket,'') !~ '^[a-f0-9]{64}$' or localday not between date '2026-11-26' and date '2027-01-31' then return jsonb_build_object('matches','[]'::jsonb);end if;
 foreach k in array array['interest-profile:global','interest-profile:'||p_bucket] loop
  insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01'))
  on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
  if n>(case when k='interest-profile:global' then 300 else 30 end) then return jsonb_build_object('error','Demasiadas consultas. Puedes completar los datos manualmente.','code','rate');end if;
 end loop;
 select coalesce(jsonb_agg(q.item order by q.priority,q.sort_name,q.id),'[]'::jsonb) into matches
 from (select ff.id,ff.name as sort_name,case when ff.event_key=date '2026-12-11' and ff.attendance='present' then 0 when ff.attendance='present' then 1 when ff.event_key=date '2026-12-11' then 2 else 3 end as priority,
 jsonb_build_object('id',ff.id,'label',ff.name||case when ff.event_key=date '2026-12-11' then ' · OH diciembre' else ' · OH noviembre' end,'email_label',case when coalesce(ff.email,'')<>'' then left(ff.email,1)||'•••@•••' else '' end,'verified',false)
 ||jsonb_build_object('guardian',ff.name) as item
 from openhouse.families ff where ff.event_key=date '2026-12-11' and openhouse.phone10(ff.phone)=ph order by priority,ff.name,ff.id limit 20) q;
 return jsonb_build_object('matches',matches);
end $function$;
revoke all on function public.milhano_oh_dec_interest_match_v1(text,uuid,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_interest_match_v1(text,uuid,text) to service_role;
CREATE OR REPLACE FUNCTION public.milhano_oh_event_interest_v1(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_actor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r openhouse.event_interest_feedback%rowtype; ph text:=openhouse.phone10(p_payload->>'phone'); fb text:=trim(coalesce(p_payload->>'feedback','')); ev constant date:=date '2026-12-11'; k text; n int; fid uuid; cid text; nam text; rid uuid; claim_nonce uuid; mode text:=p_payload->>'mode'; st text:=p_payload->>'state'; admin_ok boolean;
begin
 if p_action='submit' then
  if (now() at time zone 'America/Merida')::date not between ev and date '2027-01-31' or coalesce(p_payload->>'bucket','') !~ '^[a-f0-9]{64}$' or ph='' or length(fb) not between 1 and 1500 then return jsonb_build_object('error','Escribe un WhatsApp válido y tu comentario.');end if;
  foreach k in array array['interest:global','interest:'||(p_payload->>'bucket')] loop
   insert into openhouse.rate_limits(bucket,window_start) values(k,date_bin(interval '5 minutes',now(),timestamptz '2026-01-01')) on conflict(bucket,window_start) do update set hits=openhouse.rate_limits.hits+1 returning hits into n;
   if n>(case when k='interest:global' then 500 else 40 end) then return jsonb_build_object('error','Demasiadas solicitudes. Intenta más tarde.','code','rate');end if;
  end loop;
  if nullif(p_payload->>'family_id','') is not null then
   if (p_payload->>'family_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return jsonb_build_object('error','Familia inválida.','code','family_changed');end if;
   select f.id,f.ghl_contact_id,f.name into fid,cid,nam from openhouse.families f where f.id=(p_payload->>'family_id')::uuid and f.event_key=ev and openhouse.phone10(f.phone)=ph;
   if not found then return jsonb_build_object('error','La familia ya no coincide con este WhatsApp. Busca nuevamente.','code','family_changed');end if;
  else
   select count(*),min(f.id::text)::uuid,min(f.ghl_contact_id),min(f.name) into n,fid,cid,nam from openhouse.families f where f.event_key=ev and openhouse.phone10(f.phone)=ph;
   if n>1 then return jsonb_build_object('error','Selecciona tu familia antes de enviar.','code','choose_family');end if;
   if n<>1 then fid:=null;cid:=null;nam:=null;end if;
  end if;
  insert into openhouse.event_interest_feedback(event_key,phone,guardian,family_id,contact_id,feedback) values(ev,ph,coalesce(nam,nullif(left(trim(coalesce(p_payload->>'guardian','')),150),'')),fid,cid,fb)
  on conflict(event_key,phone,feedback) do nothing returning * into r;
  if not found then select * into r from openhouse.event_interest_feedback where event_key=ev and phone=ph and feedback=fb;end if;
  return jsonb_build_object('ok',true,'reference',r.id,'created_at',r.created_at);
 end if;
 if p_action='list' then
  select exists(select 1 from public.milhano_app_users u where u.id::text=p_actor and u.is_active and (u.role='admin' or exists(select 1 from openhouse.staff s where s.app_user_id=u.id::text))) into admin_ok;
  if not admin_ok then return jsonb_build_object('error','No autorizado.','code','forbidden');end if;
  return jsonb_build_object('responses',coalesce((select jsonb_agg(jsonb_build_object('id',ef.id,'phone',ef.phone,'guardian',ef.guardian,'family_id',ef.family_id,'contact_id',ef.contact_id,'feedback',ef.feedback,'created_at',ef.created_at,'note_state',ef.note_state,'note_id',ef.note_id,'attended',f.attendance='present','booked',exists(select 1 from openhouse.trial_bookings b where b.status='booked' and b.family_id=ef.family_id and b.created_at>=timestamptz '2026-12-11 00:00:00-06' and b.created_at<timestamptz '2026-12-12 00:00:00-06')) order by ef.created_at desc) from openhouse.event_interest_feedback ef left join openhouse.families f on f.id=ef.family_id where ef.event_key=ev),'[]'::jsonb));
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
end $function$;
