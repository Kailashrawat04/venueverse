create table if not exists accounts(
  id text primary key,
  email text not null unique check (email = lower(email) and length(email) between 3 and 254),
  password_hash text not null check (password_hash like '$argon2id$%'),
  created_at timestamptz not null default now()
);
create table if not exists sessions(sid text primary key, actor text not null, privilege text not null, csrf text not null, expires timestamptz not null, assignment text);
create index if not exists session_owner on sessions(actor);
create index if not exists session_expiry on sessions(expires);
create table if not exists audit(at timestamptz default now(), actor text, operation text, outcome int, trace text);

alter table accounts add column if not exists address_box text;
alter table accounts add column if not exists verified boolean not null default false;
alter table accounts add column if not exists avatar bytea;
alter table sessions add column if not exists device uuid not null default gen_random_uuid();
alter table sessions add column if not exists issued timestamptz not null default now();
alter table sessions add column if not exists device_label text not null default 'Browser';
create table if not exists passkeys(
 credential text primary key, owner_id text not null references accounts, public_key text not null,
 counter bigint not null, created timestamptz default now(), disabled boolean not null default false,
 device uuid unique not null default gen_random_uuid());
create index if not exists active_keys on passkeys(owner_id) where not disabled;
create table if not exists employees(
 owner_id text primary key references accounts, credential text not null references passkeys,
 privilege text not null check(privilege in ('operator','scanner')), assignment text,
 check((privilege='operator' and assignment is null) or (privilege='scanner' and assignment is not null)));
create table if not exists controls(singleton boolean primary key check(singleton), lockdown boolean not null);
insert into controls values(true,false) on conflict do nothing;
