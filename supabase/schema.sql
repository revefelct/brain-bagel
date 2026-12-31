-- Brain Bagel database. Paste the whole file into Supabase > SQL Editor > Run.
-- Every write goes through a function below, so the browser can never set its own points.

create table if not exists public.games (
  id text primary key,
  kind text not null check (kind in ('max','guess','stars','left','plus','par')),
  max numeric not null
);
insert into public.games (id, kind, max) values
  ('krillion','max',700), ('farflung','max',500), ('maptap','max',1000), ('qbdimes','max',158.3), ('perceptle','max',100),
  ('wordle','guess',6), ('satle','guess',6), ('bandle','guess',6),
  ('waffle','stars',5), ('squardle','left',12), ('travle','plus',20), ('minutecryptic','par',30),
  ('connections','left',4), ('strands','plus',20), ('worldle','guess',6), ('tradle','guess',6)
on conflict (id) do update set kind = excluded.kind, max = excluded.max;

-- cap: the highest score a game can really give when bonuses go past its normal maximum. Points still stop at 100.
alter table public.games add column if not exists cap numeric;
update public.games set cap = 675 where id = 'farflung';

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 20),
  created_at timestamptz not null default now()
);
create table if not exists public.scores (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id text not null references public.games(id),
  day date not null,
  raw numeric,
  failed boolean not null default false,
  points int not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, day)
);
create index if not exists scores_day on public.scores(day, game_id);
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 30),
  code text not null unique,
  owner uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
-- games: the 1 to 5 games a group plays, picked by its owner. Null means every game. main: the group a player sees first.
alter table public.groups add column if not exists games text[];
alter table public.group_members add column if not exists main boolean not null default false;
create table if not exists public.group_invites (
  group_id uuid not null references public.groups(id) on delete cascade,
  contact text not null,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  declined boolean not null default false,
  primary key (group_id, contact)
);
alter table public.group_invites add column if not exists declined boolean not null default false;

-- What players want added. Read it in Table Editor, or: select lower(name), count(*) from game_requests group by 1 order by 2 desc;
create table if not exists public.game_requests (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists game_requests_time on public.game_requests(created_at);
alter table public.game_requests enable row level security;

alter table public.games enable row level security;
alter table public.profiles enable row level security;
alter table public.scores enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;

-- Direct reads: only your own rows. Everything shared comes from the functions.
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists own_scores on public.scores;
create policy own_scores on public.scores for select to authenticated using (user_id = auth.uid());

create or replace function public.calc_points(p_kind text, p_max numeric, p_raw numeric, p_failed boolean)
returns int language sql immutable set search_path = '' as $$
  select case when p_failed then 0 else greatest(0, least(100, round(case p_kind
    when 'max'   then 100 * p_raw / p_max
    when 'guess' then 100 * (p_max + 1 - p_raw) / p_max
    when 'stars' then 100 * (p_raw + 1) / (p_max + 1)
    when 'left'  then 100 * (p_raw + 1) / (p_max + 1)
    when 'plus'  then greatest(10, 100 - 12 * p_raw)
    when 'par'   then greatest(10, 70 - 10 * p_raw)
  end)))::int end $$;

create or replace function public.need_user() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  return auth.uid();
end $$;

-- Names people see: no invisible characters, no web addresses, no line breaks.
create or replace function public.clean_name(p text) returns text language plpgsql immutable set search_path = '' as $$
declare v text := btrim(regexp_replace(regexp_replace(coalesce(p, ''), E'[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD\u3164\u115F\u1160]', '', 'g'), '\s+', ' ', 'g'));
begin
  if char_length(v) < 2 then raise exception 'Names need at least 2 characters'; end if;
  if v ~* '(https?:|www\.|\.(com|net|org|io|co|gg|app|xyz|ru|cn|info|biz|link|shop|site|online|me)\M)' then raise exception 'Names can''t include web addresses'; end if;
  return v;
end $$;

create or replace function public.set_name(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, name) values (public.need_user(), public.clean_name(p_name))
  on conflict (id) do update set name = excluded.name;
end $$;

create or replace function public.log_score(p_game text, p_day date, p_raw numeric, p_failed boolean default false)
returns int language plpgsql security definer set search_path = '' as $$
declare g public.games; pts int; lo numeric; hi numeric; today date := (now() at time zone 'utc')::date;
begin
  perform public.need_user();
  select * into g from public.games where id = p_game;
  if not found then raise exception 'Unknown game'; end if;
  -- one day either side of UTC covers every time zone
  if p_day is null or p_day < today - 1 or p_day > today + 1 then raise exception 'Scores can only be logged for today'; end if;
  if not coalesce(p_failed, false) then
    lo := case g.kind when 'guess' then 1 when 'par' then -20 else 0 end;
    hi := coalesce(g.cap, g.max);
    if p_raw is null or p_raw < lo or p_raw > hi then raise exception 'That score is out of range for this game'; end if;
    if g.kind <> 'max' and p_raw <> trunc(p_raw) then raise exception 'That score should be a whole number'; end if;
  end if;
  pts := public.calc_points(g.kind, g.max, p_raw, coalesce(p_failed, false));
  insert into public.scores(user_id, game_id, day, raw, failed, points)
  values (auth.uid(), p_game, p_day, case when p_failed then null else p_raw end, coalesce(p_failed, false), pts)
  on conflict (user_id, game_id, day) do update
    set raw = excluded.raw, failed = excluded.failed, points = excluded.points, updated_at = now();
  return pts;
end $$;

create or replace function public.delete_score(p_game text, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scores where user_id = public.need_user() and game_id = p_game and day = p_day;
end $$;

-- Who the signed-in player may see: themselves and anyone they share a group with. Nobody when signed out.
create or replace function public.circle() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select auth.uid() where auth.uid() is not null
  union select b.user_id from public.group_members a join public.group_members b on b.group_id = a.group_id where a.user_id = auth.uid()
$$;

-- How many scores have been logged for a day, across every player. A count only, no names.
create or replace function public.scores_today(p_day date) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.scores s where s.day = p_day and p_day between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1
$$;

-- p_group null = everyone in your groups. p_days 1 = today, 7 = last seven days.
create or replace function public.leaderboard(p_day date, p_days int default 1, p_game text default null, p_group uuid default null)
returns table(place bigint, name text, points bigint, played bigint, me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_group is not null and not exists (
    select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid())
  then raise exception 'You are not in this group'; end if;
  return query
  with t as (
    select s.user_id, sum(s.points)::bigint pts, count(*)::bigint n from public.scores s
    where s.day > p_day - least(greatest(p_days, 1), 31) and s.day <= p_day
      and (p_game is null or s.game_id = p_game)
      and s.user_id in (select public.circle())
      and (p_group is null or s.user_id in (select m.user_id from public.group_members m where m.group_id = p_group))
    group by s.user_id),
  r as (select rank() over (order by t.pts desc) pl, t.* from t)
  select r.pl, p.name, r.pts, r.n, coalesce(p.id = auth.uid(), false)
  from r join public.profiles p on p.id = r.user_id
  where r.pl <= 100 or p.id = auth.uid()
  order by (r.pl <= 100) desc, r.pl, (p.id = auth.uid()) desc nulls last, p.name limit 201;
end $$;

-- The leaderboard with each player's games behind it: [{game, day, raw, failed, points}]. Same rules on who may see what as leaderboard().
create or replace function public.board(p_day date, p_days int default 1, p_game text default null, p_group uuid default null)
returns table(place bigint, name text, points bigint, played bigint, me boolean, games jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_group is not null and not exists (
    select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid())
  then raise exception 'You are not in this group'; end if;
  return query
  with s as (
    select x.* from public.scores x
    where x.day > p_day - least(greatest(p_days, 1), 7) and x.day <= p_day
      and (p_game is null or x.game_id = p_game)
      and x.user_id in (select public.circle())
      and (p_group is null or x.user_id in (select m.user_id from public.group_members m where m.group_id = p_group))),
  -- One game on its own is ranked by the exact score, so 964 beats 961 even though both are worth 96 points.
  t as (select s.user_id, sum(s.points)::bigint pts, count(*)::bigint n,
      sum(case when p_game is null then 0 when s.failed then -1000 when g.kind = 'max' then s.raw
               when p_days > 1 then 0 when g.kind in ('stars','left') then s.raw else -s.raw end) fine
    from s join public.games g on g.id = s.game_id group by s.user_id),
  r as (select rank() over (order by t.pts desc, t.fine desc) pl, t.* from t),
  top as (
    select r.*, p.id, p.name pname from r join public.profiles p on p.id = r.user_id
    where r.pl <= 100 or p.id = auth.uid()
    order by (r.pl <= 100) desc, r.pl, (p.id = auth.uid()) desc nulls last, p.name limit 201)
  select top.pl, top.pname, top.pts, top.n, coalesce(top.id = auth.uid(), false),
    (select jsonb_agg(jsonb_build_object('game', s.game_id, 'day', s.day, 'raw', s.raw, 'failed', s.failed, 'points', s.points) order by s.day desc, s.points desc, s.game_id)
     from s where s.user_id = top.id)
  from top order by (top.pl <= 100) desc, top.pl, (top.id = auth.uid()) desc nulls last, top.pname;
end $$;

-- Standings between two dates. p_rank: total, avg (needs 3 scores), wins (days in first), streak (most days in a row), best (best single day).
-- A group that picked its games is ranked on those, unless p_all asks for everything. Same rules on who may see what as board().
create or replace function public.standings(p_from date, p_to date, p_rank text default 'total', p_game text default null, p_group uuid default null, p_all boolean default false)
returns table(place bigint, name text, value numeric, points bigint, played bigint, me boolean, games jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare picks text[];
begin
  if p_group is not null and not exists (
    select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid())
  then raise exception 'You are not in this group'; end if;
  if p_game is null and not coalesce(p_all, false) then select g.games into picks from public.groups g where g.id = p_group; end if;
  return query
  with s as (
    select x.* from public.scores x
    where x.day between p_from and p_to
      and (p_game is null or x.game_id = p_game) and (picks is null or x.game_id = any(picks))
      and x.user_id in (select public.circle())
      and (p_group is null or x.user_id in (select m.user_id from public.group_members m where m.group_id = p_group))),
  d as (select s.user_id, s.day, sum(s.points)::bigint pts from s group by s.user_id, s.day),
  top as (select d.day, max(d.pts) m from d group by d.day),
  dd as (select d.user_id, max(d.pts) best, count(*) filter (where d.pts = top.m and d.pts > 0) wins from d join top on top.day = d.day group by d.user_id),
  run as (select q.user_id, max(q.n) n from (
    select o.user_id, count(*) n from (select d.user_id, d.day - (row_number() over (partition by d.user_id order by d.day))::int k from d) o group by o.user_id, o.k) q group by q.user_id),
  t as (select s.user_id, sum(s.points)::bigint pts, count(*)::bigint n,
      -- One game on one day is ranked by the exact score, so 964 beats 961 even though both are worth 96 points.
      sum(case when p_game is null then 0 when s.failed then -1000 when g.kind = 'max' then s.raw
               when p_from < p_to then 0 when g.kind in ('stars','left') then s.raw else -s.raw end) fine
    from s join public.games g on g.id = s.game_id group by s.user_id),
  v as (select t.*, case p_rank when 'avg' then round(t.pts::numeric / t.n, 1) when 'wins' then dd.wins when 'streak' then run.n when 'best' then dd.best else t.pts end::numeric val
    from t join dd on dd.user_id = t.user_id join run on run.user_id = t.user_id where p_rank is distinct from 'avg' or t.n >= 3),
  r as (select rank() over (order by v.val desc, case when coalesce(p_rank, 'total') = 'total' then v.fine end desc) pl, v.* from v),
  lim as (select r.*, p.id, p.name pname from r join public.profiles p on p.id = r.user_id
    where r.pl <= 100 or p.id = auth.uid() order by (r.pl <= 100) desc, r.pl, (p.id = auth.uid()) desc nulls last, p.name limit 201)
  select lim.pl, lim.pname, lim.val, lim.pts, lim.n, coalesce(lim.id = auth.uid(), false),
    (select jsonb_agg(jsonb_build_object('game', s.game_id, 'day', s.day, 'raw', s.raw, 'failed', s.failed, 'points', s.points) order by s.day desc, s.points desc, s.game_id)
     from s where s.user_id = lim.id and s.day > p_to - 31)
  from lim order by (lim.pl <= 100) desc, lim.pl, (lim.id = auth.uid()) desc nulls last, lim.pname;
end $$;

create or replace function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid; c text; abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if (select count(*) from public.groups where owner = public.need_user()) >= 20 then raise exception 'You already run 20 groups'; end if;
  loop
    select string_agg(substr(abc, 1 + get_byte(b.x, i) % 31, 1), '') into c
      from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') x) b, unnest(array[0,1,2,3,4,5,10,11]) i;
    exit when not exists (select 1 from public.groups where code = c);
  end loop;
  insert into public.groups(name, code, owner) values (public.clean_name(p_name), c, auth.uid()) returning id into gid;
  insert into public.group_members(group_id, user_id) values (gid, auth.uid());
  return gid;
end $$;

create or replace function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  perform public.need_user();
  select id into gid from public.groups where code = upper(btrim(p_code));
  if gid is null then raise exception 'No group has that code'; end if;
  insert into public.group_members(group_id, user_id) values (gid, auth.uid()) on conflict do nothing;
  return gid;
end $$;

drop function if exists public.my_groups();
create function public.my_groups()
returns table(id uuid, name text, code text, members bigint, owner boolean, games text[], main boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code, (select count(*) from public.group_members x where x.group_id = g.id), g.owner = auth.uid(), g.games, m.main
  from public.groups g join public.group_members m on m.group_id = g.id and m.user_id = auth.uid() order by m.main desc, g.name $$;

-- Owner only: the 1 to 5 games this group plays. Null or empty goes back to every game.
create or replace function public.set_group_games(p_group uuid, p_games text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  if not exists (select 1 from public.groups g where g.id = p_group and g.owner = public.need_user()) then raise exception 'Only the group owner can do that'; end if;
  select array_agg(distinct x) into v from unnest(p_games) x;
  if coalesce(cardinality(v), 0) > 5 then raise exception 'Pick up to 5 games'; end if;
  if exists (select 1 from unnest(v) x where x is null or not exists (select 1 from public.games g where g.id = x)) then raise exception 'Unknown game'; end if;
  update public.groups set games = v where id = p_group;
end $$;

-- The one group a player wants to see first. Null clears it.
create or replace function public.set_main_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_user();
  if p_group is not null and not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid()) then raise exception 'You are not in this group'; end if;
  update public.group_members set main = coalesce(group_id = p_group, false) where user_id = auth.uid();
end $$;

-- The owner leaving closes the group; anyone else just leaves.
create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.groups where id = p_group and owner = public.need_user();
  delete from public.group_members where group_id = p_group and user_id = auth.uid();
  delete from public.group_invites where group_id = p_group and invited_by = auth.uid();
end $$;

create or replace function public.group_people(p_group uuid) returns table(id uuid, name text, owner boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid()) then raise exception 'You are not in this group'; end if;
  return query select p.id, p.name, g.owner = p.id from public.group_members m join public.profiles p on p.id = m.user_id
    join public.groups g on g.id = m.group_id where m.group_id = p_group order by p.name;
end $$;

-- Owner only. The code changes too, so the person can't walk straight back in.
create or replace function public.remove_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user = public.need_user() or not exists (select 1 from public.groups g where g.id = p_group and g.owner = auth.uid()) then raise exception 'Only the group owner can do that'; end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  delete from public.group_invites where group_id = p_group and invited_by = p_user;
  update public.groups set code = upper(translate(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), '01', 'xy')) where id = p_group;
end $$;

-- contact = digits only with country code (15551234567), or a lower-case email. Same form Supabase keeps in auth.users.
create or replace function public.invite_contact(p_group uuid, p_contact text) returns void
language plpgsql security definer set search_path = '' as $$
declare c text := lower(btrim(p_contact));
begin
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = public.need_user())
    then raise exception 'You are not in this group'; end if;
  if c !~ '^([0-9]{8,15}|[^@\s]+@[^@\s]+\.[^@\s]+)$' then raise exception 'Enter a phone number or email'; end if;
  delete from public.group_invites where created_at < now() - interval '30 days';
  if (select count(*) from public.group_invites where invited_by = auth.uid()) >= 50 then raise exception 'You have 50 open invites already'; end if;
  if (select count(*) from public.group_invites where contact = c and not declined) >= 10 then raise exception 'That person has too many invites waiting'; end if;
  insert into public.group_invites(group_id, contact, invited_by) values (p_group, c, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.my_invites() returns table(group_id uuid, name text, invited_by text)
language sql stable security definer set search_path = '' as $$
  select i.group_id, g.name, p.name from public.group_invites i
  join public.groups g on g.id = i.group_id join public.profiles p on p.id = i.invited_by
  join auth.users u on u.id = auth.uid()
  where i.created_at > now() - interval '30 days' and not i.declined
    and not exists (select 1 from public.group_members m where m.group_id = i.group_id and m.user_id = auth.uid())
    and ((u.phone_confirmed_at is not null and i.contact = u.phone) or (u.email_confirmed_at is not null and i.contact = lower(u.email))) $$;

create or replace function public.answer_invite(p_group uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.my_invites() v where v.group_id = p_group) then raise exception 'That invite has expired'; end if;
  if p_accept then
    insert into public.group_members(group_id, user_id) values (p_group, public.need_user()) on conflict do nothing;
  end if;
  -- A declined invite is kept for its 30 days, so it can't be sent again to pester someone.
  update public.group_invites i set declined = not p_accept from auth.users u where i.group_id = p_group and u.id = auth.uid() and i.contact in (u.phone, lower(u.email));
end $$;

create or replace function public.suggest_game(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- a ceiling so a script can't fill the table
  if (select count(*) from public.game_requests where created_at > now() - interval '1 day') >= 2000 then raise exception 'We have a lot of suggestions today. Try again tomorrow'; end if;
  insert into public.game_requests(name, user_id) values (btrim(p_name), (select id from public.profiles where id = auth.uid()));
end $$;

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin delete from auth.users where id = public.need_user(); end $$;

-- Lock the functions down, then open exactly what the site calls.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.leaderboard(date,int,text,uuid), public.board(date,int,text,uuid), public.standings(date,date,text,text,uuid,boolean), public.scores_today(date), public.suggest_game(text) to anon, authenticated;
grant execute on function public.set_name(text), public.log_score(text,date,numeric,boolean), public.delete_score(text,date),
  public.create_group(text), public.join_group(text), public.my_groups(), public.set_group_games(uuid,text[]), public.set_main_group(uuid), public.leave_group(uuid), public.group_people(uuid), public.remove_member(uuid,uuid),
  public.invite_contact(uuid,text), public.my_invites(), public.answer_invite(uuid,boolean), public.delete_account() to authenticated;
revoke all on public.games, public.profiles, public.scores, public.groups, public.group_members, public.group_invites, public.game_requests from anon, authenticated;
grant select on public.profiles, public.scores to authenticated;
