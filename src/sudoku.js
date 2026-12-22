// Sudoku dne: rozcestník úrovní, hra a časy rodiny.
// Rozehraná hra se průběžně ukládá v telefonu, do databáze jde až výsledný čas.
import { UROVNE, SOUSEDI, sudokuDne } from './sudoku-zadani.js';

let c; // pomocníci z main.js
let h = null; // otevřená hra: { den, uroven, zadani, cisla, tuzka, sekund, hotovo, vyber, historie }
let tuzkou = false;
let hodiny = null;

export function zapojSudoku(kontext) {
  c = kontext;
}

const dvojmistne = (n) => String(n).padStart(2, '0');
const dnes = () => {
  const d = new Date();
  return `${d.getFullYear()}-${dvojmistne(d.getMonth() + 1)}-${dvojmistne(d.getDate())}`;
};
const cas = (s) =>
  s >= 3600 ? `${Math.floor(s / 3600)}:${dvojmistne(Math.floor((s % 3600) / 60))}:${dvojmistne(s % 60)}` : `${Math.floor(s / 60)}:${dvojmistne(s % 60)}`;
const hodinyHtml = (s) => cas(s).replace(/\d/g, '<span class="cislice">$&</span>');
const klic = (den, uroven) => `rodina-sudoku/${c.stav.ja.user_id}/${den}/${uroven}`;

function nacti(den, uroven) {
  try {
    return JSON.parse(localStorage.getItem(klic(den, uroven)));
  } catch {
    return null;
  }
}
function uloz() {
  if (!h) return;
  const { cisla, tuzka, sekund, hotovo } = h;
  try {
    localStorage.setItem(klic(h.den, h.uroven), JSON.stringify({ cisla, tuzka, sekund, hotovo }));
  } catch {
    // plné úložiště: hra běží dál, jen se po zavření neobnoví
  }
}
function uklidStare() {
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith('rodina-sudoku/') && k.split('/')[2] < dnes() && k.split('/')[2] !== h?.den) localStorage.removeItem(k);
  }
}

const casy = (den, uroven) =>
  c.stav.sudoku.filter((x) => x.den === den && x.uroven === uroven).sort((a, b) => a.sekund - b.sekund);
const mujCas = (den, uroven) => casy(den, uroven).find((x) => x.user_id === c.stav.ja.user_id);

function poradi(den, uroven) {
  const seznam = casy(den, uroven);
  if (!seznam.length) return '';
  return `<ol class="sudoku-casy">${seznam
    .map(
      (x) => `<li${x.user_id === c.stav.ja.user_id ? ' class="ja"' : ''}><span>${c.esc(c.jmeno(x.user_id))}</span><b>${cas(x.sekund)}</b></li>`
    )
    .join('')}</ol>`;
}

/* ---------- rozcestník ---------- */

export function obrazovkaSudoku() {
  zavriSudoku();
  uklidStare();
  const den = dnes();
  return `
    ${c.horniLista(false, 'hry')}
    <main class="stranka">
      <p class="zpet"><a href="#/hry">Hry</a> / Sudoku</p>
      <h1 class="nadpis nadpis--velky">Sudoku</h1>
      <p class="uvod">Každý den nové a${'\u00A0'}pro celou rodinu stejné. Kdo ho dá nejrychleji?</p>
      <ul class="sudoku-urovne">
        ${Object.entries(UROVNE)
          .map(([u, { nazev }]) => {
            const rozehrana = nacti(den, u);
            const muj = mujCas(den, u);
            const stav = muj ? `Máš hotovo za ${cas(muj.sekund)}` : rozehrana ? `Rozehrané, ${cas(rozehrana.sekund)}` : 'Začít';
            return `<li class="akce sudoku-uroven">
              <a class="akce__nazev" href="#/hry/sudoku/${u}">${nazev}</a>
              <p class="akce__meta">${stav}</p>
              ${poradi(den, u)}
            </li>`;
          })
          .join('')}
      </ul>
    </main>
    ${c.navigace('hry')}`;
}

/* ---------- hra ---------- */

function otevri(uroven) {
  // hra rozehraná před půlnocí se dohraje, i když mezitím začal nový den
  if (h?.uroven === uroven && (h.den === dnes() || !h.hotovo)) return;
  const den = dnes();
  const { zadani } = sudokuDne(den, uroven);
  const ulozena = nacti(den, uroven);
  h = {
    den,
    uroven,
    zadani,
    cisla: ulozena?.cisla ?? [...zadani],
    tuzka: ulozena?.tuzka ?? {},
    sekund: ulozena?.sekund ?? 0,
    hotovo: ulozena?.hotovo ?? false,
    vyber: zadani.indexOf(0),
    historie: [],
  };
  tuzkou = false;
}

export function zavriSudoku() {
  if (!h) return;
  uloz();
  h = null;
  clearInterval(hodiny);
  hodiny = null;
}

function tik() {
  if (!h || h.hotovo || document.visibilityState !== 'visible') return;
  h.sekund += 1;
  const el = document.querySelector('.sudoku__cas');
  if (el) el.innerHTML = hodinyHtml(h.sekund);
  if (h.sekund % 5 === 0) uloz();
}

const kolize = (i) => h.cisla[i] && SOUSEDI[i].some((j) => h.cisla[j] === h.cisla[i]);

function mrizka() {
  const vybrane = h.cisla[h.vyber];
  return `<div class="sudoku__mrizka" role="group" aria-label="Sudoku">${h.cisla
    .map((n, i) => {
      const r = Math.floor(i / 9);
      const s = i % 9;
      const zadane = h.zadani[i] > 0;
      const tridy = [
        'sudoku__pole',
        zadane && 'je-zadane',
        i === h.vyber && 'je-vybrane',
        i !== h.vyber && !h.hotovo && SOUSEDI[h.vyber].includes(i) && 'je-v-dosahu',
        n && n === vybrane && i !== h.vyber && 'je-stejne',
        kolize(i) && 'je-spatne',
      ].filter(Boolean);
      const poznamky = h.tuzka[i] ?? [];
      const obsah = n
        ? n
        : poznamky.length
          ? `<span class="sudoku__tuzka">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => `<i>${poznamky.includes(x) ? x : ''}</i>`).join('')}</span>`
          : '';
      const popis = `řádek ${r + 1}, sloupec ${s + 1}, ${n ? `${n}${zadane ? ', zadané' : ''}${kolize(i) ? ', opakuje se' : ''}` : poznamky.length ? `poznámky ${poznamky.join(' ')}` : 'prázdné'}`;
      return `<button type="button" class="${tridy.join(' ')}" style="grid-area:${r + 1 + Math.floor(r / 3)}/${s + 1 + Math.floor(s / 3)}" data-akce="hra-sudoku-pole" data-i="${i}" tabindex="${i === h.vyber ? 0 : -1}" aria-label="${popis}"${i === h.vyber ? ' aria-current="true"' : ''}>${obsah}</button>`;
    })
    .join('')}</div>`;
}

function ovladani() {
  if (h.hotovo) {
    const seznam = casy(h.den, h.uroven);
    const muj = mujCas(h.den, h.uroven);
    const prvni = muj && seznam.length > 1 && seznam[0] === muj;
    return `
      <section class="sudoku__konec">
        <p class="sudoku__vysledek" role="status">Hotovo za ${cas(muj?.sekund ?? h.sekund)}</p>
        ${prvni ? '<p>Zatím nejrychlejší z\u00a0rodiny.</p>' : ''}
        ${muj ? poradi(h.den, h.uroven) : `<button type="button" class="tl tl--plne" data-akce="hra-sudoku-ulozit">Uložit čas</button>`}
        <a class="tl tl--obrys" href="#/hry/sudoku">Další úrovně</a>
      </section>`;
  }
  const plno = h.cisla.every(Boolean);
  return `
    <div class="sudoku__cisla">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
        .map((n) => {
          const zbyva = 9 - h.cisla.filter((x) => x === n).length;
          return `<button type="button" class="klavesnice__tl" data-akce="hra-sudoku-cislo" data-n="${n}" ${zbyva <= 0 ? 'disabled' : ''} aria-label="${n}, zbývá ${Math.max(0, zbyva)}">${n}</button>`;
        })
        .join('')}
    </div>
    <div class="sudoku__nastroje">
      <button type="button" data-akce="hra-sudoku-zpet" ${h.historie.length ? '' : 'disabled'}>Zpět</button>
      <button type="button" data-akce="hra-sudoku-smazat">Smazat</button>
      <button type="button" data-akce="hra-sudoku-tuzka" aria-pressed="${tuzkou}">Tužka</button>
    </div>
    <p class="sudoku__hlaska" role="status">${plno ? 'Skoro. Červená čísla se někde opakují.' : ''}</p>`;
}

export function obrazovkaSudokuHra(uroven) {
  if (!UROVNE[uroven]) return null;
  otevri(uroven);
  // čas z jiného telefonu: hra je hotová i tady
  if (mujCas(h.den, uroven) && !h.hotovo) {
    h.cisla = sudokuDne(h.den, uroven).reseni;
    h.hotovo = true;
    uloz();
  }
  hodiny ??= setInterval(tik, 1000);
  return `
    ${c.horniLista(false, 'hry')}
    <main class="stranka stranka--sudoku">
      <div class="sudoku__hlava">
        <p class="zpet"><a href="#/hry/sudoku">Sudoku</a> / ${UROVNE[uroven].nazev}</p>
        <span class="sudoku__cas">${hodinyHtml(mujCas(h.den, uroven)?.sekund ?? h.sekund)}</span>
      </div>
      <div class="sudoku ${h.hotovo ? 'sudoku--hotovo' : ''}">
        <div data-sudoku="mrizka">${mrizka()}</div>
        <div data-sudoku="ovladani">${ovladani()}</div>
      </div>
    </main>
    ${c.navigace('hry')}`;
}

// překreslí jen mřížku a tlačítka, aby stránka při psaní neposkočila
function prekresli() {
  const m = document.querySelector('[data-sudoku="mrizka"]');
  const o = document.querySelector('[data-sudoku="ovladani"]');
  if (!m || !o) return;
  const vMrizce = m.contains(document.activeElement);
  const tl = o.contains(document.activeElement) && document.activeElement.dataset;
  m.innerHTML = mrizka();
  o.innerHTML = ovladani();
  document.querySelector('.sudoku').classList.toggle('sudoku--hotovo', h.hotovo);
  if (vMrizce) m.querySelector('[aria-current]').focus({ preventScroll: true });
  else if (tl) o.querySelector(`[data-akce="${tl.akce}"]${tl.n ? `[data-n="${tl.n}"]` : ''}`)?.focus({ preventScroll: true });
}

function zapamatuj() {
  h.historie.push({ cisla: [...h.cisla], tuzka: structuredClone(h.tuzka), vyber: h.vyber });
  if (h.historie.length > 200) h.historie.shift();
}

async function zadej(n) {
  const i = h.vyber;
  if (h.hotovo || h.zadani[i]) return;
  if (n && !tuzkou && h.cisla[i] !== n && h.cisla.filter((x) => x === n).length >= 9) return;
  zapamatuj();
  if (!n) {
    h.cisla[i] = 0;
    delete h.tuzka[i];
  } else if (tuzkou) {
    if (h.cisla[i]) h.cisla[i] = 0;
    const p = h.tuzka[i] ?? [];
    h.tuzka[i] = p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort();
  } else {
    // druhé ťuknutí na stejné číslo ho zase smaže
    h.cisla[i] = h.cisla[i] === n ? 0 : n;
    delete h.tuzka[i];
    // číslo zmizí z poznámek v řádku, sloupci a čtverci
    if (h.cisla[i]) for (const j of SOUSEDI[i]) if (h.tuzka[j]) h.tuzka[j] = h.tuzka[j].filter((x) => x !== n);
  }
  // řešení je jen jedno: plná mřížka bez opakování je správně
  if (h.cisla.every(Boolean) && !h.cisla.some((_, k) => kolize(k))) h.hotovo = true;
  uloz();
  prekresli();
  if (h.hotovo) {
    await ulozCas();
    document.querySelector('.sudoku__konec')?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

async function ulozCas() {
  const { den, uroven } = h;
  const { data, error } = await c.sb
    .from('rodina_sudoku')
    .insert({ den, uroven, sekund: Math.min(86400, Math.max(20, h.sekund)), user_id: c.stav.ja.user_id })
    .select()
    .single();
  if (error) {
    c.toast(`Čas se neuložil. ${c.chybaCesky(error)}`, 'chyba');
    return;
  }
  c.stav.sudoku = [data, ...c.stav.sudoku];
  if (h?.den === den && h.uroven === uroven) prekresli();
}

export async function klikSudoku(akce, el) {
  if (!h) return;
  if (akce === 'hra-sudoku-pole') h.vyber = Number(el.dataset.i);
  else if (akce === 'hra-sudoku-cislo') return zadej(Number(el.dataset.n));
  else if (akce === 'hra-sudoku-smazat') return zadej(0);
  else if (akce === 'hra-sudoku-tuzka') tuzkou = !tuzkou;
  else if (akce === 'hra-sudoku-ulozit') {
    el.disabled = true;
    await ulozCas();
  } else if (akce === 'hra-sudoku-zpet') {
    const { cisla, tuzka, vyber } = h.historie.pop() ?? h;
    Object.assign(h, { cisla, tuzka, vyber });
    uloz();
  }
  if (h) prekresli();
}

const SIPKY = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
export function klavesaSudoku(e) {
  if (!h || h.hotovo || !document.querySelector('.sudoku') || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (SIPKY[e.key]) {
    const s = h.vyber % 9;
    const okraj = (e.key === 'ArrowLeft' && s === 0) || (e.key === 'ArrowRight' && s === 8);
    const cil = h.vyber + SIPKY[e.key];
    if (!okraj && cil >= 0 && cil < 81) h.vyber = cil;
    prekresli();
  } else if (/^[1-9]$/.test(e.key)) zadej(Number(e.key));
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') zadej(0);
  else if (e.key.toLowerCase() === 't') {
    tuzkou = !tuzkou;
    prekresli();
  } else return false;
  e.preventDefault();
  return true;
}

/* ---------- žebříček ---------- */

// vyhrává nejrychlejší v úrovni daného dne, pokud ji dali aspoň dva
export function zebricekSudoku() {
  const skupiny = {};
  for (const x of c.stav.sudoku) (skupiny[`${x.den}/${x.uroven}`] ??= []).push(x);
  const souboje = Object.values(skupiny).filter((s) => s.length > 1);
  const vyhrano = (s, id) => Math.min(...s.map((x) => x.sekund)) === s.find((x) => x.user_id === id)?.sekund;
  return c.stav.clenove
    .map((cl) => ({
      jmeno: cl.jmeno,
      ja: cl.user_id === c.stav.ja.user_id,
      hry: c.stav.sudoku.filter((x) => x.user_id === cl.user_id).length,
      vyhry: souboje.filter((s) => vyhrano(s, cl.user_id)).length,
    }))
    .filter((r) => r.hry)
    .sort((a, b) => b.vyhry - a.vyhry || b.hry - a.hry);
}
