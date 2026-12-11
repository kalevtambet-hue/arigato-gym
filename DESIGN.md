---
name: Treeninguabiline
description: Võrguühenduseta jõusaalilogi telefonile; vaikimisi palett Mets, tume teema.
colors:
  forest-night: "#101716"
  forest-card: "#18211f"
  forest-input: "#202b28"
  forest-muted: "#26332f"
  forest-line: "#34443e"
  mist-text: "#e8f0ec"
  mist-muted: "#a7b5af"
  white: "#ffffff"
  moss: "#72a98f"
  moss-deep: "#467f63"
  moss-pale: "#cce7d8"
  amber: "#c99250"
  amber-deep: "#8d5730"
  rose-red: "#d46c77"
  slate-pending: "#52615b"
rounded:
  sm: "0.5rem"
  md: "0.75rem"
  lg: "1rem"
  button: "0.72rem"
  input: "0.85rem"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.moss-deep}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    height: "3rem"
  button-secondary:
    backgroundColor: "{colors.forest-muted}"
    textColor: "{colors.mist-text}"
    rounded: "{rounded.button}"
    height: "3rem"
  button-warning:
    backgroundColor: "{colors.amber-deep}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
  chip:
    backgroundColor: "{colors.forest-muted}"
    textColor: "{colors.mist-text}"
    rounded: "{rounded.button}"
  chip-selected:
    backgroundColor: "{colors.moss-deep}"
    textColor: "{colors.white}"
  input:
    backgroundColor: "{colors.forest-input}"
    textColor: "{colors.white}"
    rounded: "{rounded.input}"
---

# Design System: Treeninguabiline

See dokument kirjeldab disainisüsteemi nii, nagu see on koodis
(`src/styles.css`, haru `claude/project-thread-9xcvgm`, 2026-12-11).
Frontmatter näitab vaikepaletti Mets tumedas teemas. Kõigi palettide
väärtused on jaotises „Colors“. Toote kontekst on failis `PRODUCT.md`.
Read märkega **(eeldus)** ootavad omaniku kinnitust.

## Overview

**Creative North Star: „Treeningpäevik pingil“** **(eeldus)**

Rakendus on vaikne tööriist, mida kasutatakse seeriate vahel. Numbrid
(raskus, kordused, taimer) on ekraani keskpunkt, kõik muu on nende suhtes
teisejärguline. Pinnad on tasased ja summutatud, värvi kasutatakse olekute ja
ühe põhitegevuse märkimiseks, mitte kaunistuseks.

**Key Characteristics:**
- Tume teema on vaikimisi, hele on samaväärne ja eraldi disainitud.
- Üks rõhuvärv vaate kohta, 90–95% pinnast on neutraalne.
- Kõik värvid tulevad semantilistest tokenitest; neli tootmispaletti vahetavad
  ainult tokenite väärtusi, mitte reegleid.
- Gradiente, neooni ja dekoratiivseid efekte ei ole.

## Colors

Värvisüsteem koosneb semantilistest tokenitest. Iga palett annab igale
tokenile väärtuse nii tumedas kui heledas teemas.

### Teema ja palett

| Seade | Atribuut | localStorage võti | Väärtused |
|---|---|---|---|
| Teema | `html[data-theme]` | `treeninguabiline-theme` | `system`, `light`, `dark` |
| Palett | `html[data-palette]` | `treeninguabiline-palette` | `mets` (vaikimisi), `valukoda`, `fjord`, `ootrenn`; katselised `titan`, `heritage`, `nordicsteel` |

Iga palett vajab kolme plokki: tume (`:root[data-palette=…]`), hele
(`…[data-theme='light']`) ja `system` + `@media (prefers-color-scheme: light)`.
Mets kasutab `:root`-i ennast, seega heledas Metsas tulevad `--on-*` väärtused
`:root`-ist (`#ffffff`).

### Semantilised tokenid

| Token | Roll | Kus |
|---|---|---|
| `--background`, `--page-background` | lehe taust | `body`, alumise riba taust (`--bottom-nav`) |
| `--surface` | kaart | `.panel`, `.workout-card`, graafiku taust |
| `--surface-strong` | sisendväli | `input`, `select`, `textarea` |
| `--surface-muted` | teisene nupp, valimata kiip, taimeri ja edenemisriba rada | `.secondary-button`, `.tab-chip`, `.progress-track` |
| `--surface-subtle` | sisemine plokk, keelatud sisend | seeriaread, `input:disabled` |
| `--border` | dekoratiivne eraldusjoon | kaardid, read. **Mitte juhtelementidel.** |
| `--control-border` | juhtelemendi piir (tuletatud: `--text-muted` 80% + `--surface-strong`) | sisendid, keelatud nupu katkendjoon |
| `--text`, `--text-strong`, `--text-muted` | põhitekst, pealkirjad ja numbrid, abitekst | |
| `--accent` | rõhk kui graafika või suurem tekst | fookusrõngas, graafiku joon ja tulbad, taimer, edenemisriba |
| `--accent-strong` | täidetud põhinupp ja valitud kiip | `.primary-button`, `.hero-button`, `.tab-chip.active` |
| `--accent-text` | rõhk väikese tekstina | märgised, siht, rekordi „uus“, saavutuse kuupäev |
| `--on-accent` | tekst `--accent-strong` peal | |
| `--success`, `--success-strong`, `--on-success` | õnnestunud seeria, korduste nupud | täpid, „✓ tehtud“, `.success-button` |
| `--warning`, `--warning-strong`, `--on-warning` | „Ei tulnud täis“, taimer lõppemas | `.warning-button`, `.rest-timer-ending` |
| `--danger` | hävitav tegevus ja viga | `.ghost-button`, hoia-nupp, vormiviga, ebaõnnestunud seeria |
| `--pending` | ootel seeria täpp | olek on alati ka tekstina („ootel“) |
| `--shadow` | varju värv | `--shadow-sm` |

### Palettide identiteet

- **Mets** (vaikimisi): metsaroheline ja hall-roheline neutraal. Rõhk ja
  õnnestumine on sama roheline, hoiatus merevaik, oht roosakaspunane.
- **Valukoda**: soe grafiit ja signaaloranž. Rõhk ja õnnestumine on sama
  oranž (kinnitatud valik 2026-12-09), „Ei tulnud täis“ on hall, oht karmiin.
- **Fjord**: tumesinine ja koobalt. Õnnestumine türkiis, hoiatus oranž,
  oht roosakaspunane.
- **Öötrenn**: peaaegu must, violetne rõhk, laimiroheline „Tehtud“, magenta
  „Ei tulnud täis“, oht oranžikaspunane.
- **Katselised** (Seadetes valikuna „katseline“, et neid päris trennis
  proovida): Titan (grafiit ja signaalkollane), Heritage (veinpruun ja
  tolmune roosa), Nordic Steel (teras ja türkiis). Kas need jäävad, otsustab
  omanik pärast katsetamist.

### Väärtused (tootmispaletid)

| Token | Mets tume | Mets hele | Valukoda tume | Valukoda hele | Fjord tume | Fjord hele | Öötrenn tume | Öötrenn hele |
|---|---|---|---|---|---|---|---|---|
| `--background` | `#101716` | `#f3f5f1` | `#14120f` | `#f5f1ec` | `#0c1220` | `#eef2f8` | `#0a0a0d` | `#f4f3f8` |
| `--surface` | `#18211f` | `#ffffff` | `#1f1b17` | `#ffffff` | `#141c2e` | `#ffffff` | `#141418` | `#ffffff` |
| `--surface-strong` | `#202b28` | `#ffffff` | `#29241e` | `#ffffff` | `#1b2539` | `#ffffff` | `#1c1c22` | `#ffffff` |
| `--surface-muted` | `#26332f` | `#e7ece8` | `#342d26` | `#ebe4dc` | `#233048` | `#e1e8f2` | `#26262e` | `#e8e6f0` |
| `--surface-subtle` | `#151d1b` | `#f8faf7` | `#1a1713` | `#faf7f3` | `#101828` | `#f6f8fc` | `#101014` | `#faf9fd` |
| `--border` | `#34443e` | `#ccd5cf` | `#433a30` | `#d9cec2` | `#2c3a55` | `#c8d3e3` | `#32323d` | `#d4d0e2` |
| `--text` | `#e8f0ec` | `#1d2924` | `#f2ece4` | `#241c15` | `#e6edf7` | `#16213a` | `#ededf2` | `#1a1726` |
| `--text-strong` | `#ffffff` | `#102018` | `#ffffff` | `#140e09` | `#ffffff` | `#0a1428` | `#ffffff` | `#0d0b16` |
| `--text-muted` | `#a7b5af` | `#5a6961` | `#b4a99b` | `#6b5e52` | `#9aabc4` | `#55637c` | `#a3a3b2` | `#5e5a70` |
| `--accent` | `#72a98f` | `#356d51` | `#ff8c42` | `#b44b06` | `#6c9bff` | `#2a5fd8` | `#b18cff` | `#6a3df0` |
| `--accent-strong` | `#467f63` | `#28543e` | `#ff7a2a` | `#b3480a` | `#2f66e0` | `#1f4fbf` | `#7445f0` | `#5a2fdc` |
| `--accent-text` | `#cce7d8` | `#28543e` | `#ffc59c` | `#8f3906` | `#c5d7ff` | `#1a43a3` | `#dccbff` | `#4a22c0` |
| `--on-accent` | `#ffffff` | `#ffffff` | `#1c0d02` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` |
| `--success` | `#72a98f` | `#356d51` | `#ff8c42` | `#b44b06` | `#2fc7a5` | `#0f7a61` | `#c6f135` | `#4f7a00` |
| `--success-strong` | `#467f63` | `#28543e` | `#ff7a2a` | `#b3480a` | `#0f7f65` | `#0b6450` | `#c6f135` | `#456b00` |
| `--on-success` | `#ffffff` | `#ffffff` | `#1c0d02` | `#ffffff` | `#ffffff` | `#ffffff` | `#111406` | `#ffffff` |
| `--warning` | `#c99250` | `#98662a` | `#9aa3ad` | `#4a5059` | `#f0a648` | `#a65a12` | `#fe5cb3` | `#c10c6c` |
| `--warning-strong` | `#8d5730` | `#7a4b20` | `#3a4048` | `#3a4048` | `#a65a12` | `#9a520e` | `#c92a6e` | `#b0124f` |
| `--on-warning` | `#ffffff` | `#ffffff` | `#f2f4f6` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` |
| `--danger` | `#d46c77` | `#a94053` | `#ff6073` | `#a81336` | `#f2707e` | `#c0283a` | `#fc5d5d` | `#c62b12` |
| `--pending` | `#52615b` | `#a8b4ad` | `#4d443a` | `#c9bdb0` | `#3a4862` | `#b7c3d6` | `#3a3a46` | `#c3bfd3` |

### Named Rules

**Tokenid, mitte hex.** Uus UI kasutab ainult CSS-muutujaid. Uus värv
lisatakse esmalt tokenina kõigisse paletiplokkidesse.

**Tekstiks `-text`, täiteks `-strong`.** Väike tekst kasutab `--accent-text`
või `--text-*`. `--accent-strong` on täitevärv, mille peale käib `--on-accent`.
Läbipaistvusega (`opacity`) teksti ei tehta: see langetab kontrasti alla nõude.

**Oht on oht.** `--danger` ainult hävitavatel tegevustel, vigadel ja
ebaõnnestunud seerial. `--warning` ja `--danger` peavad olema eri tooniga
(OKLab ΔE ≥ 0,10, sihiks 0,12), samuti `--accent` ja `--danger`.

**Aktsent ja õnnestumine võivad olla sama värv.** Metsas ja Valukojas on
`--accent` = `--success` teadlik identiteedivalik (Mets algusest, Valukoda
kinnitatud 2026-12-09). Seda ei loeta auditi leiuks, sest need rollid ei
esine kunagi ilma eristava vihjeta: õnnestumist näidatakse alati tekstiga
(„✓ tehtud“) ja seeriarea vasaku servaga, aktsenti fookusrõnga, põhinupu või
valiku täitena. Ohu ja hoiatuse puhul sellist erandit pole, sest „Ei tulnud
täis“ ja hävitav tegevus peavad kõrvuti eristuma ka ilma tekstita.

### Kontrastinõuded

Kõik tootmispaletid peavad mõlemas teemas täitma (WCAG 2.2 AA):

| Paar | Nõue |
|---|---|
| Kogu tekst oma taustal, sh vihjed, eyebrow ja keelatud nupu tekst | 4,5:1 |
| `--on-accent` / `--accent-strong`, `--on-success` / `--success-strong`, `--on-warning` / `--warning-strong` | 4,5:1 |
| `--accent`, `--success`, `--warning`, `--danger` kaardil | 4,5:1 (kasutatakse ka tekstina) |
| `--control-border` sisendi ja kaardi suhtes | 3:1 (1.4.11) |
| Graafika: fookusrõngas, edenemis- ja taimeririba rajal, graafiku tulbad kaardil | 3:1 |
| Valitud kiibi täide kaardil | 3:1 |
| Semantilised värvid omavahel (aktsent, hoiatus, oht) | ΔE OKLab ≥ 0,10 |

`--pending` on erand (2–2,6:1), sest ootel olek on alati ka tekstina.
Kontrollskript ja tulemused: `reviews/kontrastiparandused-2026-12-11/`
projekti failides.

## Typography

**Font:** `'Segoe UI Variable', 'Segoe UI', sans-serif`. Telefonis on see
süsteemi sans-serif.

### Hierarchy
- **Eyebrow** (`.eyebrow`): 0,68rem, suurtähed, `letter-spacing: 0.1em`,
  `--text-muted`.
- **Lehe pealkiri**: `clamp()`, paks.
- **Aktiivse seeria numbrid**: suurim tekst treeningkaardil, paks,
  `font-variant-numeric: tabular-nums`.
- **Nav-silt**: 0,66rem.
- **Hoia-nupu vihje**: 0,72rem, kaal 500, sama värv mis nupu silt.

Skaalat ei ole: failis on üle 30 eri `font-size` väärtuse (vt „Võlg“).

## Layout

- Telefon on esmane. Murdepunktid: `max-width: 640px`, `min-width: 641px`,
  `min-width: 860px` (treeningvaade kahes veerus).
- Sisu maksimaalne laius `76rem`. Vahed `--space-1` … `--space-5`.
- Seeria logimise riba (`.sticky-action-bar`) on kleepuv navigatsiooni kohal.
- Brändipäis (`.topbar`) on ainult lehel `/treening`.

## Elevation & Depth

Tasane süsteem, kihid eristuvad tooniga (`--background` → `--surface` →
`--surface-muted`). Ainus vari on `--shadow-sm: 0 6px 16px var(--shadow)`
kleepuval ribal ja kaartidel.

## Shapes

Raadiused `--radius-sm/md/lg` (0,5 / 0,75 / 1rem). Nupud `0.72rem` ja sisendid
`0.85rem` on tokenitest väljas. Kiibid ja märgised on pillikujulised
(`999px`) ainult märgistel.

## Components

Iga komponent kasutab ainult tokeneid. Olekud on kõigis paletis samad.

### Nupud
- **Põhinupp** (`.primary-button`, `.hero-button`): `--accent-strong` täide,
  `--on-accent` tekst, kaal 700, min-kõrgus 3rem.
- **Teisene** (`.secondary-button`, `.file-button`): `--surface-muted`,
  `--text`.
- **Õnnestumine** (`.success-button`): `--success-strong` / `--on-success`.
- **Hoiatus** (`.warning-button`, „Ei tulnud täis“): `--warning-strong` /
  `--on-warning`.
- **Tekstinupp** (`.ghost-button`): läbipaistev, `--danger` tekst.
- **Hoia-all-nupp** (`HoldToConfirmButton`): hävitavatele tegevustele;
  täituv taust (`currentColor` 22%), vihje täisvärvis.

### Olekud

| Olek | Kuidas eristub |
|---|---|
| Vaikimisi | täide vastavalt rollile |
| Fookus | `outline: 3px solid var(--accent)`, `outline-offset: 3px` |
| Vajutus / hoidmine | `transform: scale(0.98)`, hoia-nupul täituv taust |
| Valitud (`.tab-chip.active`, `aria-pressed="true"`) | täide `--accent-strong`, tekst `--on-accent`, kaal 700. Valimata kiip on `--surface-muted` |
| Keelatud (`:disabled`) | **täide puudub**, `1px dashed var(--control-border)`, tekst `--text-muted`, `cursor: not-allowed`. Ei tohi kunagi näha välja nagu aktiivne nupp |
| Keelatud sisend | `--surface-subtle` taust, katkendpiir, `--text-muted` |
| Vigane sisend | `border-color: var(--danger)` + tekstiline veateade |
| Seeria: praegune / tehtud / ebaõnnestunud / ootel | vasak serv `--accent` / `--success` / `--danger` / tavaline + tekst („sinu kord“, „✓ tehtud“, „× jäi puudu“, „ootel“) |

### Muud
- **Aktiivse harjutuse kaart** (`ActiveExerciseCard.tsx`): ± stepper,
  seeriaread olekuga.
- **Seeria logimise riba** (`SetActionBar.tsx`, `.sticky-action-bar`):
  kleepuv, navigatsiooni kohal.
- **Kiip** (`.tab-chip`): perioodi-, mõõdiku- ja päevavalik.
- **Kaart** (`.panel`, `.workout-card`, `.list-card`): `--surface`,
  `--border`, `--radius-lg`.
- **Sisend**: `--surface-strong`, `1px solid var(--control-border)`.
- **Puhkusetaimer** (`.rest-timer-*`): täide `--accent`, lõppemas `--warning`,
  `prefers-reduced-motion` toetatud.
- **Edenemisriba** (`.progress-fill`): `--accent` rajal `--surface-muted`.
- **Graafik** (`StatChart.tsx`, `ExerciseProgressChart.tsx`): SVG, kolm
  y-telje märki (min, kesk, max); joon ja punktid `--accent`; valimata tulbad
  `color-mix(in srgb, var(--accent) 80%, var(--surface))`; valitud tulp
  täisvärvis ja `--text-strong` piirjoonega.
- **Alumine navigatsioon** (`BottomNav.tsx`, `.bottom-nav`): 5 linki,
  aktiivse treeningu täpp.
- **Saavutuse märk** (`AchievementsPage.tsx`): emoji ikoon, edenemisriba.

## Liikumine

- Üleminekud kestavad 160–180 ms ja on `ease`/`ease-out` tüüpi. Hoia-all-nupu
  täitumine on lineaarne (`--hold-ms`).
- `prefers-reduced-motion` lülitab välja puhkusetaimeri animatsiooni.

## Do's and Don'ts

### Do:
- **Do** kasuta ainult tokeneid ja lisa uus token kõigisse paletiplokkidesse
  (tume, hele, `system`).
- **Do** kontrolli iga uut värvipaari kõigis paletis mõlemas teemas
  (tekst 4,5:1, graafika ja piirid 3:1).
- **Do** näita olekut ka tekstiga, sümboliga või kujuga.
- **Do** kasuta juhtelemendi piiriks `--control-border`, mitte `--border`.

### Don't:
- **Don't** kasuta `opacity`-t teksti summutamiseks; kasuta `--text-muted`.
- **Don't** kasuta `--accent-strong` väikese tekstina; kasuta `--accent-text`.
- **Don't** tee keelatud nuppu ainult läbipaistvamaks: täide eemaldatakse.
- **Don't** kasuta `--danger` mittehävitaval tegevusel.
- **Don't** lisa gradiente, neooni ega dekoratiivseid efekte.

## Võlg (teadaolevad lahknevused)

- Üle 30 fondisuuruse ilma skaalata; eyebrow 0,68rem (≈10,9 px) ja nav-silt
  0,66rem on alla 11 px (Impeccable `undersized-ui-text`).
- Eyebrow pealkirja kohal on Impeccable'i detektori järgi „kicker-above-heading“
  muster. See on teadlik stiilivalik, kuni omanik otsustab teisiti.
- Umbes 85 kõvakodeeritud rem-väärtust padding/gap/margin jaoks; tokeneid
  kasutatakse umbes 100 korral.
- Nuppude raadius `0.72rem` ja sisendite `0.85rem` on tokenitest väljas.
- `.eyebrow` on defineeritud kaks korda (värv kirjutatakse üle `--text-muted`-iks).
- `index.html`: `lang="en"`, `<title>app</title>`; manifesti `theme_color`
  (`#0b1120`) ei vasta ühelegi paletile.
- „Võta tagasi“ kasutab `.ghost-button`-it (ohuvärv), kuigi tegevus on ohutu.
