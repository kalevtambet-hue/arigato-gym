# Järgmine ligipääsetavuse PR (pärast PR #32)

Allikas: 2026-12-11 audit (axe-core, Impeccable `detect`, käsitsi mõõtmine).
PR #32 neid ei muuda. Iga punkt on eraldi ja väike.

## 1. Dokumendi keel ja pealkiri

- `index.html`: `lang="en"` → `lang="et"`, `<title>app</title>` →
  `<title>Treeninguabiline</title>`.
- `vite.config.ts` manifesti `theme_color: '#0b1120'` ei vasta ühelegi
  paletile. Variandid: Metsa `--background` (`#101716`) või
  `<meta name="theme-color">`, mida uuendatakse paleti ja teema järgi.
- Mõju: ekraanilugeja hääldus (WCAG 3.1.1), PWA olekuriba värv.

## 2. „Võta tagasi“ semantiline värv

- Praegu `.ghost-button` (`--danger` tekst), kuigi tagasivõtmine on ohutu.
  Vastuolus põhimõttega „Ohtlik näeb ohtlik välja, ohutu ei näe“.
- Ettepanek: `secondary-button` või neutraalne tekstinupp (`--text` /
  `--accent-text`). Ainult klassi vahetus `WorkoutPage.tsx`-is, test kontrollib
  nime järgi, mitte värvi järgi.

## 3. Väikese teksti loetavus

- Alla 11 px (Impeccable `undersized-ui-text`): `.eyebrow` 0,68rem
  (≈10,9 px), nav-silt 0,66rem (≈10,6 px), graafiku teljed 10 px.
- Ettepanek: alampiir 0,75rem (12 px) funktsionaalsele tekstile; eyebrow
  0,72–0,75rem. Kontrast on juba ≥ 4,5:1, probleem on suurus.
- Eraldi otsus (maitse): Impeccable märgib eyebrow-pealkiri mustri
  „kicker-above-heading“. Kas eyebrow'd jäävad, otsustab omanik.

## 4. Puutealade suurus

- Alla 44×44 px: otsinguväljad (38 px), ajaloo perioodi `summary` (36 px),
  Nädal/Kuu/Kõik kiibid (40 px), „Näita tabelina“ (16 px), harjutuse lingid
  mahuanalüüsis (20 px).
- Ettepanek: `min-height: 2.75rem` neile elementidele; lingid saavad
  `padding-block`, et puuteala kasvaks ilma tekstisuurust muutmata.

## Kontroll

Sama mis PR #32-l: `npm test`, `npm run lint`, `npm run build`, axe-core kõigis
paletis ja mõlemas teemas, Impeccable `detect` renderdatud lehtedel.
