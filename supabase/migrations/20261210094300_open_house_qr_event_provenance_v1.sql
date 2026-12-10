-- Optional provenance on new QR visits. Existing reservations remain unchanged.
alter table openhouse.trial_bookings add column if not exists family_id uuid references openhouse.families(id);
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
 result:=public.milhano_oh_trial_v1('book',p_payload||jsonb_build_object('guardian',f.name,'email',coalesce(f.email,'')),null);
 if result->>'ok'='true' and coalesce(result->>'already','false')<>'true' then update openhouse.trial_bookings set family_id=f.id where id=(result->>'reference')::uuid and family_id is null;end if;
 return result;
end $function$;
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
 jsonb_build_object('id',ff.id,'label',ff.name||case when ff.event_key=date '2026-12-11' then ' · OH diciembre' else ' · OH noviembre' end,'email_label',case when coalesce(ff.email,'')<>'' then left(ff.email,1)||'•••@•••' else '' end,'verified',false)
 ||jsonb_build_object('guardian',ff.name) as item
 from openhouse.families ff where ff.event_key in (date '2026-11-27',date '2026-12-11') and openhouse.phone10(ff.phone)=ph order by priority,ff.name,ff.id limit 20) q;
 return jsonb_build_object('matches',matches);
end $function$;
