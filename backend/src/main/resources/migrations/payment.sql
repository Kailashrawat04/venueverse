create table if not exists attempts(ref text primary key, show_id text not null,actor text not null,amount int not null, currency text not null, mode text not null, trace text not null, version bigint not null,status text default 'PENDING', due timestamptz not null);
create table if not exists receipts(id text primary key,ref text not null references attempts,at timestamptz default now());
create table if not exists refunds(ref text primary key references attempts,created timestamptz default now());
create table if not exists outbox(id text primary key,show_id text not null,version bigint,kind text not null,ref text not null,trace text not null,payload text not null,created timestamptz default now(),sent boolean default false,tries int default 0,due timestamptz default now(),unique(kind,ref));

-- Outbox creation is atomic with settlement. Dispatch retries never add a sale.
create or replace view sales_daily as
select (e.created at time zone 'Asia/Kolkata')::date as sale_day,
       split_part(e.show_id,'~',1) as event_id, split_part(e.show_id,'~',2) as city,
       a.currency, count(*) filter(where e.kind='PAID') as paid_count,
       count(*) filter(where e.kind='REFUNDED') as refund_count,
       sum(case when e.kind='PAID' then a.amount else 0 end) as gross_paise,
       sum(case when e.kind='REFUNDED' then a.amount else 0 end) as refund_paise,
       sum(case when e.kind='PAID' then a.amount else -a.amount end) as net_paise
  from outbox e join attempts a on a.ref=e.ref
 where e.kind in ('PAID','REFUNDED')
 group by 1,2,3,4;

alter table attempts add column if not exists hold_until bigint;
alter table attempts add column if not exists checkout_id text;
alter table attempts add column if not exists checkout_url text;
alter table attempts add column if not exists provider_intent text;
alter table attempts add column if not exists returning_funds boolean not null default false;
alter table attempts add column if not exists refund_id text;
create unique index if not exists stripe_ref on attempts(checkout_id) where checkout_id is not null;
create index if not exists stripe_poll on attempts(due) where mode='stripe' and (status='PENDING' or returning_funds);
