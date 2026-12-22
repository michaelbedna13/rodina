# Z dobrého těsta

Web pro naši rodinu: nejbližší akce s odpovědí „Přijdu / Nemůžu“, další akce, odkazy na alba s fotkami, narozeniny a seznam členů. Každý má vlastní účet.

- Frontend: Vite a čistý JavaScript, bez frameworku.
- Data: Supabase, projekt `osobni-aplikace`. Tabulky mají předponu `rodina_`, takže se nepletou s ostatními aplikacemi v projektu.
- Písmo: Thunder (nadpisy, freeware, licence v `public/fonts/Thunder-License.pdf`) a Atkinson Hyperlegible Next (text, dobře čitelné i pro starší).

## Spuštění

```bash
npm install
npm run dev
```

## Jak se lidi přidávají

1. Kdo se připojí jako první, je správce. Správce vidí na stránce Rodina kód rodiny a může ho změnit.
2. Ostatním pošle odkaz na web a kód (tlačítko „Poslat pozvánku“).
3. Každý si založí účet e-mailem a heslem a zadá kód. Bez kódu účet nic z rodiny neuvidí.

## Databáze

SQL je ve složce `supabase/migrations`. Pravidla přístupu (RLS):

- členové rodiny vidí všechno rodinné, cizí účty v projektu nic,
- akce zakládá, upravuje a maže jen správce; u akce volí, jestli je pro celou rodinu, nebo jen pro vybrané (nepozvaní ji nevidí),
- odkaz na fotky upraví nebo smaže autor nebo správce,
- chat u akce vidí a píše do něj jen ten, kdo akci vidí; zprávu smaže autor nebo správce,
- sudoku: zadání se počítá z data (`src/sudoku-zadani.js`), v databázi jsou jen časy; svůj čas uloží každý jen jednou,
- hry (Cornhole, šipky) vidí a zapisuje kdokoli z rodiny; hru smaže ten, kdo ji založil, nebo správce,
- odpověď na akci mění každý jen za sebe,
- kód rodiny čte a mění jen správce.

## Nasazení

Workflow `.github/workflows/pages.yml` při každém pushi do `main` sestaví web a nasadí ho na GitHub Pages (`https://michaelbedna13.github.io/rodina/`). V nastavení repozitáře musí být Settings, Pages, Source: GitHub Actions.

V Supabase (Authentication, URL Configuration) musí být adresa webu v Site URL nebo Redirect URLs, jinak odkazy z potvrzovacích e-mailů a obnovy hesla povedou jinam.
