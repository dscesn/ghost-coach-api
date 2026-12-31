-- GHOST · Script completo: Modo Familia + Modo Amigos.
-- Pegar TODO en Supabase > SQL Editor > Run. Se puede correr mas de una vez sin problema.

-- GHOST · Modo Familia
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr mas de una vez.
--
-- Nadie puede leer ni escribir estas tablas directamente: solo a traves de las
-- funciones gf_*, que piden la clave secreta que cada celular guarda.

create table if not exists public.gf_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  code_expires timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.gf_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.gf_groups(id) on delete cascade,
  token_hash text not null unique,
  display_name text not null,
  role text not null check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  last_sync timestamptz
);
create index if not exists gf_members_group on public.gf_members(group_id);

create table if not exists public.gf_days (
  member_id uuid not null references public.gf_members(id) on delete cascade,
  day date not null,
  dopa_min int not null default 0,
  screen_min int not null default 0,
  unlocks int not null default 0,
  ghosts int not null default 0,
  limit_min int not null default 120,
  detail jsonb not null default '{}'::jsonb,
  primary key (member_id, day)
);

alter table public.gf_groups  enable row level security;
alter table public.gf_members enable row level security;
alter table public.gf_days    enable row level security;
revoke all on public.gf_groups, public.gf_members, public.gf_days from public, anon, authenticated;

-- ---------- funciones internas ----------
create or replace function public.gf__hash(p_token text) returns text
language sql immutable set search_path = pg_catalog as
$$ select encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') $$;

create or replace function public.gf__token() returns text
language sql volatile set search_path = pg_catalog as
$$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

create or replace function public.gf__code() returns text
language plpgsql volatile set search_path = pg_catalog as $$
declare
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- sin 0/O/1/I/L
  b bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),'hex');
  -- bytes 6 y 8 de un uuid v4 no son totalmente al azar: no se usan
  pos int[] := array[0,1,2,3,4,5,9,10];
  r text := ''; i int;
begin
  foreach i in array pos loop r := r || substr(abc, get_byte(b,i) % 31 + 1, 1); end loop;
  return r;
end $$;

create or replace function public.gf__me(p_token text) returns public.gf_members
language sql stable security definer set search_path = pg_catalog, public as
$$ select * from public.gf_members where token_hash = public.gf__hash(p_token) and length(p_token) >= 32 $$;

create or replace function public.gf__clean(p text, p_def text) returns text
language sql immutable set search_path = pg_catalog as
$$ select coalesce(nullif(left(btrim(regexp_replace(coalesce(p,''),'[<>&"''[:cntrl:]]','','g')),24),''),p_def) $$;

-- ---------- crear ----------
create or replace function public.gf_create(p_name text, p_display text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare g uuid; t text := public.gf__token(); c text := public.gf__code();
begin
  insert into gf_groups(name, code, code_expires)
    values (public.gf__clean(p_name,'Mi familia'), c, now() + interval '48 hours') returning id into g;
  insert into gf_members(group_id, token_hash, display_name, role)
    values (g, public.gf__hash(t), public.gf__clean(p_display,'Admin'), 'admin');
  return jsonb_build_object('ok', true, 'token', t);
end $$;

-- ---------- unirse ----------
create or replace function public.gf_join(p_code text, p_display text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare g gf_groups; t text := public.gf__token(); n int;
begin
  select * into g from gf_groups
    where code = upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) and code_expires > now() for update;
  if g.id is null then return jsonb_build_object('ok', false, 'error', 'code'); end if;
  select count(*) into n from gf_members where group_id = g.id;
  if n >= 6 then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  insert into gf_members(group_id, token_hash, display_name, role)
    values (g.id, public.gf__hash(t), public.gf__clean(p_display,'Familiar'), 'member');
  return jsonb_build_object('ok', true, 'token', t);
end $$;

-- ---------- codigo nuevo (solo admin) ----------
create or replace function public.gf_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me gf_members := public.gf__me(p_token); g gf_groups;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'role'); end if;
  update gf_groups set code = public.gf__code(), code_expires = now() + interval '48 hours'
    where id = me.group_id returning * into g;
  return jsonb_build_object('ok', true, 'code', g.code, 'expires', g.code_expires);
end $$;

-- ---------- subir mis dias ----------
create or replace function public.gf_sync(p_token text, p_days jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me gf_members := public.gf__me(p_token); d jsonb; dd date;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  if jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days) > 14 or length(p_days::text) > 40000 then
    return jsonb_build_object('ok', false, 'error', 'data');
  end if;
  for d in select * from jsonb_array_elements(p_days) loop
    dd := (d->>'date')::date;
    continue when dd > current_date + 1 or dd < current_date - 35;
    insert into gf_days as x (member_id, day, dopa_min, screen_min, unlocks, ghosts, limit_min, detail)
    values (me.id, dd,
      least(greatest(coalesce((d->>'dopaMin')::int,0),0),1440),
      least(greatest(coalesce((d->>'screenMin')::int,0),0),1440),
      least(greatest(coalesce((d->>'unlocks')::int,0),0),5000),
      least(greatest(coalesce((d->>'ghosts')::int,0),0),5000),
      least(greatest(coalesce((d->>'limitMin')::int,120),1),1440),
      jsonb_build_object('apps', coalesce(d->'apps','[]'::jsonb), 'hours', coalesce(d->'hours','null'::jsonb)))
    on conflict (member_id, day) do update set
      dopa_min = excluded.dopa_min, screen_min = excluded.screen_min, unlocks = excluded.unlocks,
      ghosts = excluded.ghosts, limit_min = excluded.limit_min, detail = excluded.detail;
  end loop;
  delete from gf_days where member_id = me.id and day < current_date - 35;
  update gf_members set last_sync = now() where id = me.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- ver la familia ----------
-- El admin ve el detalle (apps y horarios). Los demas ven solo los totales.
create or replace function public.gf_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare me gf_members := public.gf__me(p_token); g gf_groups; ms jsonb;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  select * into g from gf_groups where id = me.group_id;
  select jsonb_agg(jsonb_build_object(
      'id', m.id, 'name', m.display_name, 'role', m.role, 'me', m.id = me.id, 'lastSync', m.last_sync,
      'days', coalesce((select jsonb_agg(jsonb_build_object(
          'date', x.day, 'dopaMin', x.dopa_min, 'screenMin', x.screen_min, 'unlocks', x.unlocks,
          'ghosts', x.ghosts, 'limitMin', x.limit_min,
          'apps',  case when me.role = 'admin' or m.id = me.id then x.detail->'apps' end,
          'hours', case when me.role = 'admin' or m.id = me.id then x.detail->'hours' end) order by x.day)
        from gf_days x where x.member_id = m.id and x.day >= current_date - 8), '[]'::jsonb)
    ) order by m.joined_at) into ms
  from gf_members m where m.group_id = me.group_id;
  return jsonb_build_object('ok', true, 'group', g.name, 'role', me.role,
    'code', case when me.role = 'admin' and g.code_expires > now() then g.code end, 'members', ms);
end $$;

-- ---------- salir (borra todos mis datos) ----------
create or replace function public.gf_leave(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me gf_members := public.gf__me(p_token);
begin
  if me.id is null then return jsonb_build_object('ok', true); end if;
  delete from gf_members where id = me.id;
  -- sin admin, el grupo se cierra: nadie hereda en silencio el detalle de los demas
  if not exists (select 1 from gf_members where group_id = me.group_id and role = 'admin') then
    delete from gf_groups where id = me.group_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- quitar a alguien (solo admin) ----------
create or replace function public.gf_remove(p_token text, p_member uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me gf_members := public.gf__me(p_token);
begin
  if me.id is null or me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'role'); end if;
  delete from gf_members where id = p_member and group_id = me.group_id and id <> me.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- permisos: solo las funciones publicas ----------
revoke all on function public.gf__hash(text), public.gf__token(), public.gf__code(), public.gf__me(text), public.gf__clean(text,text) from public, anon, authenticated;
revoke all on function public.gf_create(text,text), public.gf_join(text,text), public.gf_invite(text), public.gf_sync(text,jsonb), public.gf_view(text), public.gf_leave(text), public.gf_remove(text,uuid) from public;
grant execute on function public.gf_create(text,text), public.gf_join(text,text), public.gf_invite(text), public.gf_sync(text,jsonb), public.gf_view(text), public.gf_leave(text), public.gf_remove(text,uuid) to anon, authenticated;

-- ---------- cerrar las tablas viejas, que hoy se podian leer con la clave publica ----------
-- No borra nada: solo quita el acceso desde afuera. Vos las seguis viendo en el panel de Supabase.
do $$
declare t text;
begin
  foreach t in array array['users','families','family_members','usage_logs','ghost_actions','mood_logs','daily_summaries','badges','app_limits'] loop
    if to_regclass('public.'||t) is not null then
      execute format('revoke all on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';


-- GHOST · Modo Amigos
-- Nadie administra: todos ven lo mismo. No se guarda que apps usa cada uno, cuanto tiempo ni en que horarios.
-- Unica excepcion: la app del desafio Sobreviviente, solo si la persona lo activa. Al apagarlo se borra.
-- Las tablas estan cerradas: solo se llega por las funciones fr_*, con la clave secreta de cada celular.

create table if not exists public.fr_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  code_expires timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.fr_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.fr_groups(id) on delete cascade,
  token_hash text not null unique,
  display_name text not null,
  level int not null default 1,
  streak int not null default 0,
  best int not null default 0,
  week_start date,
  week_ok int not null default 0,
  progress int not null default 0,
  progress_of uuid,
  joined_at timestamptz not null default now(),
  last_sync timestamptz
);
alter table public.fr_members add column if not exists sv_app text, add column if not exists sv_days int;
create index if not exists fr_members_group on public.fr_members(group_id);

create table if not exists public.fr_challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.fr_groups(id) on delete cascade,
  kind text not null check (kind in ('under','night','focus')),
  starts date not null,
  ends date not null,
  by_name text not null,
  by_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists fr_challenges_group on public.fr_challenges(group_id, ends);

alter table public.fr_groups     enable row level security;
alter table public.fr_members    enable row level security;
alter table public.fr_challenges enable row level security;
revoke all on public.fr_groups, public.fr_members, public.fr_challenges from public, anon, authenticated;

create or replace function public.fr__me(p_token text) returns public.fr_members
language sql stable security definer set search_path = pg_catalog, public as
$$ select * from public.fr_members where token_hash = public.gf__hash(p_token) and length(p_token) >= 32 $$;

create or replace function public.fr_create(p_name text, p_display text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare g uuid; t text := public.gf__token();
begin
  insert into fr_groups(name, code, code_expires)
    values (public.gf__clean(p_name,'Amigos'), public.gf__code(), now() + interval '48 hours') returning id into g;
  insert into fr_members(group_id, token_hash, display_name) values (g, public.gf__hash(t), public.gf__clean(p_display,'Ghost'));
  return jsonb_build_object('ok', true, 'token', t);
end $$;

create or replace function public.fr_join(p_code text, p_display text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare g fr_groups; t text := public.gf__token(); n int;
begin
  select * into g from fr_groups
    where code = upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) and code_expires > now() for update;
  if g.id is null then return jsonb_build_object('ok', false, 'error', 'code'); end if;
  select count(*) into n from fr_members where group_id = g.id;
  if n >= 20 then return jsonb_build_object('ok', false, 'error', 'full20'); end if;
  insert into fr_members(group_id, token_hash, display_name) values (g.id, public.gf__hash(t), public.gf__clean(p_display,'Ghost'));
  return jsonb_build_object('ok', true, 'token', t);
end $$;

create or replace function public.fr_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me fr_members := public.fr__me(p_token); g fr_groups;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  update fr_groups set code = public.gf__code(), code_expires = now() + interval '48 hours' where id = me.group_id returning * into g;
  return jsonb_build_object('ok', true, 'code', g.code);
end $$;

-- Solo entran estos numeros: nivel, racha, mejor racha, dias bajo el limite de la semana y avance del desafio
create or replace function public.fr_sync(p_token text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me fr_members := public.fr__me(p_token); w date; c uuid;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text) > 1000 then return jsonb_build_object('ok', false, 'error', 'data'); end if;
  w := (p_data->>'weekStart')::date;
  if w not between current_date - 8 and current_date + 1 then w := null; end if;
  select id into c from fr_challenges where group_id = me.group_id and id::text = p_data->>'challenge';
  update fr_members set
    level    = least(greatest(coalesce((p_data->>'level')::int,1),1),10),
    streak   = least(greatest(coalesce((p_data->>'streak')::int,0),0),3650),
    best     = least(greatest(coalesce((p_data->>'best')::int,0),0),3650),
    week_start = w,
    week_ok  = least(greatest(coalesce((p_data->>'weekOk')::int,0),0),7),
    progress = case when c is null then progress else least(greatest(coalesce((p_data->>'progress')::int,0),0),10000) end,
    progress_of = coalesce(c, progress_of),
    sv_app   = nullif(btrim(left(regexp_replace(coalesce(p_data->>'svApp',''),'[[:cntrl:]]','','g'),40)),''),
    sv_days  = case when coalesce(p_data->>'svApp','') = '' then null else least(greatest(coalesce((p_data->>'svDays')::int,0),0),3650) end,
    last_sync = now()
  where id = me.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.fr_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare me fr_members := public.fr__me(p_token); g fr_groups; c fr_challenges; ms jsonb;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  select * into g from fr_groups where id = me.group_id;
  -- el desafio en curso, o el ultimo si termino hace menos de una semana
  select * into c from fr_challenges where group_id = me.group_id and ends >= current_date - 7 order by ends desc, created_at desc limit 1;
  select jsonb_agg(jsonb_build_object(
      'id', m.id, 'name', m.display_name, 'me', m.id = me.id, 'level', m.level, 'streak', m.streak, 'best', m.best,
      'weekStart', m.week_start, 'weekOk', m.week_ok, 'lastSync', m.last_sync, 'svApp', m.sv_app, 'svDays', m.sv_days,
      'progress', case when c.id is not null and m.progress_of = c.id then m.progress else 0 end) order by m.joined_at) into ms
    from fr_members m where m.group_id = me.group_id;
  return jsonb_build_object('ok', true, 'group', g.name, 'code', case when g.code_expires > now() then g.code end, 'members', ms,
    'challenge', case when c.id is not null then jsonb_build_object('id', c.id, 'kind', c.kind, 'starts', c.starts, 'ends', c.ends, 'by', c.by_name) end);
end $$;

create or replace function public.fr_challenge(p_token text, p_kind text, p_day text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me fr_members := public.fr__me(p_token); d date := p_day::date;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  if p_kind not in ('under','night','focus') or d not between current_date - 1 and current_date + 1 then return jsonb_build_object('ok', false, 'error', 'data'); end if;
  perform 1 from fr_groups where id = me.group_id for update;
  if exists (select 1 from fr_challenges where group_id = me.group_id and ends >= d) then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
  insert into fr_challenges(group_id, kind, starts, ends, by_name, by_id) values (me.group_id, p_kind, d, d + 6, me.display_name, me.id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.fr_leave(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare me fr_members := public.fr__me(p_token);
begin
  if me.id is null then return jsonb_build_object('ok', true); end if;
  update fr_challenges set by_name = '👻', by_id = null where by_id = me.id;
  delete from fr_members where id = me.id;
  if not exists (select 1 from fr_members where group_id = me.group_id) then delete from fr_groups where id = me.group_id; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.fr__me(text) from public, anon, authenticated;
revoke all on function public.fr_create(text,text), public.fr_join(text,text), public.fr_invite(text), public.fr_sync(text,jsonb), public.fr_view(text), public.fr_challenge(text,text,text), public.fr_leave(text) from public;
grant execute on function public.fr_create(text,text), public.fr_join(text,text), public.fr_invite(text), public.fr_sync(text,jsonb), public.fr_view(text), public.fr_challenge(text,text,text), public.fr_leave(text) to anon, authenticated;

notify pgrst, 'reload schema';
