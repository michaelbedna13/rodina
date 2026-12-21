// Hry: Cornhole a šipky.
// Skóre se vždy počítá z uložených kol, takže jde kdykoli vrátit poslední kolo.
// Hra se ukládá po každém kole a ostatní telefony ji vidí živě.

const NB = '\u00A0';
let c; // pomocníci z main.js

export function zapojHry(kontext) {
  c = kontext;
}

export const TYMY = [
  { nazev: 'Modří', koho: 'Modré', barva: '#3550F0', inkoust: '#FFFFFF' },
  { nazev: 'Červení', koho: 'Červené', barva: '#D62B26', inkoust: '#FFFFFF' },
];
const NAZVY = { cornhole: 'Cornhole', sipky: 'Šipky' };

// rozepsané kolo v tomhle telefonu
let vstupHra = null;
let vstupCornhole = [];
let vstupSipky = '';
function novyVstup(id) {
  vstupHra = id;
  vstupCornhole = [
    { deska: 0, dira: 0 },
    { deska: 0, dira: 0 },
  ];
  vstupSipky = '';
}

/* ---------- výpočty ---------- */

// cornhole: body za kolo = deska 1, díra 3; tým s víc body dostane jen rozdíl
export function skoreCornhole(hra) {
  const body = [0, 0];
  const kola = hra.kola.map((k) => {
    const b = k.map((t) => t.deska + 3 * t.dira);
    const rozdil = b[0] - b[1];
    if (rozdil > 0) body[0] += rozdil;
    else body[1] -= rozdil;
    return { b, rozdil, stav: [...body] };
  });
  return { body, kola };
}

function vitezCornhole(hra, body) {
  if (Math.max(...body) >= hra.nastaveni.cil && body[0] !== body[1]) return body[0] > body[1] ? 0 : 1;
  return null;
}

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
    const [a, b] = hra.nastaveni.tymy;
    return `${c.esc(a.nazev)} <b>${body[0]}${NB}:${NB}${body[1]}</b> ${c.esc(b.nazev)}`;
  }
  const s = stavSipek(hra);
  return `${hra.nastaveni.start}: ${hra.nastaveni.hraci
    .map((h, i) => `${c.esc(h.jmeno)}${NB}<b>${s.zbyva[i]}</b>`)
    .join(', ')}`;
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

function zebricek() {
  const hotove = c.stav.hry.filter((h) => h.stav === 'hotovo');
  const radky = c.stav.clenove
    .map((clen) => {
      const hral = (h) =>
        h.hra === 'cornhole'
          ? h.nastaveni.tymy.some((t) => t.hraci.some((x) => x.id === clen.user_id))
          : h.nastaveni.hraci.some((x) => x.id === clen.user_id);
      const moje = hotove.filter(hral);
      const vyhry = (druh) => moje.filter((h) => h.hra === druh && h.vitezove.includes(clen.user_id)).length;
      return { jmeno: clen.jmeno, ja: clen.user_id === c.stav.ja.user_id, hry: moje.length, cornhole: vyhry('cornhole'), sipky: vyhry('sipky') };
    })
    .filter((r) => r.hry)
    .sort((a, b) => b.cornhole + b.sipky - (a.cornhole + a.sipky) || b.hry - a.hry);
  if (!radky.length) return `<p class="prazdno">Až dohrajete první hru, uvidíte tady, kdo vyhrává nejčastěji.</p>`;
  return `
    <table class="zebricek">
      <thead><tr><th scope="col">Kdo</th><th scope="col">Cornhole</th><th scope="col">Šipky</th><th scope="col">Her</th></tr></thead>
      <tbody>
        ${radky
          .map(
            (r, i) => `<tr${r.ja ? ' class="ja"' : ''}>
          <th scope="row"><span class="zebricek__poradi">${i + 1}.</span> <span class="zebricek__jmeno">${c.esc(r.jmeno)}</span></th>
          <td>${r.cornhole}</td><td>${r.sipky}</td><td class="zebricek__her">${r.hry}</td>
        </tr>`
          )
          .join('')}
      </tbody>
    </table>
    <p class="drobne">Výhry, hosté se nepočítají.</p>`;
}

export function obrazovkaHry() {
  const rozehrane = c.stav.hry.filter((h) => h.stav === 'probiha');
  const hotove = c.stav.hry.filter((h) => h.stav === 'hotovo').slice(0, 10);
  return `
    ${c.horniLista(false, 'hry')}
    <main class="stranka stranka--dvesloupce">
      <div class="sekce--hlavni">
        <h1 class="nadpis nadpis--velky">Hry</h1>
        <div class="hry">
          <a class="hra" href="#/hry/cornhole">
            <span class="hra__nazev">Cornhole</span>
            <span class="hra__popis">Dva týmy, pytlíky na desku. Hraje se do 21.</span>
            <span class="hra__start">Nová hra</span>
          </a>
          <a class="hra" href="#/hry/sipky">
            <span class="hra__nazev">Šipky</span>
            <span class="hra__popis">301 nebo 501, každý sám za sebe.</span>
            <span class="hra__start">Nová hra</span>
          </a>
        </div>
        ${
          rozehrane.length
            ? `<section class="sekce">
                <h2 class="nadpis">Rozehrané</h2>
                <ul class="hry-seznam">${rozehrane.map(radekHry).join('')}</ul>
              </section>`
            : ''
        }
        ${
          hotove.length
            ? `<section class="sekce">
                <h2 class="nadpis">Poslední hry</h2>
                <ul class="hry-seznam">${hotove.map(radekHry).join('')}</ul>
              </section>`
            : ''
        }
      </div>
      <section class="sekce bok">
        <h2 class="nadpis">Žebříček</h2>
        ${zebricek()}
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
                        `<label style="--pozadi:${t.barva};--inkoust:${t.inkoust}"><input type="radio" name="tym-${cl.user_id}" value="${i}" /><span>${t.nazev}</span></label>`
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
                `<label class="pole"><span>Hosté za ${t.koho}</span><input name="hoste-${i}" maxlength="120" placeholder="jména, čárkou" autocomplete="off" /></label>`
            ).join('')}
          </div>
          <fieldset class="pole">
            <legend>Hraje se do</legend>
            <div class="volba">
              ${[11, 15, 21]
                .map((n) => `<label class="volba__moznost"><input type="radio" name="cil" value="${n}" ${n === 21 ? 'checked' : ''} /> ${n} bodů</label>`)
                .join('')}
            </div>
          </fieldset>
          ${chyba}
          <div class="formular__tlacitka">
            <button class="tl tl--plne" type="submit">Začít hru</button>
            <a class="tl tl--obrys" href="#/hry">Zpět</a>
          </div>
        </form>
      </main>`;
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
          <legend>Hra</legend>
          <div class="volba">
            <label class="volba__moznost"><input type="radio" name="start" value="301" checked /> 301</label>
            <label class="volba__moznost"><input type="radio" name="start" value="501" /> 501</label>
          </div>
        </fieldset>
        <label class="zaskrt zaskrt--s-popisem">
          <input type="checkbox" name="double" />
          <span>Ukončit doublem <small>Poslední šipka musí trefit double. Pro začátečníky nechat vypnuté.</small></span>
        </label>
        <p class="drobne">Pořadí hráčů se náhodně zamíchá.</p>
        ${chyba}
        <div class="formular__tlacitka">
          <button class="tl tl--plne" type="submit">Začít hru</button>
          <a class="tl tl--obrys" href="#/hry">Zpět</a>
        </div>
      </form>
    </main>`;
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
  const bodyKola = v.map((t) => t.deska + 3 * t.dira);
  const rozdil = bodyKola[0] - bodyKola[1];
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
    <section class="skore">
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
        ? koncovka(hra, `Vyhráli <b>${c.esc(tymy[vitezIndex].nazev)}</b> ${body[vitezIndex]}${NB}:${NB}${body[1 - vitezIndex]}`)
        : `
    <section class="kolo">
      <div class="kolo__tymy">
        ${tymy
          .map(
            (t, i) => `
          <div class="kolo__tym" style="--pozadi:${TYMY[i].barva};--inkoust:${TYMY[i].inkoust}">
            <p class="kolo__nazev">${c.esc(t.nazev)}</p>
            ${pocitadlo(i, 'deska', 'Na desce')}
            ${pocitadlo(i, 'dira', 'V díře')}
            <p class="kolo__body">${bodyKola[i]} ${c.sklon(bodyKola[i], 'bod', 'body', 'bodů')}</p>
          </div>`
          )
          .join('')}
      </div>
      <p class="kolo__vysledek">${
        rozdil === 0
          ? 'Kolo nastejno, nikdo nic nezíská.'
          : `Kolo pro ${c.esc(TYMY[rozdil > 0 ? 0 : 1].koho)}: <b>+${Math.abs(rozdil)}</b>`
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
            <span class="kola__body">${k.b[0]}${NB}:${NB}${k.b[1]}</span>
            <span class="kola__pro">${k.rozdil === 0 ? 'nastejno' : `${c.esc(tymy[k.rozdil > 0 ? 0 : 1].nazev)} +${Math.abs(k.rozdil)}`}</span>
            <span class="kola__stav">${k.stav[0]}${NB}:${NB}${k.stav[1]}</span>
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
  return `
    <ol class="hraci">
      ${hraci
        .map((h, i) => {
          const posledni = s.nahozy[i][s.nahozy[i].length - 1];
          const trida = hotovo ? (s.vitez === i ? 'hrac--vitez' : '') : naTahu === i ? 'hrac--natahu' : '';
          return `
        <li class="hrac ${trida}">
          <span class="hrac__jmeno">${c.esc(h.jmeno)}</span>
          <span class="hrac__zbyva">${s.zbyva[i]}</span>
          <span class="hrac__info">${
            posledni ? `naposled ${posledni.bust ? 'přehodil(a)' : posledni.body}, průměr ${s.prumer[i]}` : 'zatím neházel(a)'
          }</span>
        </li>`;
        })
        .join('')}
    </ol>
    <p class="skore__info">${hra.nastaveni.start}${double ? ', konec doublem' : ''}. ${
      hotovo ? `Odehráno ${Math.ceil(hra.kola.length / hraci.length)} kol.` : `Kolo ${Math.floor(hra.kola.length / hraci.length) + 1}.`
    }</p>
    ${
      hotovo
        ? koncovka(hra, `Vyhrává <b>${c.esc(hraci[s.vitez].jmeno)}</b>`)
        : `
    <section class="zadani">
      <p class="zadani__kdo">Hází <b>${c.esc(hraci[naTahu].jmeno)}</b>, zbývá ${s.zbyva[naTahu]}</p>
      <output class="zadani__cislo ${vstupSipky ? '' : 'zadani__cislo--prazdne'}" aria-live="polite">${vstupSipky || '0'}</output>
      <p class="zadani__napoveda">Součet všech tří šipek</p>
      <div class="klavesnice">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map((n) => `<button type="button" class="klavesnice__tl" data-akce="hra-cislo" data-n="${n}">${n}</button>`)
          .join('')}
        <button type="button" class="klavesnice__tl klavesnice__tl--mensi" data-akce="hra-smazat-cislo" aria-label="Smazat číslici">⌫</button>
        <button type="button" class="klavesnice__tl" data-akce="hra-cislo" data-n="0">0</button>
        <button type="button" class="klavesnice__tl klavesnice__tl--zapsat" data-akce="hra-zapsat-hod" data-id="${hra.id}">Zapsat</button>
      </div>
      ${hra.kola.length ? `<button type="button" class="tl-text" data-akce="hra-zpet" data-id="${hra.id}">Vrátit poslední hod</button>` : ''}
    </section>`
    }`;
}

/* ---------- akce ---------- */

export async function klikHry(akce, el) {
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
    const kolo = vstupCornhole.map((t) => ({ ...t }));
    novyVstup(hra.id);
    await ulozKola(hra, [...hra.kola, kolo]);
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
  if (!document.querySelector('.zadani') || e.target.closest('input, textarea')) return false;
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
    const tymy = TYMY.map((t, i) => ({
      nazev: t.nazev,
      hraci: [
        ...c.stav.clenove.filter((cl) => d[`tym-${cl.user_id}`] === String(i)).map((cl) => ({ id: cl.user_id, jmeno: cl.jmeno })),
        ...hoste(d[`hoste-${i}`]),
      ],
    }));
    if (tymy.some((t) => !t.hraci.length)) throw new Error('Každý tým potřebuje aspoň jednoho hráče.');
    nastaveni = { tymy, cil: Number(d.cil) || 21 };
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
    nastaveni = { hraci, start: Number(d.start) === 501 ? 501 : 301, double: d.double === 'on' };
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
