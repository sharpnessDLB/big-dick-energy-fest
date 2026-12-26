-- BIG DICK ENERGY FEST: схема базы данных
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'voter' check (role in ('voter','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.nominations (
  id uuid primary key default gen_random_uuid(),
  title text not null unique,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  nomination_id uuid not null references public.nominations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (nomination_id, name)
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  nomination_id uuid not null references public.nominations(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, nomination_id)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, role) values (new.id, 'voter')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.cast_vote(p_nomination_id uuid, p_candidate_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Сначала войдите в аккаунт'; end if;
  if not exists (select 1 from public.nominations where id=p_nomination_id and is_open=true) then
    raise exception 'Голосование закрыто';
  end if;
  if not exists (select 1 from public.candidates where id=p_candidate_id and nomination_id=p_nomination_id) then
    raise exception 'Неверный кандидат для этой номинации';
  end if;
  insert into public.votes(user_id, nomination_id, candidate_id)
  values(auth.uid(), p_nomination_id, p_candidate_id);
exception when unique_violation then
  raise exception 'Вы уже голосовали в этой номинации';
end;
$$;

create or replace view public.vote_results as
select n.title as nomination_title, c.name as candidate_name, count(v.id)::bigint as votes
from public.nominations n
join public.candidates c on c.nomination_id=n.id
left join public.votes v on v.candidate_id=c.id
group by n.title,c.name;

alter table public.profiles enable row level security;
alter table public.nominations enable row level security;
alter table public.candidates enable row level security;
alter table public.votes enable row level security;

drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles for select to authenticated using (id=auth.uid());
drop policy if exists "nominations public read" on public.nominations;
create policy "nominations public read" on public.nominations for select to anon, authenticated using (true);
drop policy if exists "candidates public read" on public.candidates;
create policy "candidates public read" on public.candidates for select to anon, authenticated using (true);
drop policy if exists "votes admin read" on public.votes;
create policy "votes admin read" on public.votes for select to authenticated using (
  exists(select 1 from public.profiles where id=auth.uid() and role='admin')
);
grant select on public.nominations, public.candidates to anon, authenticated;
grant select on public.profiles to authenticated;
grant execute on function public.cast_vote(uuid,uuid) to authenticated;
grant select on public.vote_results to authenticated;

insert into public.nominations(title) values
('Гей года'),('Лесби года'),('Завоз года'),('Трек года'),
('Объебищь года'),('Максвин года (отец Влада)'),('Влад года'),
('Писька года'),('Вонючка года'),('Лучшая пузяндра')
on conflict (title) do nothing;
