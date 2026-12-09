-- Pegar en Supabase > SQL Editor > Run (después del supabase.sql original; no toca tus tablas actuales)
create table public.records(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  k text not null, u bigint not null, d boolean not null default false, v jsonb,
  primary key(user_id,k));
alter table public.records enable row level security;
create policy own_records on public.records for all using(user_id=auth.uid()) with check(user_id=auth.uid());
-- Una escritura más vieja nunca pisa a una más nueva
create function public.keep_newer_rec() returns trigger language plpgsql as $$
begin if new.u < old.u then return null; end if; return new; end $$;
create trigger t_keep_newer_rec before update on public.records for each row execute function public.keep_newer_rec();
