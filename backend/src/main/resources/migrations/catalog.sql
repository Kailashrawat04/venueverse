create table if not exists shows(id text primary key, kind text not null, layout int not null, starts timestamptz not null, prices text not null, ready boolean default false);
create table if not exists audit(at timestamptz default now(), actor text, show_id text, trace text);
