-- Sudoku dne: zadání se počítá z data v aplikaci, tady jsou jen výsledné časy.
create table public.rodina_sudoku (
  den date not null,
  uroven text not null check (uroven in ('lehke', 'stredni', 'tezke')),
  user_id uuid not null default auth.uid() references public.rodina_clenove(user_id) on delete cascade,
  sekund integer not null check (sekund between 20 and 86400),
  vytvoreno timestamptz not null default now(),
  primary key (den, uroven, user_id)
);
create index rodina_sudoku_user_idx on public.rodina_sudoku (user_id);

alter table public.rodina_sudoku enable row level security;
revoke all on public.rodina_sudoku from anon, authenticated;
grant select, insert on public.rodina_sudoku to authenticated;

create policy "Členové vidí časy" on public.rodina_sudoku for select to authenticated
  using (private.rodina_je_clen((select auth.uid())));
-- čas jde uložit jen jednou, jen za sebe a jen k aktuálnímu sudoku
create policy "Člen uloží svůj čas" on public.rodina_sudoku for insert to authenticated
  with check (
    private.rodina_je_clen((select auth.uid()))
    and user_id = (select auth.uid())
    and den between current_date - 1 and current_date + 1
  );
