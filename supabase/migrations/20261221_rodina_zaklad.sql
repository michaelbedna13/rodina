-- Rodinný web: členové, akce, odpovědi, fotky. Vše s předponou rodina_.
-- Běží ve sdíleném projektu Supabase „osobni-aplikace“ vedle dalších aplikací.

create table public.rodina_clenove (
  user_id uuid primary key references auth.users(id) on delete cascade,
  jmeno text not null check (char_length(trim(jmeno)) between 1 and 40),
  narozeniny date,
  je_spravce boolean not null default false,
  vytvoreno timestamptz not null default now()
);

create table public.rodina_akce (
  id uuid primary key default gen_random_uuid(),
  nazev text not null check (char_length(trim(nazev)) between 1 and 60),
  druh text not null default 'sesleni' check (druh in ('sesleni','oslava','bowling','vylet','vecere','jine')),
  zacatek timestamptz not null,
  misto text check (char_length(misto) <= 120),
  popis text check (char_length(popis) <= 1000),
  vytvoril uuid references public.rodina_clenove(user_id) on delete set null default auth.uid(),
  vytvoreno timestamptz not null default now()
);
create index rodina_akce_zacatek_idx on public.rodina_akce (zacatek);
create index rodina_akce_vytvoril_idx on public.rodina_akce (vytvoril);

create table public.rodina_odpovedi (
  akce_id uuid not null references public.rodina_akce(id) on delete cascade,
  user_id uuid not null references public.rodina_clenove(user_id) on delete cascade default auth.uid(),
  odpoved text not null check (odpoved in ('ano','ne')),
  poznamka text check (char_length(poznamka) <= 140),
  upraveno timestamptz not null default now(),
  primary key (akce_id, user_id)
);
create index rodina_odpovedi_user_idx on public.rodina_odpovedi (user_id);

create table public.rodina_fotky (
  id uuid primary key default gen_random_uuid(),
  nazev text not null check (char_length(trim(nazev)) between 1 and 80),
  url text not null check (url ~* '^https://' and char_length(url) <= 2000),
  akce_id uuid references public.rodina_akce(id) on delete set null,
  pridal uuid references public.rodina_clenove(user_id) on delete set null default auth.uid(),
  vytvoreno timestamptz not null default now()
);
create index rodina_fotky_akce_idx on public.rodina_fotky (akce_id);
create index rodina_fotky_pridal_idx on public.rodina_fotky (pridal);

-- Kód rodiny, mimo veřejné API
create table private.rodina_nastaveni (
  id boolean primary key default true check (id),
  kod text not null
);
insert into private.rodina_nastaveni (kod) values (
  (array['knedlik','buchta','kolac','strudl','vanocka','rohlik','koblih','babovka'])[1 + floor(random()*8)::int]
  || '-' || (100 + floor(random()*900)::int)::text || '-' ||
  (array['kuzelka','dort','svicka','balonek','pohar','koule','dudy','girlanda'])[1 + floor(random()*8)::int]
);

-- Pomocné funkce
create or replace function private.rodina_je_clen(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rodina_clenove c where c.user_id = uid);
$$;

create or replace function private.rodina_je_spravce(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rodina_clenove c where c.user_id = uid and c.je_spravce);
$$;

grant usage on schema private to authenticated;
grant execute on function private.rodina_je_clen(uuid) to authenticated;
grant execute on function private.rodina_je_spravce(uuid) to authenticated;

-- Připojení k rodině kódem. První člen je správce.
create or replace function public.rodina_pripojit(p_kod text, p_jmeno text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Nejdřív se přihlas.';
  end if;
  if not exists (
    select 1 from private.rodina_nastaveni n
    where lower(replace(trim(p_kod), ' ', '')) = lower(n.kod)
  ) then
    raise exception 'Kód rodiny nesedí.' using errcode = '28000';
  end if;
  insert into public.rodina_clenove (user_id, jmeno, je_spravce)
  values (v_uid, trim(p_jmeno), not exists (select 1 from public.rodina_clenove))
  on conflict (user_id) do update set jmeno = excluded.jmeno;
end;
$$;
revoke all on function public.rodina_pripojit(text, text) from public, anon;
grant execute on function public.rodina_pripojit(text, text) to authenticated;

-- Správce si může kód přečíst a změnit
create or replace function public.rodina_kod()
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.rodina_je_spravce(auth.uid()) then
    raise exception 'Kód vidí jen správce.';
  end if;
  return (select kod from private.rodina_nastaveni);
end;
$$;
revoke all on function public.rodina_kod() from public, anon;
grant execute on function public.rodina_kod() to authenticated;

create or replace function public.rodina_zmenit_kod(p_kod text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.rodina_je_spravce(auth.uid()) then
    raise exception 'Kód mění jen správce.';
  end if;
  if char_length(trim(p_kod)) < 6 then
    raise exception 'Kód musí mít aspoň 6 znaků.';
  end if;
  update private.rodina_nastaveni set kod = lower(replace(trim(p_kod), ' ', ''));
end;
$$;
revoke all on function public.rodina_zmenit_kod(text) from public, anon;
grant execute on function public.rodina_zmenit_kod(text) to authenticated;

-- RLS
alter table public.rodina_clenove enable row level security;
alter table public.rodina_akce enable row level security;
alter table public.rodina_odpovedi enable row level security;
alter table public.rodina_fotky enable row level security;

revoke all on public.rodina_clenove, public.rodina_akce, public.rodina_odpovedi, public.rodina_fotky from anon;

create policy "Členové vidí rodinu" on public.rodina_clenove for select to authenticated
  using (private.rodina_je_clen((select auth.uid())));
create policy "Člen upravuje svůj profil" on public.rodina_clenove for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Člen může odejít, správce odebrat" on public.rodina_clenove for delete to authenticated
  using ((select auth.uid()) = user_id or private.rodina_je_spravce((select auth.uid())));
revoke update on public.rodina_clenove from authenticated;
grant update (jmeno, narozeniny) on public.rodina_clenove to authenticated;

create policy "Členové vidí akce" on public.rodina_akce for select to authenticated
  using (private.rodina_je_clen((select auth.uid())));
create policy "Člen zakládá akce" on public.rodina_akce for insert to authenticated
  with check (private.rodina_je_clen((select auth.uid())) and vytvoril = (select auth.uid()));
create policy "Autor nebo správce upravuje akci" on public.rodina_akce for update to authenticated
  using (vytvoril = (select auth.uid()) or private.rodina_je_spravce((select auth.uid())))
  with check (private.rodina_je_clen((select auth.uid())));
create policy "Autor nebo správce maže akci" on public.rodina_akce for delete to authenticated
  using (vytvoril = (select auth.uid()) or private.rodina_je_spravce((select auth.uid())));

create policy "Členové vidí odpovědi" on public.rodina_odpovedi for select to authenticated
  using (private.rodina_je_clen((select auth.uid())));
create policy "Člen odpovídá za sebe" on public.rodina_odpovedi for insert to authenticated
  with check ((select auth.uid()) = user_id and private.rodina_je_clen((select auth.uid())));
create policy "Člen mění svou odpověď" on public.rodina_odpovedi for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Člen maže svou odpověď" on public.rodina_odpovedi for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Členové vidí fotky" on public.rodina_fotky for select to authenticated
  using (private.rodina_je_clen((select auth.uid())));
create policy "Člen přidává fotky" on public.rodina_fotky for insert to authenticated
  with check (private.rodina_je_clen((select auth.uid())) and pridal = (select auth.uid()));
create policy "Autor nebo správce upravuje fotky" on public.rodina_fotky for update to authenticated
  using (pridal = (select auth.uid()) or private.rodina_je_spravce((select auth.uid())))
  with check (private.rodina_je_clen((select auth.uid())));
create policy "Autor nebo správce maže fotky" on public.rodina_fotky for delete to authenticated
  using (pridal = (select auth.uid()) or private.rodina_je_spravce((select auth.uid())));

create or replace function private.rodina_upraveno()
returns trigger language plpgsql set search_path = '' as $$
begin new.upraveno := now(); return new; end; $$;
create trigger rodina_odpovedi_upraveno before update on public.rodina_odpovedi
  for each row execute function private.rodina_upraveno();
