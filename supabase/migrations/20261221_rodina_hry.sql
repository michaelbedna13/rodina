-- Hry: Cornhole a šipky. Jedna hra = jeden řádek, kola v JSON.
-- Skóre počítá aplikace z kol. Hra se ukládá po každém kole.
create table public.rodina_hry (
  id uuid primary key default gen_random_uuid(),
  hra text not null check (hra in ('cornhole', 'sipky')),
  nastaveni jsonb not null check (jsonb_typeof(nastaveni) = 'object' and pg_column_size(nastaveni) < 20000),
  kola jsonb not null default '[]' check (jsonb_typeof(kola) = 'array' and pg_column_size(kola) < 200000),
  stav text not null default 'probiha' check (stav in ('probiha', 'hotovo')),
  vitez text check (char_length(vitez) <= 120),
  vitezove uuid[] not null default '{}',
  vytvoril uuid references public.rodina_clenove(user_id) on delete set null default auth.uid(),
  vytvoreno timestamptz not null default now(),
  upraveno timestamptz not null default now(),
  dokonceno timestamptz
);
create index rodina_hry_vytvoreno_idx on public.rodina_hry (vytvoreno desc);
create index rodina_hry_vytvoril_idx on public.rodina_hry (vytvoril);

alter table public.rodina_hry enable row level security;
revoke all on public.rodina_hry from anon, authenticated;
grant select, insert, delete on public.rodina_hry to authenticated;
grant update (kola, stav, vitez, vitezove, dokonceno) on public.rodina_hry to authenticated;

create policy "Členové vidí hry" on public.rodina_hry for select to authenticated
  using (private.rodina_je_clen((select auth.uid())));
create policy "Člen zakládá hru" on public.rodina_hry for insert to authenticated
  with check (private.rodina_je_clen((select auth.uid())) and vytvoril = (select auth.uid()));
-- zapisovat skóre může kdokoli z rodiny, kdyby se vybil telefon
create policy "Člen zapisuje skóre" on public.rodina_hry for update to authenticated
  using (private.rodina_je_clen((select auth.uid())))
  with check (private.rodina_je_clen((select auth.uid())));
create policy "Autor nebo správce maže hru" on public.rodina_hry for delete to authenticated
  using (vytvoril = (select auth.uid()) or private.rodina_je_spravce((select auth.uid())));

create trigger rodina_hry_upraveno before update on public.rodina_hry
  for each row execute function private.rodina_upraveno();

-- živé skóre pro ostatní telefony
alter publication supabase_realtime add table public.rodina_hry;
