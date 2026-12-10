CREATE OR REPLACE FUNCTION public.milhano_oh_dec_feedback_slot_v1(p_action text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 b openhouse.feedback_bookings%rowtype; f openhouse.families%rowtype;
 result jsonb; rid uuid; s timestamptz; e timestamptz; ph text; state text; aid text;
begin
 if p_action='claim' then
  if coalesce(p_payload->>'request_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' or coalesce(p_payload->>'start_at','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[-+]\d{2}:\d{2})$' then return jsonb_build_object('error','Selecciona un horario válido.');end if;
  rid:=(p_payload->>'request_id')::uuid;s:=(p_payload->>'start_at')::timestamptz;e:=s+interval '1 hour';ph:=openhouse.phone10(p_payload->>'phone');
  if s<=now() or (s at time zone 'America/Merida')::date::text is distinct from p_payload->>'date' then return jsonb_build_object('error','Horario no disponible.','code','date_unavailable');end if;
  perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-trial-2026-2027',0));
  select * into b from openhouse.feedback_bookings where request_id=rid;
  if found then
   if b.phone<>ph or b.child_key is distinct from openhouse.norm(p_payload->>'child') or b.grade_code is distinct from p_payload->>'grade' or b.start_at is distinct from s then return jsonb_build_object('error','Solicitud ya utilizada.');end if;
   if b.sync_state='confirmed' and b.status='booked' then return jsonb_build_object('ok',true,'already',true,'reference',b.id,'date',b.visit_date,'start_at',b.start_at);end if;
   return jsonb_build_object('error','La solicitud anterior requiere revisión o ya fue procesada. Contacta a admisiones.','code','review');
  end if;
  if exists(select 1 from openhouse.feedback_bookings x where x.status='booked' and x.sync_state in ('sending','review','confirmed') and x.start_at<e and x.end_at>s) then return jsonb_build_object('error','Ese horario ya no está disponible. Elige otro.','code','full');end if;
  result:=public.milhano_oh_dec_feedback_v1('book',p_payload,null);
  if result->>'ok' is distinct from 'true' then return result;end if;
  update openhouse.feedback_bookings set start_at=s,end_at=e,sync_state='sending' where id=(result->>'reference')::uuid returning * into b;
  if b.family_id is not null then select * into f from openhouse.families where id=b.family_id;end if;
  return result||jsonb_build_object('claimed',true,'start_at',s,'end_at',e,'contact_id',f.ghl_contact_id,'child',b.child_name,'guardian',b.guardian_name,'phone',b.phone,'email',b.email,'dnd',coalesce(f.dnd,false));
 elsif p_action='finish' then
  rid:=(p_payload->>'reference')::uuid;state:=p_payload->>'state';aid:=nullif(p_payload->>'appointment_id','');
  if state not in ('confirmed','review','rejected') or (state='confirmed' and aid is null) then return jsonb_build_object('error','Resultado inválido.');end if;
  update openhouse.feedback_bookings set sync_state=state,sync_detail=left(coalesce(p_payload->>'detail',''),200),ghl_appointment_id=aid,status=case when state='rejected' then 'cancelled' else status end,cancelled_at=case when state='rejected' then now() else cancelled_at end where id=rid and sync_state='sending' returning * into b;
  return jsonb_build_object('ok',found);
 end if;
 return jsonb_build_object('error','Operación inválida.');
end $function$;
revoke all on function public.milhano_oh_dec_feedback_slot_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_feedback_slot_v1(text,jsonb) to service_role;

-- Walk-ins claim an outbox row once; a retry needs explicit administrator review.
create or replace function public.milhano_oh_dec_walkin_claim_v1(p_id uuid,p_actor text default null)
returns jsonb language plpgsql set search_path to '' as $$
declare f openhouse.families%rowtype; admin_ok boolean; d date:=(now() at time zone 'America/Merida')::date;
begin
 select exists(select 1 from public.milhano_app_users where id::text=p_actor and is_active and role='admin') into admin_ok;
 if d<>date '2026-12-11' and not (d>date '2026-12-11' and admin_ok) then return jsonb_build_object('claimed',false,'reason','Fuera de fecha operativa');end if;
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-2026-12-11',0));
 select * into f from openhouse.families where id=p_id and event_key=date '2026-12-11' and origin='walkin' and attendance='present' and not dnd and (ghl_contact_id is null or ghl_opportunity_id is null) for update;
 if not found then return jsonb_build_object('claimed',false,'reason','No es un alta manual pendiente');end if;
 update openhouse.outbox set status='dispatching',attempted_at=now(),attempts=attempts+1,last_error=null where family_id=p_id and (status in ('blocked','pending') and attempts=0 or admin_ok and status='review');
 if not found then return jsonb_build_object('claimed',false,'reason','Alta ya intentada; requiere revisión');end if;
 return jsonb_build_object('claimed',true,'name',f.name,'phone',openhouse.phone10(f.phone),'email',f.email,'contactId',f.ghl_contact_id);
end $$;
revoke all on function public.milhano_oh_dec_walkin_claim_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_walkin_claim_v1(uuid,text) to service_role;
create or replace function public.milhano_oh_dec_walkin_link_v1(p_id uuid,p_contact text,p_opportunity text,p_dnd boolean)
returns jsonb language plpgsql set search_path to '' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('milhano-openhouse-2026-12-11',0));
 if coalesce(p_contact,'')='' or exists(select 1 from openhouse.families where event_key=date '2026-12-11' and ghl_contact_id=p_contact and id<>p_id) then return jsonb_build_object('ok',false);end if;
 update openhouse.families set ghl_contact_id=p_contact,ghl_opportunity_id=coalesce(p_opportunity,ghl_opportunity_id),dnd=p_dnd,updated_at=now()
 where id=p_id and event_key=date '2026-12-11' and origin='walkin' and attendance='present' and (ghl_contact_id is null or ghl_contact_id=p_contact) and exists(select 1 from openhouse.outbox where family_id=p_id and status='dispatching');
 return jsonb_build_object('ok',found);
end $$;
revoke all on function public.milhano_oh_dec_walkin_link_v1(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.milhano_oh_dec_walkin_link_v1(uuid,text,text,boolean) to service_role;
