import { createClient } from '@supabase/supabase-js';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './styles.css';
import { SUPABASE_URL, SUPABASE_KEY, DRUHY } from './config.js';
import { zapojHry, obrazovkaHry, obrazovkaNovaHra, obrazovkaHra, klikHry, odeslatHru, hlidejHru, klavesaHry } from './hry.js';
import { obrazovkaSudoku, obrazovkaSudokuHra, zavriSudoku } from './sudoku.js';
import { LOGO } from './logo.js';

// odkaz z e-mailu, který už neplatí, se vrátí s chybou v adrese
const chybaOdkazu = /[#&]error(_code)?=/.test(location.hash);
if (chybaOdkazu) history.replaceState(null, '', location.pathname + location.search);

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');

const NB = '\u00A0';
const NAZEV = 'Z dobrého těsta';
const stav = {
  session: null,
  ja: null, // řádek z rodina_clenove
  clenove: [],
  akce: [],
  odpovedi: [],
  fotky: [],
  pozvanky: [],
  zpravy: [],
  hry: [],
  sudoku: [],
  terminy: [],
  hlasy: [],
  nacteno: false,
  obnovaHesla: false,
  chyba: null,
};

/* ---------- pomocníci ---------- */

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// nedělitelná mezera po jednopísmenných slovech (v, k, s, z, o, u, a, i)
const predlozky = (s) => s.replace(/(^|[\s(„])([vkszouaiVKSZOUAI])[^\S\n]/g, `$1$2${NB}`);
// dvakrát kvůli dvojicím jako „a v lese“
const cz = (s) => predlozky(predlozky(esc(s)));

const druh = (d) => DRUHY[d] ?? DRUHY.akce;
const jmeno = (uid) => stav.clenove.find((c) => c.user_id === uid)?.jmeno ?? 'Bývalý člen';

const DNY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

const den = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const rozdilDni = (a, b) => Math.round((den(a) - den(b)) / 86400000);
const cas = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

function zaKolik(datum) {
  const n = rozdilDni(datum, new Date());
  if (n === 0) return 'dnes';
  if (n === 1) return 'zítra';
  if (n === 2) return 'pozítří';
  if (n < 0) return n === -1 ? 'včera' : `před ${-n}${NB}dny`;
  if (n < 5) return `za ${n}${NB}dny`;
  return `za ${n}${NB}dní`;
}

function datumKratce(d) {
  const letos = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()}.${NB}${d.getMonth() + 1}.${letos ? '' : `${NB}${d.getFullYear()}`}`;
}

function sklon(n, jedna, dve, pet) {
  if (n === 1) return jedna;
  if (n >= 2 && n <= 4) return dve;
  return pet;
}

function sluzba(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '');
    if (h.includes('photos.google') || h === 'photos.app.goo.gl') return 'Google Fotky';
    if (h.includes('drive.google')) return 'Google Disk';
    if (h.includes('icloud.com')) return 'iCloud';
    if (h.includes('onedrive') || h === '1drv.ms') return 'OneDrive';
    if (h.includes('dropbox')) return 'Dropbox';
    if (h.includes('rajce')) return 'Rajče';
    if (h.includes('instagram')) return 'Instagram';
    return h;
  } catch {
    return 'odkaz';
  }
}

function chybaCesky(e) {
  const m = (e?.message ?? String(e)).toLowerCase();
  if (m.includes('invalid login')) return 'E-mail nebo heslo nesedí.';
  if (m.includes('already registered')) return 'Tenhle e-mail už účet má. Přihlas se.';
  if (m.includes('email not confirmed')) return `E-mail ještě není potvrzený. V${NB}doručené poště najdeš odkaz na potvrzení.`;
  if (m.includes('different from the old')) return 'Tohle heslo už máš. Zvol si jiné, nebo se jím rovnou přihlas.';
  if (m.includes('password should be')) return 'Heslo musí mít aspoň 6 znaků.';
  if (m.includes('kód rodiny nesedí')) return 'Kód webu nesedí. Zkontroluj ho u toho, kdo ti poslal odkaz.';
  if (m.includes('only request this after')) return 'Odkaz jsme před chvilkou poslali. Další si můžeš vyžádat za minutu.';
  if (m.includes('not authorized')) return `Na tuhle adresu teď e-mail poslat neumíme. Napiš správci webu.`;
  if (m.includes('email rate limit')) return 'Teď odešlo moc e-mailů najednou. Zkus to znovu za hodinu.';
  if (m.includes('rate limit')) return 'Moc pokusů za sebou. Zkus to znovu za pár minut.';
  if (m.includes('failed to fetch') || m.includes('load failed') || m.includes('network')) return 'Nepodařilo se spojit se serverem. Zkontroluj internet a zkus to znovu.';
  return e?.message ?? 'Něco se nepovedlo. Zkus to znovu.';
}

// účet zakládá funkce v Supabase, a to jen tomu, kdo zná kód webu
const CHYBY_REGISTRACE = {
  kod: 'Kód webu nesedí. Zkontroluj ho u toho, kdo ti poslal odkaz.',
  existuje: 'Tenhle e-mail už účet má. Přihlas se.',
  email: 'E-mail nevypadá správně. Zkontroluj ho.',
  heslo: 'Heslo musí mít aspoň 6 znaků, ale nesmí být moc dlouhé.',
  moc: 'Moc špatných pokusů za sebou. Zkus to znovu za hodinu.',
  server: 'Účet se nepodařilo založit. Zkus to za chvilku znovu.',
};
async function zalozUcet(udaje) {
  const odpoved = await fetch(`${SUPABASE_URL}/functions/v1/rodina-registrace`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(udaje),
  });
  if (odpoved.ok) return;
  const { chyba } = await odpoved.json().catch(() => ({}));
  throw new Error(CHYBY_REGISTRACE[chyba] ?? CHYBY_REGISTRACE.server);
}

let toastTimer;
function toast(text, druhZpravy = 'ok') {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = text;
  el.dataset.druh = druhZpravy;
  el.classList.add('toast--vidi');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('toast--vidi'), 3200);
}

/* ---------- data ---------- */

async function nactiVse() {
  const uid = stav.session?.user?.id;
  if (!uid) return;
  const { data: ja, error: e1 } = await sb.from('rodina_clenove').select('*').eq('user_id', uid).maybeSingle();
  if (e1) throw e1;
  stav.ja = ja;
  if (!ja) {
    stav.nacteno = true;
    return;
  }
  const [cl, ak, od, fo, po, zp, hr, te, hl, su] = await Promise.all([
    sb.from('rodina_clenove').select('*').order('jmeno'),
    sb.from('rodina_akce').select('*').order('zacatek'),
    sb.from('rodina_odpovedi').select('*'),
    sb.from('rodina_fotky').select('*').order('vytvoreno', { ascending: false }),
    sb.from('rodina_pozvanky').select('*'),
    sb.from('rodina_zpravy').select('*').order('vytvoreno'),
    sb.from('rodina_hry').select('*').order('vytvoreno', { ascending: false }).limit(300),
    sb.from('rodina_terminy').select('*').order('zacatek'),
    sb.from('rodina_hlasy').select('*'),
    sb.from('rodina_sudoku').select('*').order('den', { ascending: false }).limit(1000),
  ]);
  for (const r of [cl, ak, od, fo, po, zp, hr, te, hl, su]) if (r.error) throw r.error;
  stav.hry = hr.data;
  stav.sudoku = su.data;
  stav.pozvanky = po.data;
  stav.zpravy = zp.data;
  stav.clenove = cl.data;
  stav.terminy = te.data.map((t) => ({ ...t, datum: new Date(t.zacatek) }));
  stav.hlasy = hl.data;
  // akce, o které se hlasuje, se řadí podle nejbližšího navrženého termínu
  stav.akce = ak.data
    .map((a) => {
      const navrhy = a.hlasuje ? terminyAkce(a.id) : [];
      const nejblizsi = navrhy.find((t) => t.datum >= hranice()) ?? navrhy.at(-1);
      return { ...a, datum: nejblizsi?.datum ?? new Date(a.zacatek) };
    })
    .sort((a, b) => a.datum - b.datum);
  stav.odpovedi = od.data;
  stav.fotky = fo.data;
  stav.nacteno = true;
}

const hranice = () => new Date(Date.now() - 6 * 3600 * 1000); // akce zmizí 6 h po začátku
// nerozhodnuté hlasování správci nezmizí, ani když všechny termíny prošly
const budouci = () => stav.akce.filter((a) => a.datum >= hranice() || (a.hlasuje && jeSpravce()));
const minule = () => stav.akce.filter((a) => a.datum < hranice() && !a.hlasuje).reverse();
const terminyAkce = (id) => stav.terminy.filter((t) => t.akce_id === id);
const mujHlas = (tid) => stav.hlasy.find((h) => h.termin_id === tid && h.user_id === stav.ja?.user_id);
const odpovediAkce = (id) => stav.odpovedi.filter((o) => o.akce_id === id);
const jeSpravce = () => Boolean(stav.ja?.je_spravce);
// kdo je na akci pozvaný: celá rodina, nebo jen vybraní
const pozvani = (a) =>
  a.pro_vsechny !== false
    ? stav.clenove
    : stav.clenove.filter((c) => stav.pozvanky.some((p) => p.akce_id === a.id && p.user_id === c.user_id));
const jsemPozvany = (a) => pozvani(a).some((c) => c.user_id === stav.ja?.user_id);
const mojeOdpoved = (id) => stav.odpovedi.find((o) => o.akce_id === id && o.user_id === stav.ja?.user_id);

/* ---------- šablony ---------- */

function odkazyMenu(aktivni, trida) {
  const polozka = (href, text, klic) =>
    `<a href="${href}" class="${trida}" ${aktivni === klic ? 'aria-current="page"' : ''}>${text}</a>`;
  return `${polozka('#/', 'Akce', 'akce')}${polozka('#/fotky', 'Fotky', 'fotky')}${polozka('#/hry', 'Hry', 'hry')}`;
}

// na počítači je menu nahoře v liště, na mobilu dole
function horniLista(naPlakatu = false, aktivni = '') {
  return `
    <header class="lista ${naPlakatu ? 'lista--plakat' : ''}">
      <nav class="lista__menu" aria-label="Hlavní menu">${odkazyMenu(aktivni, 'lista__polozka')}</nav>
      <a class="lista__ja" href="#/rodina" ${aktivni === 'rodina' ? 'aria-current="page"' : ''} aria-label="Rodina a můj profil">${esc(stav.ja?.jmeno ?? '')}</a>
    </header>`;
}

function navigace(aktivni) {
  return `<nav class="nav" aria-label="Hlavní menu">${odkazyMenu(aktivni, 'nav__polozka')}</nav>`;
}

function seznamJmen(ids) {
  return ids.map((id) => esc(jmeno(id))).join(', ');
}

function prehledLidi(a) {
  const lide = pozvani(a);
  const od = odpovediAkce(a.id);
  const odpoved = (uid) => od.find((o) => o.user_id === uid)?.odpoved ?? 'nic';
  const poradi = { ano: 0, nic: 1, ne: 2 };
  const serazeni = [...lide].sort((x, y) => poradi[odpoved(x.user_id)] - poradi[odpoved(y.user_id)] || x.jmeno.localeCompare(y.jmeno, 'cs'));
  const pocet = { ano: 0, ne: 0, nic: 0 };
  for (const c of lide) pocet[odpoved(c.user_id)]++;
  const STAV = { ano: '✓ Přijde', ne: '✕ Nemůže', nic: 'Zatím nic' };
  const legenda = [
    pocet.ano ? `${pocet.ano} ${sklon(pocet.ano, 'přijde', 'přijdou', 'přijde')}` : '',
    pocet.ne ? `${pocet.ne} ${sklon(pocet.ne, 'nemůže', 'nemůžou', 'nemůže')}` : '',
    pocet.nic ? `${pocet.nic} bez odpovědi` : '',
  ].filter(Boolean);
  return `
    <section class="sekce lide">
      <div class="lide__souhrn">
        <h2 class="nadpis">Kdo přijde</h2>
        <p class="lide__cislo"><b>${pocet.ano}</b> z${NB}${lide.length}</p>
      </div>
      <div class="lide__pruh" role="img" aria-label="${legenda.join(', ')}">
        ${['ano', 'nic', 'ne'].map((k) => (pocet[k] ? `<span class="lide__dil lide__dil--${k}" style="flex:${pocet[k]}"></span>` : '')).join('')}
      </div>
      <p class="lide__legenda">${legenda.join(', ')}${a.pro_vsechny === false ? '. Jen pro pozvané.' : ''}</p>
      <ul class="lide__seznam">
        ${serazeni
          .map((c) => {
            const o = odpoved(c.user_id);
            return `<li class="clovek clovek--${o}">
              <span class="clovek__jmeno">${esc(c.jmeno)}${c.user_id === stav.ja.user_id ? ' <small>ty</small>' : ''}</span>
              <span class="clovek__stav">${STAV[o]}</span>
            </li>`;
          })
          .join('')}
      </ul>
    </section>`;
}

function chat(a) {
  const zpravy = stav.zpravy.filter((z) => z.akce_id === a.id);
  const kdy = (t) => {
    const d = new Date(t);
    const dny = rozdilDni(d, new Date());
    return `${dny === 0 ? '' : dny === -1 ? 'včera ' : `${datumKratce(d)} `}${cas(d)}`;
  };
  return `
    <section class="sekce chat" id="chat">
      <h2 class="nadpis">Chat</h2>
      ${
        zpravy.length
          ? `<ol class="chat__zpravy">${zpravy
              .map((z, i) => {
                const moje = z.user_id === stav.ja.user_id;
                const pred = zpravy[i - 1];
                // navazující zpráva od stejného člověka do 10 minut: bez jména a obrázku
                const skupina = (a, b) => a && b && a.user_id === b.user_id && new Date(b.vytvoreno) - new Date(a.vytvoreno) < 600000;
                const navazuje = skupina(pred, z);
                // čas jen pod poslední zprávou ze skupiny, ať není pod každou bublinou
                const pokracuje = skupina(z, zpravy[i + 1]);
                const kdo = jmeno(z.user_id);
                return `
              <li class="zprava ${moje ? 'zprava--moje' : ''} ${navazuje ? 'zprava--navazuje' : ''}">
                ${moje ? '' : `<span class="zprava__avatar" aria-hidden="true">${navazuje ? '' : esc(kdo.trim().charAt(0).toUpperCase())}</span>`}
                <div class="zprava__obsah">
                  ${moje || navazuje ? '' : `<p class="zprava__kdo">${esc(kdo)}</p>`}
                  <p class="zprava__bublina">${cz(z.text).replace(/\n/g, '<br>')}</p>
                  ${
                    pokracuje && !moje
                      ? ''
                      : `<p class="zprava__cas">${pokracuje ? '' : `<time datetime="${z.vytvoreno}">${kdy(z.vytvoreno)}</time> `}${
                          moje ? `<button type="button" class="zprava__smazat" data-akce="smazat-zpravu" data-id="${z.id}">Smazat</button>` : ''
                        }</p>`
                  }
                </div>
              </li>`;
              })
              .join('')}</ol>`
          : ''
      }
    </section>`;
}

function psaniZpravy(a) {
  return `
    <form class="karta__psani" data-form="zprava" data-id="${a.id}">
      <label class="sr" for="zprava-${a.id}">Zpráva do chatu</label>
      <textarea id="zprava-${a.id}" name="text" rows="1" maxlength="1000" required placeholder="Napiš zprávu…" enterkeyhint="send"></textarea>
      <button class="karta__poslat" type="submit" aria-label="Poslat">↑</button>
    </form>`;
}

function tlacitkaOdpovedi(a, velka = false) {
  if (!jsemPozvany(a)) return velka ? `<p class="plakat__poznamka">Na tuhle akci nejsi na seznamu pozvaných.</p>` : '';
  const moje = mojeOdpoved(a.id);
  const tl = (hodnota, text) => {
    const zvoleno = moje?.odpoved === hodnota;
    return `<button type="button" class="rsvp__tl" data-akce="odpoved" data-id="${a.id}" data-hodnota="${hodnota}" aria-pressed="${zvoleno}">
      ${zvoleno ? `<span class="rsvp__fajfka" aria-hidden="true">${hodnota === 'ano' ? '✓' : '✕'}</span>` : ''}${text}</button>`;
  };
  return `
    <div class="rsvp ${velka ? 'rsvp--velka' : ''}" role="group" aria-label="Moje odpověď na ${esc(a.nazev)}">
      ${tl('ano', 'Přijdu')}
      ${tl('ne', 'Nemůžu')}
    </div>`;
}

const DNY_KRATCE = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
const terminText = (d) => `${DNY_KRATCE[d.getDay()]}${NB}${d.getDate()}.${NB}${MESICE[d.getMonth()]}, ${cas(d)}`;

const nemuzuNikdy = (a) => {
  const t = terminyAkce(a.id);
  return t.length > 0 && t.every((x) => mujHlas(x.id)?.muze === false);
};

function tlacitkoTermin(a, t, text) {
  const ano = mujHlas(t.id)?.muze === true;
  return `<button type="button" class="rsvp__tl" data-akce="hlas" data-id="${a.id}" data-termin="${t.id}" aria-pressed="${ano}" aria-label="Můžu ${terminText(t.datum)}">
      ${ano ? '<span class="rsvp__fajfka" aria-hidden="true">✓</span>' : ''}${text}</button>`;
}
function tlacitkoNikdy(a) {
  const nikdy = nemuzuNikdy(a);
  return `<button type="button" class="rsvp__tl" data-akce="hlas-nikdy" data-id="${a.id}" aria-pressed="${nikdy}">
      ${nikdy ? '<span class="rsvp__fajfka" aria-hidden="true">✕</span>' : ''}Nemůžu ani jeden</button>`;
}

// hlasování na plakátu: každý termín je jedno tlačítko, zaškrtnout jde i víc
function tlacitkaHlasovani(a, velka = false) {
  if (!jsemPozvany(a)) return '';
  return `
    <div class="rsvp rsvp--terminy ${velka ? 'rsvp--velka' : ''}" role="group" aria-label="Kdy můžu na ${esc(a.nazev)}">
      ${terminyAkce(a.id).map((t) => tlacitkoTermin(a, t, terminText(t.datum))).join('')}
      ${tlacitkoNikdy(a)}
    </div>`;
}

const hlasujici = (a) => {
  const ids = new Set(terminyAkce(a.id).map((t) => t.id));
  return new Set(stav.hlasy.filter((h) => ids.has(h.termin_id)).map((h) => h.user_id));
};
function stavHlasovani(a) {
  const n = hlasujici(a).size;
  return n ? `${sklon(n, 'Hlasoval', 'Hlasovali', 'Hlasovalo')} ${n}${NB}${sklon(n, 'člověk', 'lidé', 'lidí')}` : 'Zatím nikdo nehlasoval';
}

// detail akce: kdo kdy může, správce tu vybere termín
function prehledHlasovani(a) {
  const lide = pozvani(a);
  const radky = terminyAkce(a.id).map((t) => ({
    ...t,
    kdo: lide.filter((c) => stav.hlasy.some((h) => h.termin_id === t.id && h.user_id === c.user_id && h.muze)),
  }));
  const nejvic = Math.max(0, ...radky.map((t) => t.kdo.length));
  const uz = hlasujici(a);
  const chybi = lide.filter((c) => !uz.has(c.user_id));
  const nikdy = lide.filter((c) => uz.has(c.user_id) && !radky.some((t) => t.kdo.includes(c)));
  const muzu = jsemPozvany(a);
  return `
    <section class="sekce hlasovani">
      <h2 class="nadpis">Kdy se to hodí</h2>
      <ul class="hlasovani__seznam">
        ${radky
          .map(
            (t) => `
          <li class="termin ${nejvic && t.kdo.length === nejvic ? 'termin--vede' : ''}">
            <p class="termin__kdy">${terminText(t.datum)}</p>
            <p class="termin__pocet"><b>${t.kdo.length}</b> z${NB}${lide.length}</p>
            <div class="lide__pruh termin__pruh" aria-hidden="true"><span class="lide__dil lide__dil--ano" style="width:${lide.length ? (t.kdo.length / lide.length) * 100 : 0}%"></span></div>
            <p class="termin__kdo">${t.kdo.length ? t.kdo.map((c) => esc(c.jmeno)).join(', ') : 'Zatím nikdo'}</p>
            ${
              muzu || jeSpravce()
                ? `<div class="termin__tlacitka">
              ${muzu ? tlacitkoTermin(a, t, 'Můžu') : ''}
              ${jeSpravce() ? `<button type="button" class="tl-text" data-akce="vybrat-termin" data-id="${a.id}" data-termin="${t.id}">Vybrat tento termín</button>` : ''}
            </div>`
                : ''
            }
          </li>`
          )
          .join('')}
      </ul>
      ${muzu ? `<div class="hlasovani__nikdy">${tlacitkoNikdy(a)}</div>` : ''}
      ${nikdy.length ? `<p class="hlasovani__info"><b>Nemůže ani jeden:</b> ${nikdy.map((c) => esc(c.jmeno)).join(', ')}</p>` : ''}
      ${chybi.length ? `<p class="hlasovani__info"><b>Zatím nehlasovali:</b> ${chybi.map((c) => esc(c.jmeno)).join(', ')}</p>` : ''}
    </section>`;
}

function plakat(a, { detail = false } = {}) {
  const d = druh(a.druh);
  const datum = a.datum;
  const nazev = `<h1 class="plakat__nazev ${a.nazev.trim().length <= 9 ? 'plakat__nazev--kratky' : ''}">${cz(a.nazev)}</h1>
        ${
          a.hlasuje
            ? '<p class="plakat__kdy">Kdy se ti to hodí?</p>'
            : `<p class="plakat__kdy"><time datetime="${a.zacatek}"><span>${DNY[datum.getDay()]} ${datum.getDate()}.${NB}${MESICE[datum.getMonth()]}${
                datum.getFullYear() === new Date().getFullYear() ? '' : ` ${datum.getFullYear()}`
              },</span> <span>${cas(datum)}</span></time></p>`
        }`;
  return `
    <section class="plakat ${detail ? 'plakat--detail' : 'plakat--klik'}" style="--pozadi:${d.barva};--inkoust:${d.inkoust}">
      ${horniLista(true, 'akce')}
      <div class="plakat__obsah">
       ${
         detail
           ? `<div class="plakat__hlavni">${nazev}</div>`
           : `<a class="plakat__hlavni plakat__odkaz" href="#/akce/${a.id}" aria-label="${esc(a.nazev)}, otevřít detail akce">${nazev}</a>`
       }
       <div class="plakat__odpoved">${a.hlasuje ? tlacitkaHlasovani(a, true) : tlacitkaOdpovedi(a, true)}</div>
      </div>
    </section>`;
}

function prazdnyPlakat() {
  const d = druh('sesleni');
  return `
    <section class="plakat plakat--prazdny" style="--pozadi:${d.barva};--inkoust:${d.inkoust}">
      ${horniLista(true, 'akce')}
      <div class="plakat__obsah">
        <h1 class="plakat__nazev">Nic v${NB}plánu</h1>
        ${
          jeSpravce()
            ? `<p class="plakat__misto">Kdy se zase uvidíme? Navrhni termín a${NB}ostatní ti dají vědět, jestli můžou.</p>
        <a class="tl tl--plakat" href="#/akce/nova">Naplánovat akci</a>`
            : `<p class="plakat__misto">Až se něco naplánuje, objeví se to tady.</p>`
        }
      </div>
    </section>`;
}

// krátký stav do seznamu akcí: kolik lidí přijde a jestli i já
function stavOdpovedi(ano, moje) {
  const prijde = (n) => `${sklon(n, 'Přijde', 'Přijdou', 'Přijde')} ${n}`;
  if (moje?.odpoved === 'ano') return ano === 1 ? 'Zatím jen ty' : `${prijde(ano)} i${NB}s${NB}tebou`;
  if (moje?.odpoved === 'ne') return ano ? `${prijde(ano)}, ty nemůžeš` : 'Ty nemůžeš';
  return ano ? prijde(ano) : 'Zatím nikdo nepotvrdil';
}

function radekAkce(a) {
  const d = druh(a.druh);
  const moje = mojeOdpoved(a.id);
  const ano = odpovediAkce(a.id).filter((o) => o.odpoved === 'ano').length;
  const jenPozvani = a.pro_vsechny === false ? `. Jen pro${NB}pozvané` : '';
  return `
    <li class="akce" style="--pozadi:${d.barva};--inkoust:${d.inkoust}">
      <a class="akce__nazev" href="#/akce/${a.id}">${cz(a.nazev)}</a>
      ${
        a.hlasuje
          ? `<p class="akce__kdy">Kdy se ti to hodí?</p>
      <p class="akce__meta">${stavHlasovani(a)}${jenPozvani}</p>
      ${tlacitkaHlasovani(a)}`
          : `<p class="akce__kdy"><time datetime="${a.zacatek}">${DNY[a.datum.getDay()]} ${a.datum.getDate()}.${NB}${MESICE[a.datum.getMonth()]}${
              rozdilDni(a.datum, new Date()) > 300 ? ` ${a.datum.getFullYear()}` : ''
            }, ${cas(a.datum)}</time></p>
      <p class="akce__meta">${stavOdpovedi(ano, moje)}${jenPozvani}</p>
      ${moje ? '' : tlacitkaOdpovedi(a)}`
      }
    </li>`;
}

function kartaFotek(f) {
  // název alba má barvu své akce, bez akce zůstane černý
  const a = stav.akce.find((x) => x.id === f.akce_id);
  const d = a && druh(a.druh);
  const muzeMazat = f.pridal === stav.ja.user_id || stav.ja.je_spravce;
  return `
    <li class="album ${d ? 'album--akce' : ''}" ${d ? `style="--pozadi:${d.barva}"` : ''}>
      <a class="album__odkaz" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">
        <span class="album__nazev">${cz(f.nazev)}</span>
        <span class="album__kde">${esc(sluzba(f.url))}, ${esc(jmeno(f.pridal))}</span>
      </a>
      ${
        muzeMazat
          ? `<button type="button" class="album__smazat" data-akce="smazat-fotky" data-id="${f.id}" aria-label="Smazat odkaz na ${esc(f.nazev)}">✕</button>`
          : ''
      }
    </li>`;
}

function dalsiNarozeniny() {
  const dnes = den(new Date());
  return stav.clenove
    .filter((c) => c.narozeniny)
    .map((c) => {
      const [, m, d] = c.narozeniny.split('-').map(Number);
      let dalsi = new Date(dnes.getFullYear(), m - 1, d);
      if (dalsi < dnes) dalsi = new Date(dnes.getFullYear() + 1, m - 1, d);
      return { ...c, dalsi, za: rozdilDni(dalsi, dnes) };
    })
    .sort((a, b) => a.za - b.za);
}

/* ---------- obrazovky ---------- */

function obrazovkaNacitani() {
  return `<div class="nacitani"><span class="nacitani__znak">${LOGO}</span></div>`;
}

function obrazovkaPrihlaseni(rezim = 'prihlasit') {
  const registrace = rezim === 'registrace';
  const zapomenute = rezim === 'zapomenute';
  const kodZOdkazu = new URLSearchParams(location.search).get('kod') ?? '';
  const uvod = !registrace && !zapomenute;
  const nadpis = registrace ? 'Nový účet' : zapomenute ? 'Nové heslo' : LOGO;
  return `
    <main class="vstup">
      <h1 class="vstup__nadpis ${uvod ? 'vstup__nadpis--nazev' : ''}">${nadpis}</h1>
      <p class="vstup__uvod">${
        registrace
          ? `Účet si zakládá každý sám. Kód webu ti pošle někdo z${NB}nás.`
          : zapomenute
            ? `Pošleme ti e-mail s${NB}odkazem, přes který si nastavíš nové heslo.`
            : `Rodinné akce, kdo přijde a${NB}odkazy na fotky.`
      }</p>
      <form class="formular" data-form="${rezim}" novalidate>
        ${
          registrace
            ? `<label class="pole"><span>Přezdívka, pod kterou tě uvidíme</span><input name="jmeno" required maxlength="40" autocomplete="nickname" /></label>`
            : ''
        }
        <label class="pole"><span>E-mail</span><input name="email" type="email" required autocomplete="email" inputmode="email" /></label>
        ${
          zapomenute
            ? ''
            : `<label class="pole"><span>Heslo${registrace ? ', aspoň 6 znaků' : ''}</span><input name="heslo" type="password" required minlength="6" autocomplete="${registrace ? 'new-password' : 'current-password'}" /></label>`
        }
        ${
          registrace
            ? `<label class="pole"><span>Heslo znovu</span><input name="heslo2" type="password" required minlength="6" autocomplete="new-password" /></label>`
            : ''
        }
        ${
          registrace
            ? `<label class="pole"><span>Kód webu</span><input name="kod" required autocomplete="off" autocapitalize="none" value="${esc(kodZOdkazu)}" /></label>`
            : ''
        }
        ${stav.chyba ? `<p class="chyba" role="alert">${esc(stav.chyba)}</p>` : ''}
        <button class="tl tl--plne" type="submit">${registrace ? 'Založit účet' : zapomenute ? 'Poslat odkaz' : 'Přihlásit se'}</button>
      </form>
      <p class="vstup__prepnout">
        ${
          registrace || zapomenute
            ? `<button type="button" class="tl-text" data-akce="rezim" data-rezim="prihlasit">Už mám účet, přihlásit se</button>`
            : `<button type="button" class="tl-text" data-akce="rezim" data-rezim="registrace">Nemám účet, založit nový</button>
               <button type="button" class="tl-text" data-akce="rezim" data-rezim="zapomenute">Zapomněl(a) jsem heslo</button>`
        }
      </p>
    </main>`;
}

function obrazovkaPripojeni() {
  const cekajici = JSON.parse(localStorage.getItem('rodina-cekajici') ?? 'null');
  return `
    <main class="vstup">
      <h1 class="vstup__nadpis">Ještě kód</h1>
      <p class="vstup__uvod">Jsi přihlášený(á), ale ještě nejsi v${NB}rodině. Zadej kód, který ti někdo z${NB}nás poslal.</p>
      <form class="formular" data-form="pripojit">
        <label class="pole"><span>Přezdívka, pod kterou tě uvidíme</span><input name="jmeno" required maxlength="40" value="${esc(cekajici?.jmeno ?? stav.session.user.user_metadata?.jmeno ?? '')}" /></label>
        <label class="pole"><span>Kód webu</span><input name="kod" required autocomplete="off" autocapitalize="none" value="${esc(cekajici?.kod ?? new URLSearchParams(location.search).get('kod') ?? '')}" /></label>
        ${stav.chyba ? `<p class="chyba" role="alert">${esc(stav.chyba)}</p>` : ''}
        <button class="tl tl--plne" type="submit">Vstoupit</button>
      </form>
      <p class="vstup__prepnout"><button type="button" class="tl-text" data-akce="odhlasit">Odhlásit se</button></p>
    </main>`;
}

function obrazovkaNoveHeslo() {
  return `
    <main class="vstup">
      <h1 class="vstup__nadpis">Nové heslo</h1>
      <form class="formular" data-form="nove-heslo">
        <label class="pole"><span>Nové heslo, aspoň 6 znaků</span><input name="heslo" type="password" required minlength="6" autocomplete="new-password" /></label>
        <label class="pole"><span>Nové heslo znovu</span><input name="heslo2" type="password" required minlength="6" autocomplete="new-password" /></label>
        ${stav.chyba ? `<p class="chyba" role="alert">${esc(stav.chyba)}</p>` : ''}
        <button class="tl tl--plne" type="submit">Uložit heslo</button>
      </form>
    </main>`;
}

function obrazovkaDomu() {
  const b = budouci();
  const [prvni, ...dalsi] = b;
  const narozky = dalsiNarozeniny().filter((c) => c.za <= 31);
  const fotky = stav.fotky.slice(0, 3);
  return `
    ${prvni ? plakat(prvni) : prazdnyPlakat()}
    <main class="stranka stranka--dvesloupce stranka--domu">
      <section class="sekce sekce--hlavni">
        <div class="sekce__hlava">
          <h2 class="nadpis">Další akce</h2>
          ${jeSpravce() ? '<a class="tl tl--obrys" href="#/akce/nova">Nová akce</a>' : ''}
        </div>
        ${
          dalsi.length
            ? `<ul class="seznam-akci">${dalsi.map(radekAkce).join('')}</ul>`
            : `<p class="prazdno">${prvni ? 'Po téhle akci zatím nic dalšího.' : 'Zatím nic.'}${jeSpravce() ? ' Napadá tě něco? Bowling, grilovačka, výlet na hrad?' : ''}</p>`
        }
      </section>
      <div class="bok">
      ${
        narozky.length
          ? `<section class="sekce">
              <h2 class="nadpis">Narozeniny</h2>
              <ul class="narozky">${narozky
                .map((c) => `<li><b>${esc(c.jmeno)}</b> ${c.za === 0 ? 'slaví dnes' : `slaví ${zaKolik(c.dalsi)}`}, ${datumKratce(c.dalsi)}</li>`)
                .join('')}</ul>
            </section>`
          : ''
      }
      <section class="sekce">
        <div class="sekce__hlava">
          <h2 class="nadpis">Fotky</h2>
          <a class="tl tl--obrys" href="#/fotky/nove">Přidat odkaz</a>
        </div>
        ${
          fotky.length
            ? `<ul class="alba">${fotky.map(kartaFotek).join('')}</ul>
               ${stav.fotky.length > 3 ? `<p><a class="odkaz" href="#/fotky">Všechna alba (${stav.fotky.length})</a></p>` : ''}`
            : `<p class="prazdno">Zatím tu nejsou žádné fotky. Máš album z${NB}poslední sešlosti? Vlož sem odkaz na Google Fotky nebo iCloud.</p>`
        }
      </section>
      </div>
    </main>
    ${navigace('akce')}`;
}

// detail akce: karta přes rozostřenou úvodní stránku
function kartaAkce(id) {
  const a = stav.akce.find((x) => x.id === id);
  if (!a) return obrazovkaNenalezeno();
  const d = druh(a.druh);
  const datum = a.datum;
  const fotky = stav.fotky.filter((f) => f.akce_id === a.id);
  return `
    <div class="pod-kartou" inert>${obrazovkaDomu()}</div>
    <div class="karta-zavoj" data-akce="zavrit-kartu" aria-hidden="true"></div>
    <section class="karta" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="karta-nazev" data-karta="${a.id}" style="--pozadi:${d.barva};--inkoust:${d.inkoust}">
      <header class="karta__hlava">
        <div class="karta__uchyt" aria-hidden="true"></div>
        <button type="button" class="karta__zavrit" data-akce="zavrit-kartu" aria-label="Zavřít detail">✕</button>
        <h1 class="karta__nazev" id="karta-nazev">${cz(a.nazev)}</h1>
        ${
          a.hlasuje
            ? '<p class="karta__kdy">Vybíráme termín</p>'
            : `<p class="karta__kdy"><time datetime="${a.zacatek}"><span>${DNY[datum.getDay()]} ${datum.getDate()}.${NB}${MESICE[datum.getMonth()]}${
          datum.getFullYear() === new Date().getFullYear() ? '' : ` ${datum.getFullYear()}`
        },</span> <span>${cas(datum)}</span></time></p>`
        }
        ${a.misto ? `<p class="karta__misto">${cz(a.misto)}</p>` : ''}
        ${a.hlasuje ? '' : tlacitkaOdpovedi(a, true)}
      </header>
      <div class="karta__telo">
        ${
          !a.hlasuje || jeSpravce()
            ? `<div class="karta__volby">
          ${a.hlasuje ? '' : `<button type="button" class="tl-text" data-akce="kalendar" data-id="${a.id}">Přidat do${NB}kalendáře</button>`}
          ${jeSpravce() ? `<a class="tl-text" href="#/akce/${a.id}/upravit">Upravit akci</a>` : ''}
        </div>`
            : ''
        }
        ${a.popis ? `<section class="sekce"><h2 class="nadpis">Podrobnosti</h2><p class="popis">${cz(a.popis).replace(/\n/g, '<br>')}</p></section>` : ''}
        ${a.hlasuje ? prehledHlasovani(a) : prehledLidi(a)}
        <section class="sekce">
          <div class="sekce__hlava">
            <h2 class="nadpis">Fotky z${NB}akce</h2>
            <a class="tl tl--obrys" href="#/fotky/nove?akce=${a.id}">Přidat odkaz</a>
          </div>
          ${fotky.length ? `<ul class="alba">${fotky.map(kartaFotek).join('')}</ul>` : ''}
        </section>
        ${chat(a)}
      </div>
      ${psaniZpravy(a)}
    </section>`;
}

const MAX_TERMINU = 5;
// ukáže buď jedno datum, nebo návrhy k hlasování; vypnutá část se neodesílá ani nekontroluje
function srovnejKdy(form) {
  const hlasovat = form.elements.kdy.value === 'hlasovat';
  const jasne = form.querySelector('.kdy__jasne');
  const navrhy = form.querySelector('.kdy__navrhy');
  jasne.disabled = jasne.hidden = hlasovat;
  navrhy.disabled = navrhy.hidden = !hlasovat;
  for (const radek of navrhy.querySelectorAll('.pole-radek')) if (radek.querySelector('[type="date"]').value) radek.hidden = false;
  navrhy.querySelector('[data-akce="dalsi-termin"]').hidden = !navrhy.querySelector('.pole-radek[hidden]');
}
app.addEventListener('change', (ev) => {
  if (ev.target.name !== 'kdy') return;
  const { form } = ev.target;
  // už vyplněné datum se přenese do prvního návrhu
  if (ev.target.value === 'hlasovat' && !form.elements.datum0.value) {
    form.elements.datum0.value = form.elements.datum.value;
    form.elements.cas0.value = form.elements.cas.value;
  }
  srovnejKdy(form);
});

function obrazovkaFormularAkce(id) {
  const a = id ? stav.akce.find((x) => x.id === id) : null;
  if ((id && !a) || !jeSpravce()) return obrazovkaNenalezeno();
  const datum = a ? a.datum : null;
  const proVsechny = a ? a.pro_vsechny !== false : true;
  const vybrani = new Set(a && !proVsechny ? pozvani(a).map((c) => c.user_id) : [stav.ja.user_id]);
  const proDatum = (x) => (x ? `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` : '');
  const proCas = (x) => (x ? `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` : '17:00');
  const hlasuje = Boolean(a?.hlasuje);
  const navrhy = hlasuje ? terminyAkce(a.id).map((t) => t.datum) : datum ? [datum] : [];
  const videt = Math.max(2, navrhy.length); // první dva termíny jsou povinné
  const zvolenyDruh = a?.druh ?? 'sesleni';
  return `
    ${horniLista(false, 'akce')}
    <main class="stranka stranka--formular">
      <h1 class="nadpis nadpis--velky">${a ? 'Upravit akci' : 'Nová akce'}</h1>
      <form class="formular" data-form="akce" data-id="${a?.id ?? ''}">
        <label class="pole"><span>Co se chystá</span><input name="nazev" required maxlength="60" value="${esc(a?.nazev ?? '')}" placeholder="Bowling u${NB}Kotelny" /></label>
        <fieldset class="pole pole--druhy">
          <legend>Druh, podle něj se vybarví plakát</legend>
          <div class="druhy">
            ${Object.entries(DRUHY)
              .map(
                ([klic, d]) => `
              <label class="druh" style="--pozadi:${d.barva};--inkoust:${d.inkoust}">
                <input type="radio" name="druh" value="${klic}" ${klic === zvolenyDruh ? 'checked' : ''} />
                <span>${d.nazev}</span>
              </label>`
              )
              .join('')}
          </div>
        </fieldset>
        <div class="pole kdy">
          <fieldset class="kdy__volba">
            <legend>Kdy</legend>
            <div class="volba">
              <label class="volba__moznost"><input type="radio" name="kdy" value="jasne" ${hlasuje ? '' : 'checked'} /> Jasný termín</label>
              <label class="volba__moznost"><input type="radio" name="kdy" value="hlasovat" ${hlasuje ? 'checked' : ''} /> Hlasování</label>
            </div>
          </fieldset>
          <fieldset class="kdy__jasne" ${hlasuje ? 'disabled hidden' : ''}>
            <div class="pole-radek">
              <label class="pole"><span>Datum</span><input name="datum" type="date" required value="${proDatum(datum)}" /></label>
              <label class="pole"><span>Čas</span><input name="cas" type="time" required value="${proCas(datum)}" /></label>
            </div>
          </fieldset>
          <fieldset class="kdy__navrhy" ${hlasuje ? '' : 'disabled hidden'}>
            ${Array.from(
              { length: MAX_TERMINU },
              (_, i) => `
            <div class="pole-radek" ${i < videt ? '' : 'hidden'}>
              <label class="pole"><span>${i + 1}. termín</span><input name="datum${i}" type="date" ${i < 2 ? 'required' : ''} value="${proDatum(navrhy[i])}" /></label>
              <label class="pole"><span>Čas</span><input name="cas${i}" type="time" value="${proCas(navrhy[i])}" required /></label>
            </div>`
            ).join('')}
            <button type="button" class="tl-text" data-akce="dalsi-termin" ${videt < MAX_TERMINU ? '' : 'hidden'}>Přidat další termín</button>
          </fieldset>
        </div>
        <fieldset class="pole pozvani">
          <legend>Kdo je pozvaný</legend>
          <div class="volba">
            <label class="volba__moznost"><input type="radio" name="pro_vsechny" value="ano" ${proVsechny ? 'checked' : ''} /> Celá rodina</label>
            <label class="volba__moznost"><input type="radio" name="pro_vsechny" value="ne" ${proVsechny ? '' : 'checked'} /> Jen vybraní</label>
          </div>
          <div class="pozvani__lide">
            <p class="drobne">Ostatní akci vůbec neuvidí.</p>
            ${stav.clenove
              .map(
                (c) => `<label class="zaskrt"><input type="checkbox" name="pozvani" value="${c.user_id}" ${vybrani.has(c.user_id) ? 'checked' : ''} /> ${esc(c.jmeno)}${
                  c.user_id === stav.ja.user_id ? ' (ty)' : ''
                }</label>`
              )
              .join('')}
          </div>
        </fieldset>
        <label class="pole"><span>Kde</span><input name="misto" maxlength="120" value="${esc(a?.misto ?? '')}" placeholder="adresa nebo „u${NB}babičky“" /></label>
        <label class="pole"><span>Podrobnosti, nepovinné</span><textarea name="popis" rows="4" maxlength="1000" placeholder="Co vzít s${NB}sebou, kdo veze dort, kolik to stojí…">${esc(a?.popis ?? '')}</textarea></label>
        ${stav.chyba ? `<p class="chyba" role="alert">${esc(stav.chyba)}</p>` : ''}
        <div class="formular__tlacitka">
          <button class="tl tl--plne" type="submit">${a ? 'Uložit změny' : 'Založit akci'}</button>
          <a class="tl tl--obrys" href="${a ? `#/akce/${a.id}` : '#/'}">Zpět</a>
        </div>
      </form>
      ${
        a
          ? `<section class="sekce sekce--nebezpeci">
              <button type="button" class="tl tl--nebezpeci" data-akce="smazat-akci" data-id="${a.id}">Smazat akci</button>
              <p class="drobne">Smaže se i${NB}to, kdo přijde. Odkazy na fotky zůstanou.</p>
            </section>`
          : ''
      }
    </main>
    ${navigace('akce')}`;
}

function obrazovkaFotky() {
  return `
    ${horniLista(false, 'fotky')}
    <main class="stranka">
      <div class="sekce__hlava">
        <h1 class="nadpis nadpis--velky">Fotky</h1>
        <a class="tl tl--obrys" href="#/fotky/nove">Přidat odkaz</a>
      </div>
      ${
        stav.fotky.length
          ? `<ul class="alba">${stav.fotky.map(kartaFotek).join('')}</ul>`
          : `<p class="prazdno">Zatím tu nejsou žádné fotky. Vlož odkaz na sdílené album z${NB}Google Fotek, iCloudu nebo Rajčete, ať ho mají všichni po ruce.</p>`
      }
    </main>
    ${navigace('fotky')}`;
}

function obrazovkaFormularFotek() {
  const predvybrana = new URLSearchParams(location.hash.split('?')[1] ?? '').get('akce');
  const moznosti = [...minule(), ...budouci().filter((a) => !a.hlasuje)].sort((a, b) => b.datum - a.datum);
  return `
    ${horniLista(false, 'fotky')}
    <main class="stranka stranka--formular">
      <h1 class="nadpis nadpis--velky">Odkaz na fotky</h1>
      <p class="uvod">Fotky nahraj do svého alba (Google Fotky, iCloud, Rajče…), vytvoř odkaz pro sdílení a${NB}vlož ho sem.</p>
      <form class="formular" data-form="fotky">
        <label class="pole"><span>Odkaz na album</span><input name="url" type="url" required inputmode="url" placeholder="https://photos.app.goo.gl/…" /></label>
        <label class="pole"><span>Jak se album jmenuje</span><input name="nazev" required maxlength="80" placeholder="Vánoce u${NB}babičky" /></label>
        <label class="pole"><span>Ke které akci patří, nepovinné</span>
          <select name="akce_id">
            <option value="">K${NB}žádné</option>
            ${moznosti
              .map((a) => `<option value="${a.id}" ${a.id === predvybrana ? 'selected' : ''}>${esc(a.nazev)}, ${datumKratce(a.datum)}</option>`)
              .join('')}
          </select>
        </label>
        ${stav.chyba ? `<p class="chyba" role="alert">${esc(stav.chyba)}</p>` : ''}
        <div class="formular__tlacitka">
          <button class="tl tl--plne" type="submit">Přidat odkaz</button>
          <a class="tl tl--obrys" href="${predvybrana ? `#/akce/${predvybrana}` : '#/fotky'}">Zpět</a>
        </div>
      </form>
    </main>
    ${navigace('fotky')}`;
}

// Rodina a můj profil: otevírá se kliknutím na vlastní jméno vpravo nahoře
function obrazovkaRodina() {
  const narozky = dalsiNarozeniny();
  const bezNarozenin = stav.clenove.filter((c) => !c.narozeniny);
  const spravce = stav.clenove.find((c) => c.je_spravce);
  return `
    ${horniLista(false, 'rodina')}
    <main class="stranka stranka--dvesloupce">
      <div class="sekce--hlavni">
        <h1 class="nadpis nadpis--velky">Rodina</h1>
        <p class="clenove__hlava"><span>${stav.clenove.length} ${sklon(stav.clenove.length, 'člověk', 'lidé', 'lidí')}</span><span>Narozeniny</span></p>
        <ul class="clenove">
          ${[...narozky, ...bezNarozenin]
            .map(
              (c) => `
            <li class="clen">
              <span class="clen__jmeno">${esc(c.jmeno)}${c.user_id === stav.ja.user_id ? ' <small>ty</small>' : ''}${c.je_spravce ? ' <small>správce</small>' : ''}</span>
              <span class="clen__narozky">${
                c.narozeniny ? `${datumKratce(c.dalsi)}, ${c.za === 0 ? 'dnes' : zaKolik(c.dalsi)}` : ''
              }</span>
            </li>`
            )
            .join('')}
        </ul>
      </div>
      <div class="bok">
        <section class="sekce">
          <h2 class="nadpis">Můj profil</h2>
          <p class="drobne">Přihlášený(á) jako ${esc(stav.session.user.email)}</p>
          <form class="formular" data-form="profil">
            <label class="pole"><span>Přezdívka</span><input name="jmeno" required maxlength="40" value="${esc(stav.ja.jmeno)}" /></label>
            <label class="pole"><span>Narozeniny, ostatní uvidí den a${NB}měsíc</span><input name="narozeniny" type="date" value="${esc(stav.ja.narozeniny ?? '')}" /></label>
            ${stav.chyba ? `<p class="chyba" role="alert">${esc(stav.chyba)}</p>` : ''}
            <div class="formular__tlacitka">
              <button class="tl tl--plne" type="submit">Uložit profil</button>
              <button type="button" class="tl tl--obrys" data-akce="odhlasit">Odhlásit se</button>
            </div>
          </form>
        </section>
        <section class="sekce pozvanka">
          <h2 class="nadpis">Pozvat dalšího</h2>
          <p>Pošli odkaz na tenhle web a${NB}kód webu. Účet si pak každý založí sám.</p>
          ${
            stav.ja.je_spravce
              ? `<p class="kod">Kód webu: <code data-kod>načítám…</code></p>
                 <div class="sekce--akce">
                   <button type="button" class="tl tl--plne" data-akce="sdilet">Poslat pozvánku</button>
                 </div>
                 <form class="formular formular--radek" data-form="kod">
                   <label class="pole"><span>Změnit kód</span><input name="kod" minlength="6" required autocomplete="off" /></label>
                   <button class="tl tl--obrys" type="submit">Uložit kód</button>
                 </form>`
              : `<p>Kód zná správce rodiny${spravce ? ` (${esc(spravce.jmeno)})` : ''}.</p>`
          }
        </section>
      </div>
    </main>
    ${navigace('')}`;
}

function obrazovkaNenalezeno() {
  return `
    ${horniLista()}
    <main class="stranka">
      <h1 class="nadpis nadpis--velky">Tady nic není</h1>
      <p class="uvod">Akce nebo stránka už neexistuje. Možná ji někdo smazal.</p>
      <a class="tl tl--plne" href="#/">Na hlavní stránku</a>
    </main>
    ${navigace('')}`;
}

/* ---------- router ---------- */

// kdo přijde z pozvánky s kódem, chce si založit účet
let rezimPrihlaseni = new URLSearchParams(location.search).has('kod') ? 'registrace' : 'prihlasit';

function render() {
  const cesta = location.hash.replace(/^#/, '').split('?')[0] || '/';
  const casti = cesta.split('/').filter(Boolean);
  if (casti[1] !== 'sudoku' || !stav.ja) zavriSudoku();
  let html;
  if (stav.obnovaHesla) html = obrazovkaNoveHeslo();
  else if (!stav.session) html = obrazovkaPrihlaseni(rezimPrihlaseni);
  else if (!stav.nacteno) html = obrazovkaNacitani();
  else if (!stav.ja) html = obrazovkaPripojeni();
  else if (casti[0] === 'akce' && casti[1] === 'nova') html = obrazovkaFormularAkce(null);
  else if (casti[0] === 'akce' && casti[2] === 'upravit') html = obrazovkaFormularAkce(casti[1]);
  else if (casti[0] === 'akce' && casti[1]) html = kartaAkce(casti[1]);
  else if (casti[0] === 'fotky' && casti[1] === 'nove') html = obrazovkaFormularFotek();
  else if (casti[0] === 'fotky') html = obrazovkaFotky();
  else if (casti[0] === 'hry' && (casti[1] === 'cornhole' || casti[1] === 'sipky')) html = obrazovkaNovaHra(casti[1]);
  else if (casti[0] === 'hry' && casti[1] === 'hra') html = obrazovkaHra(casti[2]) ?? obrazovkaNenalezeno();
  else if (casti[0] === 'hry' && casti[1] === 'sudoku' && casti[2]) html = obrazovkaSudokuHra(casti[2]) ?? obrazovkaNenalezeno();
  else if (casti[0] === 'hry' && casti[1] === 'sudoku') html = obrazovkaSudoku();
  else if (casti[0] === 'hry') html = obrazovkaHry();
  else if (casti[0] === 'rodina' || casti[0] === 'profil') html = obrazovkaRodina();
  else html = obrazovkaDomu();

  const staraKarta = app.querySelector('.karta');
  const stary = staraKarta && {
    id: staraKarta.dataset.karta,
    scroll: staraKarta.querySelector('.karta__telo').scrollTop,
    zprava: staraKarta.querySelector('.karta__psani textarea')?.value ?? '',
  };
  app.innerHTML = html;
  const karta = app.querySelector('.karta');
  document.documentElement.classList.toggle('karta-otevrena', Boolean(karta));
  zamkniStranku(Boolean(karta));
  if (karta) {
    if (stary?.id === karta.dataset.karta) {
      karta.classList.add('karta--stoji');
      app.querySelector('.karta-zavoj')?.classList.add('karta--stoji');
      karta.querySelector('.karta__telo').scrollTop = stary.scroll;
      const pole = karta.querySelector('.karta__psani textarea');
      if (pole && stary.zprava) pole.value = stary.zprava;
    } else {
      // fokus na kartu samotnou: čtečka ji ohlásí a na tlačítku se neukáže rámeček
      karta.focus({ preventScroll: true });
    }
  }

  if (app.querySelector('[data-kod]')) nactiKod();
  hlidejHru(stav.ja && casti[0] === 'hry' && casti[1] === 'hra' ? casti[2] : null);
}

// iPhone po otevření klávesnice v kartě posunul stránku pod kartou a další
// tahy prstem pak hýbaly pozadím. Stránka pod kartou se proto přišpendlí
// a po zavření karty se vrátí na stejné místo.
let zamcenoNa = null;
function zamkniStranku(zamknout) {
  const b = document.body.style;
  if (zamknout && zamcenoNa === null) {
    zamcenoNa = window.scrollY;
    Object.assign(b, { position: 'fixed', top: `-${zamcenoNa}px`, left: '0', right: '0' });
  } else if (!zamknout && zamcenoNa !== null) {
    const y = zamcenoNa;
    zamcenoNa = null;
    Object.assign(b, { position: '', top: '', left: '', right: '' });
    window.scrollTo(0, y);
  }
}

async function nactiKod() {
  const { data, error } = await sb.rpc('rodina_kod');
  const el = app.querySelector('[data-kod]');
  if (el) el.textContent = error ? 'nepodařilo se načíst' : data;
}

let posledniCesta = location.hash;
let kartaZAplikace = false; // kartu jsme otevřeli klepnutím v aplikaci, zavřít jde krokem zpět
const jeKarta = (h) => /^#\/akce\/[^/?]+$/.test(h.split('?')[0]) && !/^#\/akce\/nova/.test(h);
window.addEventListener('hashchange', () => {
  stav.chyba = null;
  const zKarty = jeKarta(posledniCesta);
  const doKarty = jeKarta(location.hash);
  if (doKarty && !zKarty) kartaZAplikace = true;
  if (!doKarty) kartaZAplikace = false;
  render();
  if (!zKarty && !doKarty && location.hash.split('?')[0] !== posledniCesta.split('?')[0]) window.scrollTo(0, 0);
  posledniCesta = location.hash;
});

function zavritKartu() {
  const karta = app.querySelector('.karta');
  if (!karta || karta.classList.contains('karta--odjizdi')) return;
  const hotovo = () => (kartaZAplikace ? history.back() : (location.hash = '#/'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return hotovo();
  karta.classList.add('karta--odjizdi');
  app.querySelector('.karta-zavoj')?.classList.add('karta--odjizdi');
  setTimeout(hotovo, 220);
}

app.addEventListener('input', (e) => {
  if (!e.target.matches('.karta__psani textarea')) return;
  e.target.style.height = 'auto';
  e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
});
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && e.target.matches('.karta__psani textarea') && matchMedia('(pointer: fine)').matches) {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && app.querySelector('.karta')) zavritKartu();
  else klavesaHry(e);
});

// přiblížení dvěma prsty: Safari na iPhonu zákaz ve viewportu ignoruje
for (const typ of ['gesturestart', 'gesturechange']) document.addEventListener(typ, (e) => e.preventDefault(), { passive: false });

// tažení karty dolů zavře kartu (jen když je obsah karty odscrollovaný nahoru).
// Karta jede přesně pod prstem, závoj průběžně slábne a po puštění karta
// dojede rychlostí, jakou měl prst, místo aby skočila zpátky a teprve odjela.
let tah = null;
app.addEventListener(
  'touchstart',
  (e) => {
    const karta = e.target.closest('.karta');
    if (!karta || e.touches.length !== 1 || karta.classList.contains('karta--odjizdi')) return;
    if (matchMedia('(min-width: 900px)').matches) return; // na širokém displeji je karta uprostřed, ne vysunutá zespodu
    const telo = karta.querySelector('.karta__telo');
    if (e.target.closest('textarea, input')) return;
    const vHlave = e.target.closest('.karta__hlava');
    if (!vHlave && telo.scrollTop > 0) return;
    const y = e.touches[0].clientY;
    tah = { karta, telo, vHlave: !!vHlave, zavoj: app.querySelector('.karta-zavoj'), y0: y, y, t: e.timeStamp, v: 0, dy: 0, aktivni: false, snimek: 0 };
  },
  { passive: true }
);
app.addEventListener(
  'touchmove',
  (e) => {
    if (!tah) return;
    const y = e.touches[0].clientY;
    if (!tah.aktivni) {
      const posun = y - tah.y0;
      // Safari by jinak hned začal obsah karty pružit a karta by se pak hýbala
      // zároveň s ním: tah dolů zastavíme už od prvního pohybu
      if (posun > 0 && (tah.vHlave || tah.telo.scrollTop <= 0)) e.preventDefault();
      if (posun < 8) {
        if (posun < -8) tah = null; // táhne nahoru, nechat scrollovat
        return;
      }
      // karta se začne hýbat až odsud, takže neposkočí o práh
      tah.aktivni = true;
      tah.y0 = y;
      tah.vyska = tah.karta.offsetHeight;
      tah.karta.classList.add('karta--tazena', 'karta--stoji');
    }
    e.preventDefault();
    const dt = Math.max(1, e.timeStamp - tah.t);
    tah.v = 0.8 * ((y - tah.y) / dt) + 0.2 * tah.v; // px/ms, vyhlazené
    tah.y = y;
    tah.t = e.timeStamp;
    tah.dy = Math.max(0, y - tah.y0);
    // zápis pozice jen jednou za snímek obrazovky
    if (!tah.snimek) {
      const t = tah;
      t.snimek = requestAnimationFrame(() => {
        t.snimek = 0;
        t.karta.style.transform = `translate3d(0, ${t.dy}px, 0)`;
      });
    }
  },
  { passive: false }
);
function pustitKartu() {
  if (!tah) return;
  const { karta, zavoj, dy, v, vyska, aktivni, snimek } = tah;
  tah = null;
  if (!aktivni) return;
  if (snimek) cancelAnimationFrame(snimek);
  karta.style.transform = `translate3d(0, ${dy}px, 0)`;
  karta.classList.remove('karta--tazena');
  const zavrit = v > 0.45 || (dy > vyska * 0.3 && v > -0.1);
  if (!zavrit) {
    // zpátky nahoru s pružným dojezdem
    karta.style.transition = 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)';
    karta.style.transform = '';
    return;
  }
  // dojezd: trvá tak dlouho, jak by trvala zbývající dráha rychlostí prstu (150 až 300 ms)
  const zbyva = vyska - dy;
  const ms = Math.round(Math.min(300, Math.max(150, zbyva / Math.max(v, 1.2))));
  karta.classList.add('karta--odjizdi', 'karta--z-tahu');
  karta.style.transition = `transform ${ms}ms cubic-bezier(0.25, 0.8, 0.4, 1)`;
  karta.style.transform = `translate3d(0, ${vyska + 20}px, 0)`;
  if (zavoj) {
    zavoj.style.animation = 'none';
    zavoj.style.transition = `opacity ${ms}ms linear`;
    zavoj.style.opacity = '0';
  }
  setTimeout(() => (kartaZAplikace ? history.back() : (location.hash = '#/')), ms);
}
app.addEventListener('touchend', pustitKartu);
app.addEventListener('touchcancel', pustitKartu);

/* ---------- akce uživatele ---------- */

async function obnov() {
  try {
    await nactiVse();
  } catch (e) {
    toast(chybaCesky(e), 'chyba');
  }
  render();
}

function stahniKalendar(a) {
  const konec = new Date(a.datum.getTime() + 3 * 3600 * 1000);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const t = (s) => String(s ?? '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rodina//CS',
    'BEGIN:VEVENT',
    `UID:${a.id}@rodina`,
    `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(a.datum)}`,
    `DTEND:${f(konec)}`,
    `SUMMARY:${t(a.nazev)}`,
    a.misto ? `LOCATION:${t(a.misto)}` : '',
    a.popis ? `DESCRIPTION:${t(a.popis)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
  const odkaz = document.createElement('a');
  odkaz.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  odkaz.download = `${a.nazev.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.ics`;
  odkaz.click();
  setTimeout(() => URL.revokeObjectURL(odkaz.href), 1000);
}

app.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-akce]');
  if (!el) return;
  const { akce, id } = el.dataset;
  if (akce.startsWith('hra-')) {
    await klikHry(akce, el);
    return;
  }

  if (akce === 'rezim') {
    rezimPrihlaseni = el.dataset.rezim;
    stav.chyba = null;
    render();
    app.querySelector('input')?.focus();
    return;
  }
  if (akce === 'odhlasit') {
    await sb.auth.signOut();
    return;
  }
  if (akce === 'kalendar') {
    stahniKalendar(stav.akce.find((a) => a.id === id));
    return;
  }
  if (akce === 'sdilet') {
    const kod = app.querySelector('[data-kod]')?.textContent ?? '';
    const odkaz = `${location.origin}${location.pathname}?kod=${encodeURIComponent(kod)}`;
    const text = `Máme rodinný web „${NAZEV}“ s${NB}akcemi a${NB}fotkami. Založ si účet tady: ${odkaz} (kód webu: ${kod})`;
    if (navigator.share) {
      try {
        await navigator.share({ title: NAZEV, text });
      } catch {
        /* zrušeno */
      }
    } else {
      await navigator.clipboard.writeText(text);
      toast('Pozvánka zkopírovaná. Vlož ji do zprávy.');
    }
    return;
  }

  if (akce === 'odpoved') {
    const hodnota = el.dataset.hodnota;
    const puvodni = mojeOdpoved(id);
    if (puvodni?.odpoved === hodnota) return;
    // hned ukázat, pak uložit
    const nova = { akce_id: id, user_id: stav.ja.user_id, odpoved: hodnota, poznamka: puvodni?.poznamka ?? null };
    stav.odpovedi = [...stav.odpovedi.filter((o) => o !== puvodni), nova];
    const fokus = `[data-id="${id}"][data-hodnota="${hodnota}"]`;
    render();
    app.querySelector(fokus)?.focus({ preventScroll: true });
    const { error } = await sb.from('rodina_odpovedi').upsert(nova);
    if (error) {
      stav.odpovedi = stav.odpovedi.filter((o) => o !== nova).concat(puvodni ? [puvodni] : []);
      render();
      toast(`Odpověď se neuložila. ${chybaCesky(error)}`, 'chyba');
    }
    return;
  }

  if (akce === 'hlas' || akce === 'hlas-nikdy') {
    const termin = el.dataset.termin;
    const uid = stav.ja.user_id;
    const nove =
      akce === 'hlas'
        ? [{ termin_id: termin, user_id: uid, muze: true }]
        : terminyAkce(id).map((t) => ({ termin_id: t.id, user_id: uid, muze: false }));
    // druhé klepnutí hlas zase vezme zpět
    const zrusit = el.getAttribute('aria-pressed') === 'true';
    const ids = nove.map((h) => h.termin_id);
    const puvodni = stav.hlasy;
    stav.hlasy = [...puvodni.filter((h) => h.user_id !== uid || !ids.includes(h.termin_id)), ...(zrusit ? [] : nove)];
    render();
    const vKarte = app.querySelector('.karta') ?? app;
    vKarte.querySelector(`[data-akce="${akce}"][data-id="${id}"]${termin ? `[data-termin="${termin}"]` : ''}`)?.focus({ preventScroll: true });
    const { error } = zrusit
      ? await sb.from('rodina_hlasy').delete().eq('user_id', uid).in('termin_id', ids)
      : await sb.from('rodina_hlasy').upsert(nove);
    if (error) {
      await obnov();
      toast(`Hlas se neuložil. ${chybaCesky(error)}`, 'chyba');
    }
    return;
  }

  if (akce === 'vybrat-termin') {
    const t = stav.terminy.find((x) => x.id === el.dataset.termin);
    if (!confirm(`Vybrat ${terminText(t.datum)}? Hlasování skončí a kdo na ten termín může, bude mít rovnou „Přijdu“.`)) return;
    const { error } = await sb.rpc('rodina_vybrat_termin', { p_termin: t.id });
    if (error) return toast(chybaCesky(error), 'chyba');
    await obnov();
    toast('Termín je vybraný.');
    return;
  }

  if (akce === 'dalsi-termin') {
    const radek = el.parentElement.querySelector('.pole-radek[hidden]');
    if (radek) radek.hidden = false;
    el.hidden = !el.parentElement.querySelector('.pole-radek[hidden]');
    radek?.querySelector('input').focus();
    return;
  }

  if (akce === 'smazat-akci') {
    if (!confirm('Opravdu smazat tuhle akci?')) return;
    const { error } = await sb.from('rodina_akce').delete().eq('id', id);
    if (error) return toast(chybaCesky(error), 'chyba');
    toast('Akce smazaná.');
    location.hash = '#/';
    await obnov();
    return;
  }

  if (akce === 'zavrit-kartu') {
    zavritKartu();
    return;
  }

  if (akce === 'smazat-zpravu') {
    if (!confirm('Smazat zprávu?')) return;
    const { error } = await sb.from('rodina_zpravy').delete().eq('id', id);
    if (error) return toast(chybaCesky(error), 'chyba');
    stav.zpravy = stav.zpravy.filter((z) => z.id !== id);
    render();
    return;
  }

  if (akce === 'smazat-fotky') {
    if (!confirm('Smazat odkaz na album? Samotné fotky zůstanou tam, kde jsou.')) return;
    const { error } = await sb.from('rodina_fotky').delete().eq('id', id);
    if (error) return toast(chybaCesky(error), 'chyba');
    toast('Odkaz smazaný.');
    await obnov();
  }
});

app.addEventListener('submit', async (ev) => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const d = Object.fromEntries(new FormData(form));
  const typ = form.dataset.form;
  const tlacitko = form.querySelector('[type="submit"]');
  const puvodniText = tlacitko.textContent;
  tlacitko.disabled = true;
  tlacitko.textContent = 'Moment…';
  stav.chyba = null;

  try {
    if ((typ === 'registrace' || typ === 'nove-heslo') && d.heslo !== d.heslo2) throw new Error('Hesla se neshodují. Napiš obě stejně.');
    if (typ === 'prihlasit') {
      const { error } = await sb.auth.signInWithPassword({ email: d.email.trim(), password: d.heslo });
      if (error) throw error;
    } else if (typ === 'registrace') {
      const jmenoNove = d.jmeno.trim();
      await zalozUcet({ jmeno: jmenoNove, email: d.email.trim(), heslo: d.heslo, kod: d.kod });
      localStorage.removeItem('rodina-cekajici');
      const { error } = await sb.auth.signInWithPassword({ email: d.email.trim(), password: d.heslo });
      if (error) throw error;
      toast(`Vítej v${NB}rodině, ${jmenoNove}.`);
    } else if (typ === 'zapomenute') {
      const { error } = await sb.auth.resetPasswordForEmail(d.email.trim(), {
        redirectTo: `${location.origin}${location.pathname}`,
      });
      if (error) throw error;
      rezimPrihlaseni = 'prihlasit';
      render();
      toast('E-mail s odkazem je na cestě. Mrkni i\u00a0do spamu.');
      return;
    } else if (typ === 'nove-heslo') {
      const { error } = await sb.auth.updateUser({ password: d.heslo });
      if (error) throw error;
      stav.obnovaHesla = false;
      toast('Heslo změněné.');
      await obnov();
      return;
    } else if (typ === 'pripojit') {
      const { error } = await sb.rpc('rodina_pripojit', { p_kod: d.kod, p_jmeno: d.jmeno });
      if (error) throw error;
      localStorage.removeItem('rodina-cekajici');
      history.replaceState(null, '', location.pathname + location.hash);
      await obnov();
      toast(`Vítej v${NB}rodině, ${d.jmeno.trim()}.`);
      return;
    } else if (typ === 'akce') {
      const hlasuje = d.kdy === 'hlasovat';
      const casy = hlasuje
        ? Array.from({ length: MAX_TERMINU }, (_, i) => d[`datum${i}`] && new Date(`${d[`datum${i}`]}T${d[`cas${i}`]}`)).filter(Boolean)
        : [new Date(`${d.datum}T${d.cas}`)];
      if (casy.some((c) => Number.isNaN(c.getTime()))) throw new Error('Datum nebo čas nedává smysl.');
      const navrhy = [...new Set(casy.map((c) => c.getTime()))].sort((x, y) => x - y);
      if (hlasuje && navrhy.length < 2) throw new Error('K hlasování zadej aspoň dva různé termíny.');
      const zacatek = new Date(navrhy[0]);
      const radek = {
        nazev: d.nazev.trim(),
        druh: d.druh,
        zacatek: zacatek.toISOString(),
        hlasuje,
        misto: d.misto.trim() || null,
        popis: d.popis.trim() || null,
        pro_vsechny: d.pro_vsechny !== 'ne',
      };
      const vybrani = new FormData(form).getAll('pozvani');
      if (!radek.pro_vsechny && !vybrani.length) throw new Error('Vyber aspoň jednoho člověka, koho zveš.');
      const id = form.dataset.id;
      const dotaz = id
        ? sb.from('rodina_akce').update(radek).eq('id', id).select().single()
        : sb.from('rodina_akce').insert({ ...radek, vytvoril: stav.ja.user_id }).select().single();
      const { data, error } = await dotaz;
      if (error) throw error;
      const smazat = await sb.from('rodina_pozvanky').delete().eq('akce_id', data.id);
      if (smazat.error) throw smazat.error;
      if (!radek.pro_vsechny) {
        const { error: e2 } = await sb.from('rodina_pozvanky').insert(vybrani.map((uid) => ({ akce_id: data.id, user_id: uid })));
        if (e2) throw e2;
      }
      if (hlasuje) {
        // termíny, které zůstaly, si nechají své hlasy
        const stare = terminyAkce(data.id);
        const zrusene = stare.filter((t) => !navrhy.includes(t.datum.getTime())).map((t) => t.id);
        const nove = navrhy.filter((n) => !stare.some((t) => t.datum.getTime() === n));
        if (nove.length) {
          const { error: e3 } = await sb.from('rodina_terminy').insert(nove.map((n) => ({ akce_id: data.id, zacatek: new Date(n).toISOString() })));
          if (e3) throw e3;
        }
        if (zrusene.length) {
          const { error: e4 } = await sb.from('rodina_terminy').delete().in('id', zrusene);
          if (e4) throw e4;
        }
      }
      await nactiVse();
      location.hash = `#/akce/${data.id}`;
      toast(id ? 'Změny uložené.' : hlasuje ? 'Hlasování běží. Až bude jasno, vyber termín tady.' : radek.pro_vsechny ? 'Akce založená. Ostatní ji uvidí hned na úvodní stránce.' : 'Akce založená. Uvidí ji jen pozvaní.');
      return;
    } else if (typ === 'nova-hra') {
      await odeslatHru(form, d);
      return;
    } else if (typ === 'zprava') {
      const text = d.text.trim();
      if (!text) return;
      const { data, error } = await sb.from('rodina_zpravy').insert({ akce_id: form.dataset.id, user_id: stav.ja.user_id, text }).select().single();
      if (error) throw error;
      stav.zpravy = [...stav.zpravy, data];
      form.reset();
      render();
      const telo = app.querySelector('.karta__telo');
      if (telo) telo.scrollTo({ top: telo.scrollHeight, behavior: 'smooth' });
      app.querySelector('.karta__psani textarea')?.focus({ preventScroll: true });
      return;
    } else if (typ === 'fotky') {
      const url = d.url.trim();
      if (!/^https:\/\//i.test(url)) throw new Error('Odkaz musí začínat https://');
      const { error } = await sb
        .from('rodina_fotky')
        .insert({ url, nazev: d.nazev.trim(), akce_id: d.akce_id || null, pridal: stav.ja.user_id });
      if (error) throw error;
      await nactiVse();
      location.hash = d.akce_id ? `#/akce/${d.akce_id}` : '#/fotky';
      toast('Odkaz na fotky přidaný.');
      return;
    } else if (typ === 'profil') {
      const { error } = await sb
        .from('rodina_clenove')
        .update({ jmeno: d.jmeno.trim(), narozeniny: d.narozeniny || null })
        .eq('user_id', stav.ja.user_id);
      if (error) throw error;
      await obnov();
      toast('Profil uložený.');
      return;
    } else if (typ === 'kod') {
      const { error } = await sb.rpc('rodina_zmenit_kod', { p_kod: d.kod });
      if (error) throw error;
      render();
      toast('Kód webu změněný. Starý už neplatí.');
      return;
    }
  } catch (e) {
    stav.chyba = chybaCesky(e);
    // po chybě se formulář vykreslí znovu: vyplněné hodnoty se vrátí, ať se nic nepíše dvakrát
    const vyplneno = [...form.elements].filter((el) => el.name && el.type !== 'submit').map((el) => [el.name, el.type, el.value, el.checked]);
    render();
    const novy = app.querySelector(`form[data-form="${typ}"]`);
    if (novy) {
      for (const [jmeno, typPole, hodnota, zaskrtnuto] of vyplneno) {
        const pole = [...novy.elements].find((el) => el.name === jmeno && (!['radio', 'checkbox'].includes(typPole) || el.value === hodnota));
        if (!pole) continue;
        if (['radio', 'checkbox'].includes(typPole)) pole.checked = zaskrtnuto;
        else pole.value = hodnota;
      }
      if (typ === 'akce') srovnejKdy(novy);
    }
    app.querySelector('.chyba')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  } finally {
    if (tlacitko.isConnected) {
      tlacitko.disabled = false;
      tlacitko.textContent = puvodniText;
    }
  }
});

/* ---------- start ---------- */

sb.auth.onAuthStateChange((udalost, session) => {
  const predtim = stav.session?.user?.id;
  stav.session = session;
  if (udalost === 'PASSWORD_RECOVERY') {
    stav.obnovaHesla = true;
    render();
    return;
  }
  if (!session) {
    Object.assign(stav, { ja: null, clenove: [], akce: [], odpovedi: [], fotky: [], pozvanky: [], zpravy: [], hry: [], sudoku: [], nacteno: false });
    render();
    return;
  }
  if (session.user.id !== predtim) {
    stav.nacteno = false;
    render();
    // mimo callback, jinak se klient Supabase zasekne
    setTimeout(async () => {
      await obnov();
      // registrace s potvrzením e-mailu: kód čeká v prohlížeči
      const cekajici = JSON.parse(localStorage.getItem('rodina-cekajici') ?? 'null');
      if (!stav.ja && cekajici?.kod) {
        const { error } = await sb.rpc('rodina_pripojit', { p_kod: cekajici.kod, p_jmeno: cekajici.jmeno });
        if (!error) {
          localStorage.removeItem('rodina-cekajici');
          await obnov();
          toast(`Vítej v${NB}rodině, ${cekajici.jmeno}.`);
        }
      }
    }, 0);
  }
});

document.addEventListener('visibilitychange', () => {
  const formular = /nova|nove|upravit|profil/.test(location.hash) || app.querySelector('form:focus-within');
  if (document.visibilityState === 'visible' && stav.ja && !formular) obnov();
});

zapojHry({ stav, sb, esc, horniLista, navigace, toast, render, chybaCesky, datumKratce, sklon, jmeno, jeSpravce });
if (chybaOdkazu) {
  rezimPrihlaseni = 'zapomenute';
  stav.chyba = 'Odkaz z\u00a0e-mailu už neplatí. Nech si poslat nový.';
}
render();
