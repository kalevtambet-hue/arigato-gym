# Product

<!-- impeccable:product-schema 1 -->

Treeninguabiline (repo `arigato-gym`) on võrguühenduseta töötav jõusaalilogi.
See fail kirjeldab toote tõde: kasutajad, eesmärk, kontekst ja põhimõtted.
Visuaalne süsteem on failis `DESIGN.md`. Read märkega **(eeldus)** on
tuletatud repost ja varasematest ülevaadetest ning vajavad omaniku kinnitust.

## Platform

web

## Users

- Põhikasutaja on üks inimene, kes logib oma jõusaalitreeninguid telefonis.
  Kontosid ega sünkroonimist pole. **(eeldus: rakendust kasutab praegu üks inimene)**
- Põhiolukord on jõusaal: telefon on käes või pingil, käed võivad olla
  higised, tähelepanu on harjutusel ja aega on seeriate vahel 1–3 minutit.
- Teine olukord on kodus: kavade koostamine, ajaloo ja statistika vaatamine
  ning varundamine. Siis on aega rohkem ja ekraani vaadatakse kauem.

## Product Purpose

Rakendus aitab treeningu ajal märkida seeria ühe puudutusega, näitab kohe
järgmist sihti ja arvutab progressiooni (raskus, kordused, järjestikused
õnnestumised) automaatselt. Edu tähendab, et kasutaja ei pea treeningu ajal
midagi meeles pidama ega arvutama ning usaldab, et andmed ei kao.

Mida kasutaja peab saama teha:

1. Treeningu ajal märkida seeria ühe puudutusega ja näha kohe järgmist sihti.
2. Teada, millal puhkus on läbi, ilma ekraani pidevalt vaatamata.
3. Usaldada, et rakendus arvutab progressiooni õigesti ja andmed ei kao.
4. Näha arengut (rekordid, maht, järjepidevus) nii, et see motiveerib.

## Positioning

Täielikult lokaalne (IndexedDB), ilma konto, reklaami ja sotsiaalse osata.
Progressioonireeglid on läbipaistvad ja muudetavad harjutuse tasemel.

## Operating Context

- Treeningvaade: ühe käega, pöidlaga, käeulatusest loetav. Seeria märkimise
  riba on kleepuv ekraani alaosas. Puhkusetaimer annab heli ja ekraan jääb
  ärkvel (Wake Lock).
- Valgus on muutuv: hämar jõusaal, ere päevavalgus akna all. Seepärast on nii
  hele kui tume teema esmaklassilised, mitte üks teise pööratud versioon.
- Paigaldatud PWA, püstpaigutus lukus.

## Capabilities and Constraints

- React 19 + Vite PWA, Dexie (IndexedDB). Üks globaalne stiilifail
  `src/styles.css`, komponenditeeki pole.
- Teema (`system`/`light`/`dark`) ja palett (`mets`, `valukoda`, `fjord`,
  `ootrenn`) on kaks sõltumatut seadet (`src/features/settings/theme.ts`).
- Katselised paletid Titan, Heritage ja Nordic Steel on Seadetes valikuna,
  et neid päris treeningul katsetada.
- Ükski disainiotsus ei tohi eeldada võrguühendust (välised fondid, pildid, API).
- Kasutajaliides on eesti keeles.

## Brand Commitments

- Kolm sõna: **rahulik, täpne, töökindel.** **(eeldus)**
- Rakendus on tööriist. Mänguline osa (saavutused) on tagasihoidlik ja
  valikuline.
- Keel on lühike ja otsekohene, ilma turundustoonita.
- Emotsioon on sihikindel rahulolu, mitte „hype“.
- Anti-referentsid: fitnessiäppide neoon-gradiendid, „beast mode“ toon,
  konfetti; dashboardi-müra (KPI-kaardid, mis ei aita järgmist seeriat teha);
  tegevused, mis nõuavad treeningu ajal kahte kätt või täpset puudutust.

## Evidence on Hand

- Ülevaated ja ekraanipildid: projekti failides `reviews/` (2026-10-05 UI/UX,
  2026-12-11 kriitika ja audit, 2026-12-11 paletiaudit).
- Pärisandmeid repos pole. Testimiseks kasutatakse genereeritud varundust,
  mida imporditakse Seadete kaudu.

## Product Principles

1. **Üks käsi, üks pilk.** Treeningvaade on juhitav pöidlaga ja loetav
   käeulatusest. Puutealad vähemalt 44×44 px, põhitegevused 48 px.
2. **Olek ei sõltu ainult värvist.** Tehtud, ebaõnnestunud, ootel, valitud ja
   keelatud olekul on alati ka tekst, sümbol, kuju või piirjoon.
3. **Ohtlik tegevus näeb ohtlik välja, ohutu ei näe.** Ohuvärv on ainult
   hävitavatel tegevustel ja vigadel. Tagasivõtmine pole hävitav tegevus.
   Hävitav tegevus vajab all hoidmist.
4. **Andmed on kasutaja omad.** Kõik on lokaalne, eksporditav ja
   taastatav varundusest.

## Accessibility & Inclusion

- WCAG 2.2 AA kõigis tootmispalettides ja mõlemas teemas: tekst 4,5:1,
  graafika ja juhtelementide piirid 3:1, ka vihjetel ja sekundaarsel tekstil.
- `prefers-reduced-motion` on toetatud.
- Teadaolev võlg: `index.html` on `lang="en"` ja pealkiri „app“; mõnel
  lehel puudub `h1`; osa teksti on alla 11 px (vt `DESIGN.md`).
