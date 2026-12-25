// Hry: Cornhole a šipky (sudoku má vlastní soubor).
// Skóre se vždy počítá z uložených kol, takže jde kdykoli vrátit poslední kolo.
// Hra se ukládá po každém kole a ostatní telefony ji vidí živě.

import { zapojSudoku, zavriSudoku, klikSudoku, klavesaSudoku, zebricekSudoku } from './sudoku.js';

const NB = '\u00A0';
let c; // pomocníci z main.js

export function zapojHry(kontext) {
  c = kontext;
  zapojSudoku(kontext);
}

export const TYMY = [
  { nazev: 'Modří', koho: 'Modré', barva: '#3550F0', inkoust: '#FFFFFF' },
  { nazev: 'Červení', koho: 'Červené', barva: '#D62B26', inkoust: '#FFFFFF' },
  { nazev: 'Zelení', koho: 'Zelené', barva: '#0A7F3F', inkoust: '#FFFFFF' },
  { nazev: 'Žlutí', koho: 'Žluté', barva: '#F2C230', inkoust: '#000000' },
];
const NAZVY = { cornhole: 'Cornhole', sipky: 'Šipky' };

// rozepsané kolo v tomhle telefonu
let vstupHra = null;
let vstupCornhole = [];
let vstupSipky = '';
let vstupHod = []; // šipky aktuálního náhozu: { n, x }
let nasobek = 1;
let rezimSipek = localStorage.getItem('rodina-sipky-rezim') === 'soucet' ? 'soucet' : 'sipky';
function novyVstup(id) {
  vstupHra = id;
  vstupCornhole = TYMY.map(() => ({ deska: 0, dira: 0 }));
  vstupSipky = '';
  vstupHod = [];
  nasobek = 1;
}

/* ---------- výpočty ---------- */

const hodnota = (d) => d.n * d.x;
const popisSipky = (d) => (d.n === 0 ? '0' : d.n === 25 ? (d.x === 2 ? 'Bull' : '25') : `${['', '', 'D', 'T'][d.x]}${d.n}`);

// všechny možné šipky, od nejvyšší
const VSECHNY = [];
for (let n = 20; n >= 1; n--) VSECHNY.push({ n, x: 3 });
VSECHNY.push({ n: 25, x: 2 });
for (let n = 20; n >= 1; n--) VSECHNY.push({ n, x: 2 });
VSECHNY.push({ n: 25, x: 1 });
for (let n = 20; n >= 1; n--) VSECHNY.push({ n, x: 1 });
VSECHNY.sort((a, b) => hodnota(b) - hodnota(a) || b.x - a.x);
// oblíbené doubly na zavření
const DOUBLY = [20, 16, 18, 12, 10, 8, 14, 6, 4, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1, 25].map((n) => ({ n, x: 2 }));

// čím zavřít: nejmíň šipek; na konci oblíbený double, před ním jistá čísla
function nastav(zbytek, sipek) {
  // jednou šipkou: radši single než triple
  if (sipek === 1) {
    if (zbytek <= 20 || zbytek === 25) return [{ n: zbytek, x: 1 }];
    if (zbytek % 3 === 0 && zbytek <= 60) return [{ n: zbytek / 3, x: 3 }];
    if (zbytek % 2 === 0 && zbytek <= 40) return [{ n: zbytek / 2, x: 2 }];
    if (zbytek === 50) return [{ n: 25, x: 2 }];
    return null;
  }
  for (const p of VSECHNY) {
    const v = hodnota(p);
    if (v >= zbytek) continue;
    const dal = nastav(zbytek - v, sipek - 1);
    if (dal) return [p, ...dal];
  }
  return null;
}
export function zavreni(zbyva, sipek, double) {
  if (zbyva <= 0 || zbyva > 180 || sipek < 1) return null;
  for (let pocet = 1; pocet <= sipek; pocet++) {
    if (!double) {
      const cesta = pocet === 1 ? nastav(zbyva, 1) : nastav(zbyva, pocet);
      if (cesta) return cesta.map(popisSipky).join(' ');
      continue;
    }
    for (const d of DOUBLY) {
      const zbytek = zbyva - hodnota(d);
      if (zbytek < 0) continue;
      if (zbytek === 0) {
        if (pocet === 1) return popisSipky(d);
        continue;
      }
      if (pocet === 1) continue;
      const pred = nastav(zbytek, pocet - 1);
      if (pred) return [...pred, d].map(popisSipky).join(' ');
    }
  }
  return null;
}

// cornhole: body za kolo = deska 1, díra 3. Kolo vyhraje tým s nejvíc body
// a připíše si jen náskok před druhým nejlepším (u dvou týmů klasický rozdíl).
export function vyhodnotKolo(b) {
  const poradi = b.map((x, i) => [x, i]).sort((x, y) => y[0] - x[0]);
  const naskok = poradi[0][0] - poradi[1][0];
  return naskok > 0 ? { tym: poradi[0][1], naskok } : { tym: null, naskok: 0 };
}
export function skoreCornhole(hra) {
  const n = hra.nastaveni.tymy.length;
  const body = Array(n).fill(0);
  const kola = hra.kola.map((k) => {
    const b = k.slice(0, n).map((t) => t.deska + 3 * t.dira);
    const { tym, naskok } = vyhodnotKolo(b);
    if (tym !== null) body[tym] += naskok;
    return { b, tym, naskok, stav: [...body] };
  });
  return { body, kola };
}

// vyhrává tým, který dosáhl cíle a má víc než všichni ostatní
function vitezCornhole(hra, body) {
  const { tym, naskok } = vyhodnotKolo(body);
  return tym !== null && naskok > 0 && body[tym] >= hra.nastaveni.cil ? tym : null;
}
const druhyNejlepsi = (body, i) => Math.max(...body.filter((_, j) => j !== i));

// šipky: každý začíná na 301/501, odečítá součet tří šipek, přehození se nepočítá
export function stavSipek(hra) {
  const { hraci, start } = hra.nastaveni;
  const zbyva = hraci.map(() => start);
  const nahozy = hraci.map(() => []);
  let vitez = null;
  for (const k of hra.kola) {
    nahozy[k.hrac].push(k);
    if (!k.bust) zbyva[k.hrac] -= k.body;
    if (zbyva[k.hrac] === 0) vitez = k.hrac;
  }
  const prumer = nahozy.map((n) => (n.length ? Math.round(n.reduce((s, k) => s + (k.bust ? 0 : k.body), 0) / n.length) : null));
  return { zbyva, nahozy, vitez, prumer, naTahu: hra.kola.length % hraci.length };
}

function vysledek(hra, kola) {
  const h = { ...hra, kola };
  let vitezIndex = null;
  let vitez = null;
  let vitezove = [];
  if (hra.hra === 'cornhole') {
    vitezIndex = vitezCornhole(hra, skoreCornhole(h).body);
    if (vitezIndex !== null) {
      const t = hra.nastaveni.tymy[vitezIndex];
      vitez = t.nazev;
      vitezove = t.hraci.filter((x) => x.id).map((x) => x.id);
    }
  } else {
    vitezIndex = stavSipek(h).vitez;
    if (vitezIndex !== null) {
      const x = hra.nastaveni.hraci[vitezIndex];
      vitez = x.jmeno;
      vitezove = x.id ? [x.id] : [];
    }
  }
  return vitezIndex === null
    ? { kola, stav: 'probiha', vitez: null, vitezove: [], dokonceno: null }
    : { kola, stav: 'hotovo', vitez, vitezove, dokonceno: new Date().toISOString() };
}

async function ulozKola(hra, kola) {
  const puvodni = { ...hra };
  const zmena = vysledek(hra, kola);
  Object.assign(hra, zmena);
  c.render();
  const { error } = await c.sb.from('rodina_hry').update(zmena).eq('id', hra.id);
  if (error) {
    Object.assign(hra, puvodni);
    c.render();
    c.toast(`Kolo se neuložilo. ${c.chybaCesky(error)}`, 'chyba');
    return false;
  }
  if (zmena.stav === 'hotovo' && puvodni.stav !== 'hotovo') {
    c.toast(hra.hra === 'cornhole' ? `Vyhráli ${zmena.vitez}!` : `Vyhrává ${zmena.vitez}!`);
  }
  return true;
}

/* ---------- šablony ---------- */

const jmena = (hraci) => hraci.map((h) => c.esc(h.jmeno)).join(', ');

function popisHry(hra) {
  if (hra.hra === 'cornhole') {
    const { body } = skoreCornhole(hra);
    const tymy = hra.nastaveni.tymy;
    if (tymy.length === 2) return `${c.esc(tymy[0].nazev)} <b>${body[0]}${NB}:${NB}${body[1]}</b> ${c.esc(tymy[1].nazev)}`;
    return tymy.map((t, i) => `${c.esc(t.nazev)}${NB}<b>${body[i]}</b>`).join(', ');
  }
  const s = stavSipek(hra);
  return hra.nastaveni.hraci
    .map((h, i) => `${c.esc(h.jmeno)}${NB}<b>${s.zbyva[i]}</b>`)
    .join(', ');
}

function radekHry(hra) {
  const kdy = new Date(hra.dokonceno ?? hra.vytvoreno);
  return `
    <li class="hra-radek">
      <a href="#/hry/hra/${hra.id}">
        <span class="hra-radek__hra">${NAZVY[hra.hra]}${hra.hra === 'sipky' ? ` ${hra.nastaveni.start}` : ''}</span>
        <span class="hra-radek__stav">${
          hra.stav === 'hotovo'
            ? `${hra.hra === 'cornhole' ? 'Vyhráli' : 'Vyhrál(a)'} <b>${c.esc(hra.vitez)}</b>`
            : popisHry(hra)
        }</span>
        <span class="hra-radek__kdy">${c.datumKratce(kdy)}</span>
      </a>
    </li>`;
}

// žebříček zvlášť pro každou hru: odehrané hry, výhry a úspěšnost,
// u šipek navíc průměr na nához. Počítají se jen dohrané hry a jen lidé s účtem.
function hralClen(h, id) {
  return h.hra === 'cornhole'
    ? h.nastaveni.tymy.some((t) => t.hraci.some((x) => x.id === id))
    : h.nastaveni.hraci.some((x) => x.id === id);
}
function prumerSipek(hry, id) {
  let body = 0;
  let nahozu = 0;
  for (const h of hry) {
    const i = h.nastaveni.hraci.findIndex((x) => x.id === id);
    if (i < 0) continue;
    for (const k of h.kola) {
      if (k.hrac !== i) continue;
      nahozu += 1;
      if (!k.bust) body += k.body;
    }
  }
  return nahozu ? Math.round(body / nahozu) : null;
}
function tabulkaHry(druh) {
  const hotove = c.stav.hry.filter((h) => h.stav === 'hotovo' && h.hra === druh);
  const radky = c.stav.clenove
    .map((clen) => {
      const moje = hotove.filter((h) => hralClen(h, clen.user_id));
      const vyhry = moje.filter((h) => h.vitezove.includes(clen.user_id)).length;
      return {
        jmeno: clen.jmeno,
        ja: clen.user_id === c.stav.ja.user_id,
        hry: moje.length,
        vyhry,
        procenta: moje.length ? Math.round((vyhry / moje.length) * 100) : 0,
        prumer: druh === 'sipky' ? prumerSipek(moje, clen.user_id) : null,
      };
    })
    .filter((r) => r.hry)
    // víc výher je výš, při shodě lepší úspěšnost, pak méně odehraných her
    .sort((a, b) => b.vyhry - a.vyhry || b.procenta - a.procenta || a.hry - b.hry);
  const nadpis = `<h3 class="zebricek__hra">${NAZVY[druh]}</h3>`;
  if (!radky.length) return `${nadpis}<p class="prazdno">Zatím žádná dohraná hra.</p>`;
  const sipky = druh === 'sipky';
  return `
    ${nadpis}
    <table class="zebricek">
      <thead><tr>
        <th scope="col">Kdo</th><th scope="col">Her</th><th scope="col">Výher</th><th scope="col">Úspěšnost</th>${
          sipky ? '<th scope="col"><abbr title="Průměr bodů na jeden nához (3 šipky)">Průměr</abbr></th>' : ''
        }
      </tr></thead>
      <tbody>
        ${radky
          .map(
            (r, i) => `<tr${r.ja ? ' class="ja"' : ''}>
          <th scope="row"><span class="zebricek__poradi">${i + 1}.</span> <span class="zebricek__jmeno">${c.esc(r.jmeno)}</span></th>
          <td class="zebricek__vedlejsi">${r.hry}</td><td>${r.vyhry}</td><td class="zebricek__vedlejsi">${r.procenta}${NB}%</td>${
            sipky ? `<td class="zebricek__vedlejsi">${r.prumer ?? '–'}</td>` : ''
          }
        </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function tabulkaSudoku() {
  const radky = zebricekSudoku();
  if (!radky.length) return '';
  return `
    <h3 class="zebricek__hra">Sudoku</h3>
    <table class="zebricek">
      <thead><tr><th scope="col">Kdo</th><th scope="col">Vyřešeno</th><th scope="col">Nejrychlejší</th></tr></thead>
      <tbody>
        ${radky
          .map(
            (r, i) => `<tr${r.ja ? ' class="ja"' : ''}>
          <th scope="row"><span class="zebricek__poradi">${i + 1}.</span> <span class="zebricek__jmeno">${c.esc(r.jmeno)}</span></th>
          <td class="zebricek__vedlejsi">${r.hry}</td><td>${r.vyhry}×</td>
        </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function zebricek() {
  if (!c.stav.hry.some((h) => h.stav === 'hotovo') && !c.stav.sudoku.length) return `<p class="prazdno">Až dohrajete první hru, uvidíte tady, kdo vyhrává nejčastěji.</p>`;
  return `${tabulkaHry('cornhole')}${tabulkaHry('sipky')}${tabulkaSudoku()}
    <p class="drobne">Počítají se dohrané hry. Hosté bez účtu se nepočítají.</p>`;
}

// poslední hry jsou sbalené; když je někdo otevře, zůstanou otevřené i po překreslení
let posledniOtevrene = false;
document.addEventListener(
  'toggle',
  (e) => {
    if (e.target.matches?.('[data-posledni]') && e.target.isConnected) posledniOtevrene = e.target.open;
  },
  true,
);

export function obrazovkaHry() {
  zavriSudoku();
  const rozehrane = c.stav.hry.filter((h) => h.stav === 'probiha');
  const hotove = c.stav.hry.filter((h) => h.stav === 'hotovo').slice(0, 10);
  return `
    ${c.horniLista(false, 'hry')}
    <main class="stranka stranka--dvesloupce">
      <div class="sekce--hlavni">
        <h1 class="nadpis nadpis--velky">Hry</h1>
        ${
          rozehrane.length
            ? `<section class="sekce sekce--prvni rozehrane">
                <h2 class="nadpis">Rozehrané</h2>
                <ul class="hry-seznam">${rozehrane.map(radekHry).join('')}</ul>
              </section>`
            : ''
        }
        <div class="hry">
          <a class="hra" href="#/hry/cornhole">
            <span class="hra__nazev">Cornhole</span>
            <span class="hra__popis">Dva až čtyři týmy, pytlíky na desku a&nbsp;do díry.</span>
            <span class="hra__start">Nová hra</span>
          </a>
          <a class="hra" href="#/hry/sipky">
            <span class="hra__nazev">Šipky</span>
            <span class="hra__popis">301, 501 nebo 701, každý sám za sebe.</span>
            <span class="hra__start">Nová hra</span>
          </a>
          <a class="hra" href="#/hry/sudoku">
            <span class="hra__nazev">Sudoku</span>
            <span class="hra__popis">Každý den nové, pro celou rodinu stejné.</span>
            <span class="hra__start">Dnešní sudoku</span>
          </a>
        </div>
      </div>
      <section class="sekce bok">
        <h2 class="nadpis">Žebříček</h2>
        ${zebricek()}
        ${
          hotove.length
            ? `<details class="posledni" data-posledni${posledniOtevrene ? ' open' : ''}>
                <summary><h2 class="nadpis">Poslední hry</h2></summary>
                <ul class="hry-seznam">${hotove.map(radekHry).join('')}</ul>
              </details>`
            : ''
        }
      </section>
    </main>
    ${c.navigace('hry')}`;
}

export function obrazovkaNovaHra(druh) {
  const clenove = c.stav.clenove;
  const chyba = c.stav.chyba ? `<p class="chyba" role="alert">${c.esc(c.stav.chyba)}</p>` : '';
  if (druh === 'cornhole') {
    return `
      ${c.horniLista(false, 'hry')}
      <main class="stranka stranka--formular">
        <h1 class="nadpis nadpis--velky">Cornhole</h1>
        <form class="formular" data-form="nova-hra" data-hra="cornhole">
          <fieldset class="pole">
            <legend>Počet týmů</legend>
            <span class="prepinac prepinac--pocet" role="radiogroup">
              ${[2, 3, 4]
                .map((n) => `<label><input type="radio" name="pocet" value="${n}" ${n === 2 ? 'checked' : ''} /><span>${n}</span></label>`)
                .join('')}
            </span>
          </fieldset>
          <fieldset class="pole">
            <legend>Kdo hraje za koho</legend>
            <ul class="volba-tymu">
              ${clenove
                .map(
                  (cl) => `
                <li class="volba-tymu__radek">
                  <span class="volba-tymu__jmeno">${c.esc(cl.jmeno)}</span>
                  <span class="prepinac" role="radiogroup" aria-label="Tým pro ${c.esc(cl.jmeno)}">
                    <label class="prepinac__nic"><input type="radio" name="tym-${cl.user_id}" value="" checked /><span>Nehraje</span></label>
                    ${TYMY.map(
                      (t, i) =>
                        `<label class="tym-${i}" style="--pozadi:${t.barva};--inkoust:${t.inkoust}"><input type="radio" name="tym-${cl.user_id}" value="${i}" /><span>${t.nazev}</span></label>`
                    ).join('')}
                  </span>
                </li>`
                )
                .join('')}
            </ul>
          </fieldset>
          <div class="pole-radek pole-radek--pul">
            ${TYMY.map(
              (t, i) =>
                `<label class="pole tym-${i}"><span>Hosté za ${t.koho}</span><input name="hoste-${i}" maxlength="120" placeholder="jména, čárkou" autocomplete="off" /></label>`
            ).join('')}
          </div>
          <label class="pole pole--cil">
            <span>Hraje se do (bodů)</span>
            <input name="cil" type="number" inputmode="numeric" min="1" max="999" step="1" value="21" required />
          </label>
          ${chyba}
          <div class="formular__tlacitka">
            <button class="tl tl--plne" type="submit">Začít hru</button>
            <a class="tl tl--obrys" href="#/hry">Zpět</a>
          </div>
        </form>
      </main>
      ${c.navigace('hry')}`;
  }
  return `
    ${c.horniLista(false, 'hry')}
    <main class="stranka stranka--formular">
      <h1 class="nadpis nadpis--velky">Šipky</h1>
      <form class="formular" data-form="nova-hra" data-hra="sipky">
        <fieldset class="pole">
          <legend>Kdo hraje</legend>
          <div class="zaskrtavatka">
            ${clenove
              .map((cl) => `<label class="zaskrt"><input type="checkbox" name="hrac" value="${cl.user_id}" /> ${c.esc(cl.jmeno)}</label>`)
              .join('')}
          </div>
        </fieldset>
        <label class="pole"><span>Hosté</span><input name="hoste" maxlength="160" placeholder="jména, čárkou" autocomplete="off" /></label>
        <fieldset class="pole">
          <legend>Začíná se od</legend>
          <div class="volba">
            <label class="volba__moznost"><input type="radio" name="start" value="301" checked /> 301</label>
            <label class="volba__moznost"><input type="radio" name="start" value="501" /> 501</label>
            <label class="volba__moznost"><input type="radio" name="start" value="701" /> 701</label>
          </div>
        </fieldset>
        <label class="zaskrt zaskrt--s-popisem">
          <input type="checkbox" name="double" />
          <span>Zavírat doublem <small>Poslední šipka musí trefit double nebo bull. Pro začátečníky nechat vypnuté.</small></span>
        </label>
        <p class="drobne">Pořadí hráčů se náhodně zamíchá.</p>
        ${chyba}
        <div class="formular__tlacitka">
          <button class="tl tl--plne" type="submit">Začít hru</button>
          <a class="tl tl--obrys" href="#/hry">Zpět</a>
        </div>
      </form>
    </main>
    ${c.navigace('hry')}`;
}

export function obrazovkaHra(id) {
  const hra = c.stav.hry.find((h) => h.id === id);
  if (!hra) return null;
  if (vstupHra !== id) novyVstup(id);
  const muzeMazat = hra.vytvoril === c.stav.ja.user_id || c.jeSpravce();
  const telo = hra.hra === 'cornhole' ? hraCornhole(hra) : hraSipky(hra);
  return `
    ${c.horniLista(false, 'hry')}
    <main class="stranka stranka--hra">
      <p class="zpet"><a href="#/hry">Hry</a> / ${NAZVY[hra.hra]}${hra.hra === 'sipky' ? ` ${hra.nastaveni.start}` : ''}</p>
      ${telo}
      <section class="sekce sekce--nebezpeci">
        ${muzeMazat ? `<button type="button" class="tl-text" data-akce="hra-smazat" data-id="${hra.id}">Smazat hru</button>` : ''}
        <p class="drobne">Hru založil(a) ${c.esc(c.jmeno(hra.vytvoril))} ${c.datumKratce(new Date(hra.vytvoreno))} Zapisovat může kdokoli z${NB}rodiny.</p>
      </section>
    </main>
    ${c.navigace('hry')}`;
}

function koncovka(hra, text) {
  return `
    <section class="vitez">
      <p class="vitez__text">${text}</p>
      <div class="sekce--akce">
        <button type="button" class="tl tl--plne" data-akce="hra-odveta" data-id="${hra.id}">Odveta</button>
        <a class="tl tl--obrys" href="#/hry">Zpět na hry</a>
        <button type="button" class="tl tl--obrys" data-akce="hra-zpet" data-id="${hra.id}">Vrátit poslední kolo</button>
      </div>
    </section>`;
}

function hraCornhole(hra) {
  const { body, kola } = skoreCornhole(hra);
  const { tymy, cil } = hra.nastaveni;
  const hotovo = hra.stav === 'hotovo';
  const vitezIndex = hotovo ? vitezCornhole(hra, body) : null;
  const v = vstupCornhole;
  const bodyKola = tymy.map((_, i) => v[i].deska + 3 * v[i].dira);
  const kolo = vyhodnotKolo(bodyKola);
  const pocitadlo = (tym, co, popis) => {
    const hodnota = v[tym][co];
    const plno = v[tym].deska + v[tym].dira >= 4;
    return `
      <div class="pocitadlo">
        <span class="pocitadlo__popis">${popis}</span>
        <button type="button" class="pocitadlo__tl" data-akce="hra-krok" data-tym="${tym}" data-co="${co}" data-o="-1" ${hodnota === 0 ? 'disabled' : ''} aria-label="${popis}: o${NB}jeden méně">−</button>
        <output class="pocitadlo__hodnota" aria-live="polite">${hodnota}</output>
        <button type="button" class="pocitadlo__tl" data-akce="hra-krok" data-tym="${tym}" data-co="${co}" data-o="1" ${plno ? 'disabled' : ''} aria-label="${popis}: o${NB}jeden víc">+</button>
      </div>`;
  };
  return `
    <section class="skore" style="--tymu:${tymy.length}">
      ${tymy
        .map(
          (t, i) => `
        <div class="skore__tym ${vitezIndex === i ? 'skore__tym--vitez' : ''}" style="--pozadi:${TYMY[i].barva};--inkoust:${TYMY[i].inkoust}">
          <p class="skore__nazev">${c.esc(t.nazev)}</p>
          <p class="skore__body">${body[i]}</p>
          <p class="skore__hraci">${jmena(t.hraci)}</p>
        </div>`
        )
        .join('')}
    </section>
    <p class="skore__info">Hraje se do ${cil}. ${hotovo ? `Odehráno ${kola.length} ${c.sklon(kola.length, 'kolo', 'kola', 'kol')}.` : `Kolo ${kola.length + 1}.`}</p>
    ${
      hotovo
        ? koncovka(hra, `Vyhráli <b>${c.esc(tymy[vitezIndex].nazev)}</b> ${body[vitezIndex]}${NB}:${NB}${druhyNejlepsi(body, vitezIndex)}`)
        : `
    <section class="kolo">
      <div class="kolo__tymy" style="--tymu:${tymy.length}">
        ${tymy
          .map(
            (t, i) => `
          <div class="kolo__tym" style="--pozadi:${TYMY[i].barva};--inkoust:${TYMY[i].inkoust}">
            <p class="kolo__nazev">${c.esc(t.nazev)}</p>
            ${pocitadlo(i, 'deska', 'Na desce')}
            ${pocitadlo(i, 'dira', 'V\u00a0díře')}
            <p class="kolo__body">${bodyKola[i]} ${c.sklon(bodyKola[i], 'bod', 'body', 'bodů')}</p>
          </div>`
          )
          .join('')}
      </div>
      <p class="kolo__vysledek">${
        kolo.tym === null
          ? 'Kolo nastejno, nikdo nic nezíská.'
          : `Kolo pro ${c.esc(TYMY[kolo.tym].koho)}: <b>+${kolo.naskok}</b>`
      }</p>
      <button type="button" class="tl tl--plne tl--siroke" data-akce="hra-zapsat-kolo" data-id="${hra.id}">Zapsat kolo</button>
    </section>`
    }
    ${
      kola.length
        ? `<section class="sekce">
        <div class="sekce__hlava">
          <h2 class="nadpis">Kola</h2>
          ${hotovo ? '' : `<button type="button" class="tl tl--obrys" data-akce="hra-zpet" data-id="${hra.id}">Vrátit poslední</button>`}
        </div>
        <ol class="kola" reversed>
          ${kola
            .map(
              (k, i) => `<li>
            <span class="kola__cislo">${i + 1}.</span>
            <span class="kola__body">${k.b.join(`${NB}:${NB}`)}</span>
            <span class="kola__pro">${k.tym === null ? 'nastejno' : `${c.esc(tymy[k.tym].nazev)} +${k.naskok}`}</span>
            <span class="kola__stav">${k.stav.join(`${NB}:${NB}`)}</span>
          </li>`
            )
            .reverse()
            .join('')}
        </ol>
      </section>`
        : ''
    }`;
}

function hraSipky(hra) {
  const s = stavSipek(hra);
  const { hraci, double } = hra.nastaveni;
  const hotovo = hra.stav === 'hotovo';
  const naTahu = s.naTahu;
  const soucetHodu = vstupHod.reduce((x, d) => x + hodnota(d), 0);
  const zbyvaTed = s.zbyva[naTahu] - (rezimSipek === 'sipky' ? soucetHodu : 0);
  const rada = hotovo ? null : zavreni(zbyvaTed, rezimSipek === 'sipky' ? 3 - vstupHod.length : 3, double);
  return `
    <ol class="hraci">
      ${hraci
        .map((h, i) => {
          const posledni = s.nahozy[i][s.nahozy[i].length - 1];
          const trida = hotovo ? (s.vitez === i ? 'hrac--vitez' : '') : naTahu === i ? 'hrac--natahu' : '';
          const naposled = posledni
            ? posledni.bust
              ? `přehodil(a)${posledni.sipky ? ` (${posledni.sipky.join(' ')})` : ''}`
              : `${posledni.body}${posledni.sipky ? ` (${posledni.sipky.join(' ')})` : ''}`
            : '';
          return `
        <li class="hrac ${trida}">
          <span class="hrac__jmeno">${c.esc(h.jmeno)}</span>
          <span class="hrac__zbyva">${!hotovo && naTahu === i ? zbyvaTed : s.zbyva[i]}</span>
          <span class="hrac__info">${posledni ? `naposled ${naposled}, průměr ${s.prumer[i]}` : 'zatím neházel(a)'}</span>
        </li>`;
        })
        .join('')}
    </ol>
    <p class="skore__info">${hra.nastaveni.start}, ${double ? 'zavírá se doublem' : 'zavírá se čímkoli'}. ${
      hotovo ? `Odehráno ${Math.ceil(hra.kola.length / hraci.length)} kol.` : `Kolo ${Math.floor(hra.kola.length / hraci.length) + 1}.`
    }</p>
    ${
      hotovo
        ? koncovka(hra, `Vyhrává <b>${c.esc(hraci[s.vitez].jmeno)}</b>`)
        : `
    <section class="zadani">
      <div class="zadani__hlava">
        <p class="zadani__kdo">Hází <b>${c.esc(hraci[naTahu].jmeno)}</b></p>
        <div class="prepinac prepinac--maly" role="radiogroup" aria-label="Jak zapisovat">
          <button type="button" role="radio" aria-checked="${rezimSipek === 'sipky'}" data-akce="hra-rezim" data-rezim="sipky">Po šipkách</button>
          <button type="button" role="radio" aria-checked="${rezimSipek === 'soucet'}" data-akce="hra-rezim" data-rezim="soucet">Součet</button>
        </div>
      </div>
      ${rada ? `<p class="zadani__rada">Zavřeš: <b>${rada}</b></p>` : ''}
      ${rezimSipek === 'sipky' ? zadaniPoSipkach(hra) : zadaniSouctem(hra)}
      ${hra.kola.length ? `<button type="button" class="tl-text" data-akce="hra-zpet" data-id="${hra.id}">Vrátit poslední nához</button>` : ''}
    </section>`
    }`;
}

function zadaniPoSipkach(hra) {
  const sloty = [0, 1, 2]
    .map((i) => {
      const d = vstupHod[i];
      return `<span class="sipka ${d ? 'sipka--hozena' : ''} ${i === vstupHod.length ? 'sipka--ted' : ''}">${d ? popisSipky(d) : `${i + 1}.`}</span>`;
    })
    .join('');
  const tlNasobek = (x, text) =>
    `<button type="button" class="nasobek" data-akce="hra-nasobek" data-x="${x}" aria-pressed="${nasobek === x}">${text}</button>`;
  return `
    <div class="sipky-vstup" aria-live="polite">${sloty}</div>
    <div class="nasobky">
      ${tlNasobek(1, 'Single')}${tlNasobek(2, 'Double')}${tlNasobek(3, 'Triple')}
    </div>
    <div class="terc">
      ${Array.from({ length: 20 }, (_, i) => i + 1)
        .map((n) => `<button type="button" class="terc__tl" data-akce="hra-sipka" data-n="${n}" data-id="${hra.id}">${n}</button>`)
        .join('')}
      <button type="button" class="terc__tl terc__tl--siroke" data-akce="hra-sipka" data-n="25" data-id="${hra.id}" ${nasobek === 3 ? 'disabled' : ''}>${
        nasobek === 2 ? 'Bull 50' : 'Bull 25'
      }</button>
      <button type="button" class="terc__tl terc__tl--siroke" data-akce="hra-sipka" data-n="0" data-id="${hra.id}">Mimo</button>
      <button type="button" class="terc__tl" data-akce="hra-zpet-sipka" ${vstupHod.length ? '' : 'disabled'} aria-label="Smazat poslední šipku">⌫</button>
    </div>
    ${
      vstupHod.length
        ? `<button type="button" class="tl tl--plne tl--siroke" data-akce="hra-zapsat-sipky" data-id="${hra.id}">Zapsat ${vstupHod.length} ${c.sklon(vstupHod.length, 'šipku', 'šipky', 'šipek')}</button>`
        : '<p class="zadani__napoveda">Po třetí šipce se nához zapíše sám.</p>'
    }`;
}

function zadaniSouctem(hra) {
  return `
      <output class="zadani__cislo ${vstupSipky ? '' : 'zadani__cislo--prazdne'}" aria-live="polite">${vstupSipky || '0'}</output>
      <p class="zadani__napoveda">Součet všech tří šipek</p>
      <div class="klavesnice">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map((n) => `<button type="button" class="klavesnice__tl" data-akce="hra-cislo" data-n="${n}">${n}</button>`)
          .join('')}
        <button type="button" class="klavesnice__tl klavesnice__tl--mensi" data-akce="hra-smazat-cislo" aria-label="Smazat číslici">⌫</button>
        <button type="button" class="klavesnice__tl" data-akce="hra-cislo" data-n="0">0</button>
        <button type="button" class="klavesnice__tl klavesnice__tl--zapsat" data-akce="hra-zapsat-hod" data-id="${hra.id}">Zapsat</button>
      </div>`;
}

/* ---------- akce ---------- */

export async function klikHry(akce, el) {
  if (akce.startsWith('hra-sudoku-')) return klikSudoku(akce, el);
  const hra = c.stav.hry.find((h) => h.id === (el.dataset.id ?? vstupHra));

  if (akce === 'hra-krok') {
    const t = vstupCornhole[Number(el.dataset.tym)];
    const co = el.dataset.co;
    const nove = t[co] + Number(el.dataset.o);
    if (nove < 0 || (Number(el.dataset.o) > 0 && t.deska + t.dira >= 4)) return;
    t[co] = nove;
    c.render();
    return;
  }

  if (akce === 'hra-zapsat-kolo' && hra) {
    const kolo = vstupCornhole.slice(0, hra.nastaveni.tymy.length).map((t) => ({ ...t }));
    novyVstup(hra.id);
    await ulozKola(hra, [...hra.kola, kolo]);
    return;
  }

  if (akce === 'hra-rezim') {
    rezimSipek = el.dataset.rezim;
    localStorage.setItem('rodina-sipky-rezim', rezimSipek);
    vstupHod = [];
    vstupSipky = '';
    c.render();
    return;
  }
  if (akce === 'hra-nasobek') {
    nasobek = Number(el.dataset.x);
    c.render();
    return;
  }
  if (akce === 'hra-sipka' && hra) {
    await hodSipkou(hra, Number(el.dataset.n));
    return;
  }
  if (akce === 'hra-zpet-sipka') {
    vstupHod.pop();
    c.render();
    return;
  }
  if (akce === 'hra-zapsat-sipky' && hra) {
    await zapsatSipky(hra, false);
    return;
  }

  if (akce === 'hra-cislo') {
    zadejCislici(el.dataset.n);
    return;
  }
  if (akce === 'hra-smazat-cislo') {
    vstupSipky = vstupSipky.slice(0, -1);
    c.render();
    return;
  }
  if (akce === 'hra-zapsat-hod' && hra) {
    await zapsatHod(hra);
    return;
  }

  if (akce === 'hra-zpet' && hra) {
    if (!hra.kola.length) return;
    novyVstup(hra.id);
    await ulozKola(hra, hra.kola.slice(0, -1));
    return;
  }

  if (akce === 'hra-odveta' && hra) {
    let nastaveni = hra.nastaveni;
    // v šipkách začíná příště další hráč
    if (hra.hra === 'sipky') nastaveni = { ...nastaveni, hraci: [...nastaveni.hraci.slice(1), nastaveni.hraci[0]] };
    const { data, error } = await c.sb
      .from('rodina_hry')
      .insert({ hra: hra.hra, nastaveni, vytvoril: c.stav.ja.user_id })
      .select()
      .single();
    if (error) return c.toast(c.chybaCesky(error), 'chyba');
    c.stav.hry = [data, ...c.stav.hry];
    location.hash = `#/hry/hra/${data.id}`;
    return;
  }

  if (akce === 'hra-smazat' && hra) {
    if (!confirm('Smazat tuhle hru? Zmizí i z žebříčku.')) return;
    const { error } = await c.sb.from('rodina_hry').delete().eq('id', hra.id);
    if (error) return c.toast(c.chybaCesky(error), 'chyba');
    c.stav.hry = c.stav.hry.filter((h) => h !== hra);
    location.hash = '#/hry';
    c.toast('Hra smazaná.');
  }
}

function zadejCislici(n) {
  const nove = (vstupSipky + n).replace(/^0+(?=\d)/, '');
  if (nove.length > 3 || Number(nove) > 180) {
    c.toast('Tři šipky dají nejvíc 180.', 'chyba');
    return;
  }
  vstupSipky = nove;
  c.render();
}

async function hodSipkou(hra, n) {
  const x = n === 0 ? 1 : n === 25 ? Math.min(nasobek, 2) : nasobek;
  vstupHod.push({ n, x });
  nasobek = 1;
  const s = stavSipek(hra);
  const zbyva = s.zbyva[s.naTahu] - vstupHod.reduce((a, d) => a + hodnota(d), 0);
  const posledni = vstupHod[vstupHod.length - 1];
  const double = hra.nastaveni.double;
  const bust = zbyva < 0 || (double && zbyva === 1) || (double && zbyva === 0 && posledni.x !== 2);
  if (bust || zbyva === 0 || vstupHod.length === 3) await zapsatSipky(hra, bust);
  else c.render();
}

async function zapsatSipky(hra, bust) {
  const s = stavSipek(hra);
  const hrac = s.naTahu;
  const sipky = vstupHod.map(popisSipky);
  const body = vstupHod.reduce((a, d) => a + hodnota(d), 0);
  vstupHod = [];
  nasobek = 1;
  const ok = await ulozKola(hra, [...hra.kola, { hrac, body, bust, sipky }]);
  if (ok && bust) c.toast(`Přehozeno, ${hra.nastaveni.hraci[hrac].jmeno} zůstává na ${s.zbyva[hrac]}.`);
}

async function zapsatHod(hra) {
  const s = stavSipek(hra);
  const hrac = s.naTahu;
  const body = Number(vstupSipky || 0);
  const zbyva = s.zbyva[hrac] - body;
  let bust = zbyva < 0;
  if (hra.nastaveni.double && !bust) {
    if (zbyva === 1) bust = true;
    if (zbyva === 0 && !confirm('Trefila poslední šipka double?')) bust = true;
  }
  vstupSipky = '';
  const ok = await ulozKola(hra, [...hra.kola, { hrac, body, bust }]);
  if (ok && bust) c.toast(`Přehozeno, ${hra.nastaveni.hraci[hrac].jmeno} zůstává na ${s.zbyva[hrac]}.`);
}

// na počítači jde psát čísla z klávesnice
export function klavesaHry(e) {
  if (klavesaSudoku(e)) return true;
  if (!document.querySelector('.zadani__cislo') || e.target.closest('input, textarea')) return false;
  if (/^\d$/.test(e.key)) zadejCislici(e.key);
  else if (e.key === 'Backspace') {
    vstupSipky = vstupSipky.slice(0, -1);
    c.render();
  } else if (e.key === 'Enter') {
    const hra = c.stav.hry.find((h) => h.id === vstupHra);
    if (hra) zapsatHod(hra);
  } else return false;
  e.preventDefault();
  return true;
}

export async function odeslatHru(form, d) {
  const druh = form.dataset.hra;
  const hoste = (text) =>
    (text ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 8)
      .map((jmeno) => ({ id: null, jmeno: jmeno.slice(0, 30) }));
  let nastaveni;
  if (druh === 'cornhole') {
    const pocet = Math.min(TYMY.length, Math.max(2, Number(d.pocet) || 2));
    const tymy = TYMY.slice(0, pocet).map((t, i) => ({
      nazev: t.nazev,
      hraci: [
        ...c.stav.clenove.filter((cl) => d[`tym-${cl.user_id}`] === String(i)).map((cl) => ({ id: cl.user_id, jmeno: cl.jmeno })),
        ...hoste(d[`hoste-${i}`]),
      ],
    }));
    if (tymy.some((t) => !t.hraci.length)) throw new Error('Každý tým potřebuje aspoň jednoho hráče.');
    const cil = Math.round(Number(d.cil));
    if (!(cil >= 1 && cil <= 999)) throw new Error('Napiš, do kolika bodů se hraje (1 až 999).');
    nastaveni = { tymy, cil };
  } else {
    const vybrani = new FormData(form).getAll('hrac');
    const hraci = [
      ...c.stav.clenove.filter((cl) => vybrani.includes(cl.user_id)).map((cl) => ({ id: cl.user_id, jmeno: cl.jmeno })),
      ...hoste(d.hoste),
    ];
    if (!hraci.length) throw new Error('Vyber aspoň jednoho hráče.');
    for (let i = hraci.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [hraci[i], hraci[j]] = [hraci[j], hraci[i]];
    }
    nastaveni = { hraci, start: [301, 501, 701].includes(Number(d.start)) ? Number(d.start) : 301, double: d.double === 'on' };
  }
  const { data, error } = await c.sb
    .from('rodina_hry')
    .insert({ hra: druh, nastaveni, vytvoril: c.stav.ja.user_id })
    .select()
    .single();
  if (error) throw error;
  c.stav.hry = [data, ...c.stav.hry];
  location.hash = `#/hry/hra/${data.id}`;
}

/* ---------- živé skóre ---------- */

let kanal = null;
let kanalHra = null;
export function hlidejHru(id) {
  if (id === kanalHra) return;
  if (kanal) c.sb.removeChannel(kanal);
  kanal = null;
  kanalHra = id;
  if (!id) return;
  kanal = c.sb
    .channel(`rodina-hra-${id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rodina_hry', filter: `id=eq.${id}` }, (zmena) => {
      const hra = c.stav.hry.find((h) => h.id === id);
      if (!hra || JSON.stringify(hra.kola) === JSON.stringify(zmena.new.kola)) return;
      Object.assign(hra, zmena.new);
      c.render();
    })
    .subscribe();
}
