-- Druhy akcí zjednodušené na tři: sešlost, oslava, akce.
alter table public.rodina_akce drop constraint rodina_akce_druh_check;
update public.rodina_akce set druh = 'akce' where druh not in ('sesleni', 'oslava');
alter table public.rodina_akce add constraint rodina_akce_druh_check check (druh in ('sesleni', 'oslava', 'akce'));
