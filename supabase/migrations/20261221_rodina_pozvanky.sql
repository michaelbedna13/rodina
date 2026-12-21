-- Akce zakládá a upravuje jen správce. U akce volí, jestli je pro celou
-- rodinu, nebo jen pro pozvané. Nepozvaní akci vůbec nevidí.

alter table public.rodina_akce add column pro_vsechny boolean not null default true;

create table public.rodina_pozvanky (
  akce_id uuid not null references public.rodina_akce(id) on delete cascade,
  user_id uuid not null references public.rodina_clenove(user_id) on delete cascade,
  primary key (akce_id, user_id)
);
create index rodina_pozvanky_user_idx on public.rodina_pozvanky (user_id);
alter table public.rodina_pozvanky enable row level security;
revoke all on public.rodina_pozvanky from anon, authenticated;
grant select, insert, delete on public.rodina_pozvanky to authenticated;

-- Vidí akci? Člen + (pro všechny, nebo pozvaný, nebo správce)
create or replace function private.rodina_vidi_akci(aid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.rodina_je_clen(uid) and (
    private.rodina_je_spravce(uid)
    or exists (select 1 from public.rodina_akce a where a.id = aid and a.pro_vsechny)
    or exists (select 1 from public.rodina_pozvanky p where p.akce_id = aid and p.user_id = uid)
  );
$$;
grant execute on function private.rodina_vidi_akci(uuid, uuid) to authenticated;

-- akce
drop policy "Členové vidí akce" on public.rodina_akce;
drop policy "Člen zakládá akce" on public.rodina_akce;
drop policy "Autor nebo správce upravuje akci" on public.rodina_akce;
drop policy "Autor nebo správce maže akci" on public.rodina_akce;
create policy "Člen vidí své akce" on public.rodina_akce for select to authenticated
  using (private.rodina_vidi_akci(id, (select auth.uid())));
create policy "Správce zakládá akce" on public.rodina_akce for insert to authenticated
  with check (private.rodina_je_spravce((select auth.uid())) and vytvoril = (select auth.uid()));
create policy "Správce upravuje akce" on public.rodina_akce for update to authenticated
  using (private.rodina_je_spravce((select auth.uid())))
  with check (private.rodina_je_spravce((select auth.uid())));
create policy "Správce maže akce" on public.rodina_akce for delete to authenticated
  using (private.rodina_je_spravce((select auth.uid())));

-- pozvánky
create policy "Člen vidí pozvánky svých akcí" on public.rodina_pozvanky for select to authenticated
  using (private.rodina_vidi_akci(akce_id, (select auth.uid())));
create policy "Správce zve" on public.rodina_pozvanky for insert to authenticated
  with check (private.rodina_je_spravce((select auth.uid())));
create policy "Správce ruší pozvánky" on public.rodina_pozvanky for delete to authenticated
  using (private.rodina_je_spravce((select auth.uid())));

-- odpovědi jen u akcí, které člen vidí
drop policy "Členové vidí odpovědi" on public.rodina_odpovedi;
drop policy "Člen odpovídá za sebe" on public.rodina_odpovedi;
drop policy "Člen mění svou odpověď" on public.rodina_odpovedi;
create policy "Člen vidí odpovědi svých akcí" on public.rodina_odpovedi for select to authenticated
  using (private.rodina_vidi_akci(akce_id, (select auth.uid())));
create policy "Člen odpovídá za sebe" on public.rodina_odpovedi for insert to authenticated
  with check ((select auth.uid()) = user_id and private.rodina_vidi_akci(akce_id, (select auth.uid())));
create policy "Člen mění svou odpověď" on public.rodina_odpovedi for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and private.rodina_vidi_akci(akce_id, (select auth.uid())));

-- fotky z akce, kterou člen nevidí, se mu neukážou
drop policy "Členové vidí fotky" on public.rodina_fotky;
drop policy "Člen přidává fotky" on public.rodina_fotky;
create policy "Členové vidí fotky" on public.rodina_fotky for select to authenticated
  using (private.rodina_je_clen((select auth.uid()))
    and (akce_id is null or private.rodina_vidi_akci(akce_id, (select auth.uid()))));
create policy "Člen přidává fotky" on public.rodina_fotky for insert to authenticated
  with check (private.rodina_je_clen((select auth.uid())) and pridal = (select auth.uid())
    and (akce_id is null or private.rodina_vidi_akci(akce_id, (select auth.uid()))));

-- Chat u akce, místo vzkazů u odpovědi
create table public.rodina_zpravy (
  id uuid primary key default gen_random_uuid(),
  akce_id uuid not null references public.rodina_akce(id) on delete cascade,
  user_id uuid not null references public.rodina_clenove(user_id) on delete cascade default auth.uid(),
  text text not null check (char_length(trim(text)) between 1 and 1000),
  vytvoreno timestamptz not null default now()
);
create index rodina_zpravy_akce_idx on public.rodina_zpravy (akce_id, vytvoreno);
create index rodina_zpravy_user_idx on public.rodina_zpravy (user_id);
alter table public.rodina_zpravy enable row level security;
revoke all on public.rodina_zpravy from anon, authenticated;
grant select, insert, delete on public.rodina_zpravy to authenticated;
create policy "Člen čte chat svých akcí" on public.rodina_zpravy for select to authenticated
  using (private.rodina_vidi_akci(akce_id, (select auth.uid())));
create policy "Člen píše za sebe" on public.rodina_zpravy for insert to authenticated
  with check ((select auth.uid()) = user_id and private.rodina_vidi_akci(akce_id, (select auth.uid())));
create policy "Autor nebo správce maže zprávu" on public.rodina_zpravy for delete to authenticated
  using ((select auth.uid()) = user_id or private.rodina_je_spravce((select auth.uid())));
