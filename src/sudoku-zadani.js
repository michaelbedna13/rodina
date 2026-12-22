// Zadání sudoku. Počítá se z data, takže všichni v rodině mají ten den stejné
// a nikde se neukládá. Každé má právě jedno řešení.

export const UROVNE = {
  lehke: { nazev: 'Lehké', cisel: 42 },
  stredni: { nazev: 'Střední', cisel: 33 },
  tezke: { nazev: 'Těžké', cisel: 25 },
};

function nahoda(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function zamichej(pole, r) {
  const p = [...pole];
  for (let i = p.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

const POLE = [...Array(81).keys()];
const radek = (i) => Math.floor(i / 9);
const sloupec = (i) => i % 9;
const ctverec = (i) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
export const SOUSEDI = POLE.map((i) =>
  POLE.filter((j) => j !== i && (radek(i) === radek(j) || sloupec(i) === sloupec(j) || ctverec(i) === ctverec(j)))
);
const SKUPINY = [radek, sloupec, ctverec].flatMap((f) => [...Array(9).keys()].map((n) => POLE.filter((i) => f(i) === n)));

const volna = (m, i) => {
  let maska = 0x3fe;
  for (const j of SOUSEDI[i]) maska &= ~(1 << m[j]);
  return maska;
};
const pocetBitu = (x) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};

// počet řešení, hledá nejvýš `limit`; první řešení nechá v `vysledek`
function res(m, limit, poradi, vysledek) {
  let nej = -1;
  let maska = 0;
  let nejmin = 10;
  for (let i = 0; i < 81; i++) {
    if (m[i]) continue;
    const v = volna(m, i);
    const n = pocetBitu(v);
    if (n < nejmin) [nej, maska, nejmin] = [i, v, n];
    if (n <= 1) break;
  }
  if (nej < 0) {
    vysledek?.push(...(vysledek.length ? [] : m));
    return 1;
  }
  let celkem = 0;
  for (const c of poradi) {
    if (!(maska & (1 << c))) continue;
    m[nej] = c;
    celkem += res(m, limit - celkem, poradi, vysledek);
    m[nej] = 0;
    if (celkem >= limit) break;
  }
  return celkem;
}
const CISLA = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const pocetReseni = (m) => res([...m], 2, CISLA);

// jde vyřešit bez zkoušení: vždy existuje políčko s jedinou možností
// nebo číslo, které má v řádku, sloupci či čtverci jediné místo
export function jdeJednoduse(zadani) {
  const m = [...zadani];
  for (;;) {
    let posun = false;
    for (let i = 0; i < 81; i++) {
      if (m[i]) continue;
      const v = volna(m, i);
      if (pocetBitu(v) === 1) {
        m[i] = Math.log2(v);
        posun = true;
      }
    }
    for (const s of SKUPINY) {
      for (const c of CISLA) {
        if (s.some((i) => m[i] === c)) continue;
        const mista = s.filter((i) => !m[i] && volna(m, i) & (1 << c));
        if (mista.length === 1) {
          m[mista[0]] = c;
          posun = true;
        }
      }
    }
    if (!posun) return m.every(Boolean);
  }
}

function sestav(seminko, uroven) {
  const r = nahoda(seminko);
  const reseni = [];
  const zaklad = Array(81).fill(0);
  // první čtverce na úhlopříčce se neovlivňují, zbytek dopočítá řešitel
  for (const n of [0, 4, 8]) {
    const c = zamichej(CISLA, r);
    POLE.filter((i) => ctverec(i) === n).forEach((i, k) => (zaklad[i] = c[k]));
  }
  res(zaklad, 1, zamichej(CISLA, r), reseni);
  const zadani = [...reseni];
  let cisel = 81;
  for (const i of zamichej(POLE, r)) {
    if (cisel <= UROVNE[uroven].cisel) break;
    const bylo = zadani[i];
    zadani[i] = 0;
    const dobre = uroven === 'tezke' ? pocetReseni(zadani) === 1 : jdeJednoduse(zadani);
    if (dobre) cisel -= 1;
    else zadani[i] = bylo;
  }
  return { zadani, reseni };
}

export function sudokuDne(den, uroven) {
  let s;
  // těžké musí chtít víc než doplňování jediných možností
  for (let pokus = 0; pokus < 12; pokus++) {
    s = sestav(`${den}/${uroven}/${pokus}`, uroven);
    if (uroven !== 'tezke' || !jdeJednoduse(s.zadani)) break;
  }
  return s;
}
