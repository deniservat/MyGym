-- Pegar en Supabase > SQL Editor > Run
create table public.sessions(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id bigint not null, u bigint not null, day text, date date,
  deleted boolean not null default false, data jsonb,
  primary key(user_id,id));
create table public.state(
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  draft jsonb, du bigint not null default 0, week int, wu bigint not null default 0);
alter table public.sessions enable row level security;
alter table public.state enable row level security;
create policy own_sessions on public.sessions for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own_state on public.state for all using(user_id=auth.uid()) with check(user_id=auth.uid());
-- Una escritura más vieja nunca pisa a una más nueva (conflictos entre dispositivos)
create function public.keep_newer() returns trigger language plpgsql as $$
begin if new.u < old.u then return null; end if; return new; end $$;
create trigger t_keep_newer before update on public.sessions for each row execute function public.keep_newer();
create function public.keep_newer_state() returns trigger language plpgsql as $$
begin
  if new.du < old.du then new.draft:=old.draft; new.du:=old.du; end if;
  if new.wu < old.wu then new.week:=old.week; new.wu:=old.wu; end if;
  return new; end $$;
create trigger t_keep_newer_state before update on public.state for each row execute function public.keep_newer_state();
