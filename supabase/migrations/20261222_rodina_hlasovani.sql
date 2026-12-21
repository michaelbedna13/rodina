-- Hlasování o termínu. Správce navrhne víc termínů, pozvaní zaškrtnou, kdy
-- můžou, správce vybere vítěze a z hlasů se stanou odpovědi Přijdu / Nemůžu.
alter table public.rodina_akce add column hlasuje boolean not null default false;

create table public.rodina_terminy (
  id uuid primary key default gen_random_uuid(),
  akce_id uuid not null references public.rodina_akce(id) on delete cascade,
  zacatek timestamptz not null,
  unique (akce_id, zacatek)
);

-- muze = false znamená výslovné „nemůžu“, chybějící řádek „zatím nehlasoval“
create table public.rodina_hlasy (
  termin_id uuid not null references public.rodina_terminy(id) on delete cascade,
  user_id uuid not null references public.rodina_clenove(user_id) on delete cascade default auth.uid(),
  muze boolean not null,
  primary key (termin_id, user_id)
);
create index rodina_hlasy_user_idx on public.rodina_hlasy (user_id);

alter table public.rodina_terminy enable row level security;
alter table public.rodina_hlasy enable row level security;
revoke all on public.rodina_terminy, public.rodina_hlasy from anon, authenticated;
grant select, insert, delete on public.rodina_terminy to authenticated;
grant select, insert, update, delete on public.rodina_hlasy to authenticated;

create or replace function private.rodina_vidi_termin(tid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rodina_terminy t where t.id = tid and private.rodina_vidi_akci(t.akce_id, uid));
$$;
-- hlasovat jde, jen dokud se o termínu rozhoduje
create or replace function private.rodina_smi_hlasovat(tid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rodina_terminy t join public.rodina_akce a on a.id = t.akce_id
    where t.id = tid and a.hlasuje and private.rodina_vidi_akci(a.id, uid)
  );
$$;
revoke all on function private.rodina_vidi_termin(uuid, uuid), private.rodina_smi_hlasovat(uuid, uuid) from public, anon;
grant execute on function private.rodina_vidi_termin(uuid, uuid), private.rodina_smi_hlasovat(uuid, uuid) to authenticated;

create policy "Člen vidí termíny svých akcí" on public.rodina_terminy for select to authenticated
  using (private.rodina_vidi_akci(akce_id, (select auth.uid())));
create policy "Správce navrhuje termíny" on public.rodina_terminy for insert to authenticated
  with check (private.rodina_je_spravce((select auth.uid())));
create policy "Správce ruší termíny" on public.rodina_terminy for delete to authenticated
  using (private.rodina_je_spravce((select auth.uid())));

create policy "Člen vidí hlasy u svých akcí" on public.rodina_hlasy for select to authenticated
  using (private.rodina_vidi_termin(termin_id, (select auth.uid())));
create policy "Člen hlasuje za sebe" on public.rodina_hlasy for insert to authenticated
  with check ((select auth.uid()) = user_id and private.rodina_smi_hlasovat(termin_id, (select auth.uid())));
create policy "Člen mění svůj hlas" on public.rodina_hlasy for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and private.rodina_smi_hlasovat(termin_id, (select auth.uid())));
create policy "Člen bere hlas zpět" on public.rodina_hlasy for delete to authenticated
  using ((select auth.uid()) = user_id and private.rodina_smi_hlasovat(termin_id, (select auth.uid())));

-- Výběr termínu: datum se zapíše k akci a kdo hlasoval, má rovnou odpověď.
create or replace function public.rodina_vybrat_termin(p_termin uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_akce uuid;
  v_zacatek timestamptz;
begin
  if not private.rodina_je_spravce(auth.uid()) then
    raise exception 'Termín vybírá jen správce.';
  end if;
  select t.akce_id, t.zacatek into v_akce, v_zacatek
  from public.rodina_terminy t join public.rodina_akce a on a.id = t.akce_id
  where t.id = p_termin and a.hlasuje
  for update of a;
  if v_akce is null then
    raise exception 'Hlasování už skončilo.';
  end if;
  insert into public.rodina_odpovedi (akce_id, user_id, odpoved)
  select v_akce, h.user_id, case when bool_or(h.termin_id = p_termin and h.muze) then 'ano' else 'ne' end
  from public.rodina_hlasy h join public.rodina_terminy t on t.id = h.termin_id
  where t.akce_id = v_akce
  group by h.user_id
  on conflict (akce_id, user_id) do update set odpoved = excluded.odpoved;
  update public.rodina_akce set zacatek = v_zacatek, hlasuje = false where id = v_akce;
end;
$$;
revoke all on function public.rodina_vybrat_termin(uuid) from public, anon;
grant execute on function public.rodina_vybrat_termin(uuid) to authenticated;
