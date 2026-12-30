create table if not exists sessions(sid text primary key, actor text not null, privilege text not null, csrf text not null, expires timestamptz not null, assignment text);
create table if not exists audit(at timestamptz default now(), actor text, operation text, outcome int, trace text);
