\set ON_ERROR_STOP on
select count(*) as duplicate_active_sales from
 (select show_id,seat from booking.tickets where not revoked group by 1,2 having count(*)>1) d;
select count(*) as orphan_active_tickets from booking.tickets t
 join booking.inventory i on (t.show_id,t.seat)=(i.show_id,i.seat)
 join booking.orders o on o.id=t.order_id
 where not t.revoked and (o.status<>'CONFIRMED' or i.owner_id is distinct from t.order_id);
select count(*) as mismatched_sales from booking.orders o where status='CONFIRMED'
 and (select count(*) from booking.tickets t where t.order_id=o.id and not t.revoked)<>cardinality(string_to_array(seats,','));
select count(*) as settlements_without_payment from booking.orders o left join payment.attempts a on a.ref=o.id
 where o.status in ('CONFIRMED','REFUNDED') and (a.status is distinct from 'PAID' or a.amount<>o.amount);
select count(*) as missing_refunds from booking.orders o left join payment.refunds r on r.ref=o.id where o.status='REFUNDED' and r.ref is null;
select count(*) as pending_events from (select id from booking.outbox where not sent union all select id from payment.outbox where not sent) q;
select status,count(*) from booking.orders group by 1 order by 1;
select count(*) as admissions from booking.tickets where used_at is not null;

do $$
begin
 if exists(select 1 from booking.tickets where not revoked group by show_id,seat having count(*)>1)
 or exists(select 1 from booking.tickets t join booking.inventory i on (t.show_id,t.seat)=(i.show_id,i.seat)
           join booking.orders o on o.id=t.order_id where not t.revoked and (o.status<>'CONFIRMED' or i.owner_id is distinct from t.order_id))
 or exists(select 1 from booking.orders o where status='CONFIRMED'
           and (select count(*) from booking.tickets t where t.order_id=o.id and not t.revoked)<>cardinality(string_to_array(seats,',')))
 or exists(select 1 from booking.orders o left join payment.attempts a on a.ref=o.id
           where o.status in ('CONFIRMED','REFUNDED') and (a.status is distinct from 'PAID' or a.amount<>o.amount))
 or exists(select 1 from booking.orders o left join payment.refunds r on r.ref=o.id where o.status='REFUNDED' and r.ref is null)
 then raise exception 'VenueVerse inventory or ledger assertion failed';
 end if;
end $$;
