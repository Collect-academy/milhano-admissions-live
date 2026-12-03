import {NextRequest} from 'next/server';import {sql} from '@/lib/ticketing/db';
import {event,token,familyFromToken,fail,noStoreJson} from '@/lib/ticketing/server';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){try{const e=await event();if(!e.access_enabled)return fail('ACCESS_CLOSED',423);const family=await familyFromToken(token(req));const valid=await sql`select 1 from ticketing.families where id=${family} and event_id=${e.id} and active=true`;if(!valid.length)return fail('SESSION_INVALID',401);
// The mask is enforced server-side. Real availability is never queried or sent
// to non-admin families before the official event opening, using the DB clock.
const admin=await sql`select is_ticketing_admin from ticketing.families where id=${family}::uuid and event_id=${e.id}::uuid and active=true`;
const isAdmin=admin[0]?.is_ticketing_admin===true;
const masked=e.environment==='live'&&!isAdmin&&(!e.opens_at||new Date(e.db_now).getTime()<new Date(e.opens_at).getTime());
if(masked){const publicSeats=await sql`select s.id,s.seat_code as code,s.row_label as row,s.seat_number as number, 'available'::text as status, 'available'::text as availability from ticketing.seats s where s.event_id=${e.id} and s.status='available' order by s.seat_number`;
 return noStoreJson({seats:publicSeats,masked:true,serverTime:e.db_now,priceCents:e.price_cents,maxPerFamily:e.max_per_family});}
const seats=await sql`select s.id,s.seat_code as code,s.row_label as row,s.seat_number as number,s.status,
 case when s.status='blocked' then 'blocked' when exists(select 1 from ticketing.reservation_seats rs join ticketing.reservations r on r.id=rs.reservation_id where rs.seat_id=s.id and r.status='paid') then 'paid'
 when exists(select 1 from ticketing.reservation_seats rs join ticketing.reservations r on r.id=rs.reservation_id where rs.seat_id=s.id and (r.status='payment_review' or (r.status in ('held','checkout_pending') and r.expires_at>now()))) then 'held' else 'available' end as availability
 from ticketing.seats s where s.event_id=${e.id} and s.status='available' order by s.seat_number`;
 return noStoreJson({seats,masked:false,serverTime:e.db_now,priceCents:e.price_cents,maxPerFamily:e.max_per_family});}catch{return fail('SESSION_INVALID',401)}}
