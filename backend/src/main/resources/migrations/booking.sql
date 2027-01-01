create table if not exists shows(id text primary key,kind text not null,starts timestamptz not null,layout int not null,version bigint not null default 1,cancelled boolean not null default false);
create table if not exists orders(
 id text primary key,show_id text not null references shows,actor text not null, seats text not null, amount int not null check(amount>0),
 currency text not null default 'INR',layout int not null,expires timestamptz not null,
 status text not null check(status in ('HELD','PENDING','CONFIRMED','RELEASED','EXPIRED','DECLINED','REFUND_PENDING','REFUNDED','CANCELLED')),
 retry_key text,mode text, trace text not null,created timestamptz default now(), unique(actor,retry_key));
create index if not exists buyer_orders on orders(actor,created desc);
create index if not exists expiring on orders(expires) where status in ('HELD','PENDING');
create table if not exists inventory(show_id text references shows,seat text, band text not null,price int not null check(price>0), accessible boolean not null,
 blocked boolean default false not null, owner_id text references orders, primary key(show_id,seat));
create index if not exists by_hold on inventory(owner_id);
create table if not exists tickets(code text primary key, order_id text not null references orders, show_id text not null, seat text not null, used_at timestamptz, revoked boolean default false not null, foreign key(show_id,seat) references inventory);
create unique index if not exists one_sale on tickets(show_id,seat) where revoked=false;
create table if not exists outbox(id text primary key,show_id text not null, version bigint not null, kind text not null,ref text,trace text not null, payload text not null, created timestamptz default now(),sent boolean default false,tries int default 0,due timestamptz default now());
create unique index if not exists once_only on outbox(kind,ref) where kind in ('CHARGE','REFUND','ISSUED');
create index if not exists dispatch on outbox(due) where not sent;
create table if not exists inbox(id text primary key);
create table if not exists audit(at timestamptz default now(),actor text,operation text,show_id text,detail text,trace text);

alter table orders add column if not exists hold_key text;
create unique index if not exists one_hold_request on orders(actor,hold_key) where hold_key is not null;
create index if not exists active_codes on tickets(order_id,seat) where not revoked;
create index if not exists upcoming_shows on shows(starts,id);

alter table orders add column if not exists review text check(review in ('PENDING','APPROVED','DECLINED'));
create index if not exists open_reviews on orders(created) where review='PENDING';
