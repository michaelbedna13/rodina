-- Registrace na kód rodiny. Obecná registrace v projektu zůstává vypnutá, účet
-- zakládá funkce rodina-registrace (supabase/functions) a tady ověří kód.
-- Špatné pokusy se počítají, aby kód nešel hádat. Místo IP adresy jen její otisk.
create table private.rodina_pokusy (
  id bigint generated always as identity primary key,
  odkud text not null,
  kdy timestamptz not null default now()
);
create index rodina_pokusy_kdy on private.rodina_pokusy (kdy);
alter table private.rodina_pokusy enable row level security;
revoke all on private.rodina_pokusy from public, anon, authenticated;

-- 'ok', 'spatne' nebo 'moc'
create function public.rodina_overit_kod(p_kod text, p_odkud text)
returns text
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('rodina_overit_kod'));
  delete from private.rodina_pokusy where kdy < now() - interval '1 hour';
  if (select count(*) from private.rodina_pokusy where odkud = p_odkud) >= 10
     or (select count(*) from private.rodina_pokusy) >= 100 then
    return 'moc';
  end if;
  if exists (
    select 1 from private.rodina_nastaveni n
    where lower(replace(trim(p_kod), ' ', '')) = lower(n.kod)
  ) then
    return 'ok';
  end if;
  insert into private.rodina_pokusy (odkud) values (p_odkud);
  return 'spatne';
end;
$$;

-- Nový člen je vždycky běžný, správce už rodina má.
create function public.rodina_prijmout(p_user uuid, p_jmeno text)
returns void
language sql
security definer
set search_path to ''
as $$
  insert into public.rodina_clenove (user_id, jmeno, je_spravce)
  values (p_user, trim(p_jmeno), false);
$$;

revoke all on function public.rodina_overit_kod(text, text) from public, anon, authenticated;
revoke all on function public.rodina_prijmout(uuid, text) from public, anon, authenticated;
grant execute on function public.rodina_overit_kod(text, text) to service_role;
grant execute on function public.rodina_prijmout(uuid, text) to service_role;
