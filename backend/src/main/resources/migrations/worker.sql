create table if not exists deliveries(id text primary key, kind text not null,trace text not null,at timestamptz default now());
create table if not exists notifications(id text primary key,ref text not null,kind text not null,trace text not null,created timestamptz default now(),sent_at timestamptz);
