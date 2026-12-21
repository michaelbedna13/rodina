-- Projekt nedává nové tabulky automaticky rolím API, práva výslovně.
revoke all on public.rodina_clenove, public.rodina_akce, public.rodina_odpovedi, public.rodina_fotky from anon, authenticated;
grant select, delete on public.rodina_clenove to authenticated;
grant update (jmeno, narozeniny) on public.rodina_clenove to authenticated;
grant select, insert, update, delete on public.rodina_akce, public.rodina_odpovedi, public.rodina_fotky to authenticated;
