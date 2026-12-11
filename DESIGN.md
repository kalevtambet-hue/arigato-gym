# Disainisüsteem

See dokument kirjeldab disainisüsteemi sellisena, nagu see on koodis
(`src/styles.css`, seisuga 2026-12-11, commit `20174a7`). See on kirjeldus,
mitte soovide nimekiri. Teadaolevad lahknevused on jaotises „Võlg“.
Kasutajad, toon ja põhimõtted on failis `.impeccable.md`.

## Teemad ja paletid

Teemal ja paletil on kaks sõltumatut seadet (`src/features/settings/theme.ts`):

| Seade | Atribuut | localStorage võti | Väärtused |
|---|---|---|---|
| Teema | `html[data-theme]` | `treeninguabiline-theme` | `system`, `light`, `dark` |
| Palett | `html[data-palette]` | `treeninguabiline-palette` | `mets` (vaikimisi), `valukoda`, `fjord`, `ootrenn` |

Iga palett määrab samad muutujad nii tumedas kui heledas teemas, samuti režiimis `system` +
`prefers-color-scheme: light`. Uus palett peab katma kõik kolm plokki.

## Värvitokenid

| Token | Roll |
|---|---|
| `--background`, `--page-background` | lehe taust |
| `--surface`, `--surface-strong`, `--surface-muted`, `--surface-subtle` | kaardid, sisendid, teisesed nupud, sisemised plokid |
| `--text`, `--text-strong`, `--text-muted` | põhitekst, pealkirjad ja numbrid, abitekst |
| `--border` | kaardi- ja eraldusjooned |
| `--accent`, `--accent-strong`, `--accent-text` | rõhk, põhinupu taust, rõhutekst |
| `--success`, `--success-strong` | tehtud seeria, „Tehtud“ nupud |
| `--warning`, `--warning-strong` | „Ei tulnud täis“ |
| `--danger` | hävitavad tegevused, ebaõnnestunud seeria |
| `--pending` | ootel seeria serv |
| `--on-accent`, `--on-success`, `--on-warning` | tekst täidetud nupul |
| `--bottom-nav`, `--shadow` | navigatsiooniriba, varjud |

Reegel: uues UI-s kasutatakse ainult tokeneid, mitte hex-väärtusi.

## Ruum, raadius, vari

| Token | Väärtus |
|---|---|
| `--space-1` … `--space-5` | 0.25 / 0.5 / 0.75 / 1 / 1.5 rem |
| `--radius-sm` / `--radius-md` / `--radius-lg` | 0.5 / 0.75 / 1 rem |
| `--shadow-sm` | `0 6px 16px var(--shadow)` |

Nuppudel on tegelikult `border-radius: 0.72rem`, mida tokenites ei ole.

## Tüpograafia

- Fondipere: `'Segoe UI Variable', 'Segoe UI', sans-serif`. Telefonis
  kasutatakse süsteemi sans-serif fonti.
- Skaalat ei ole. Failis on 30 erinevat `font-size` väärtust vahemikus
  0.68–1.9 rem, lisaks `clamp()` pealkirjadele.
- Korduvad rollid:
  - **Eyebrow** (`.eyebrow`): 0.68 rem, suurtähed, `letter-spacing: 0.1em`, värv `--text-muted`.
  - **Lehe pealkiri**: `clamp()` väärtusega, paks.
  - **Aktiivse seeria numbrid**: suurim tekst treeningkaardil, paks.
  - **Nav-silt**: 0.66 rem.

## Komponendid

| Komponent | Klass / fail | Märkus |
|---|---|---|
| Põhinupp | `.primary-button`, `.hero-button` | `--accent-strong` taust, `--on-accent` tekst, min-kõrgus 3 rem |
| Teisene nupp | `.secondary-button`, `.file-button` | `--surface-muted` taust |
| Õnnestumise nupp | `.success-button` | seeria logimise riba |
| Hoiatusnupp | `.warning-button` | „Ei tulnud täis“ |
| Tekstinupp | `.ghost-button` | läbipaistev, punane tekst; kasutusel ka mittehävitavatel tegevustel |
| Hoia-all-nupp | `HoldToConfirmButton.tsx`, `.hold-button` | hävitavad tegevused, täituv taust, `.hold-button-hint` |
| Valikukiip | `.tab-chip`, `.tab-chip.active` | perioodi-, mõõdiku- ja päevavalik |
| Kaart | `.panel`, `.compact-panel`, `.workout-card`, `.list-card` | `--surface`, `--border`, `--radius-lg` |
| Aktiivse harjutuse kaart | `ActiveExerciseCard.tsx` | ± stepper, seeriaread olekuga |
| Seeria logimise riba | `SetActionBar.tsx` | kleepuv, navigatsiooni kohal |
| Puhkuse taimer | `.rest-timer-*` | edenemisriba, `prefers-reduced-motion` toetatud |
| Graafik | `StatChart.tsx`, `ExerciseProgressChart.tsx` | SVG, kolm y-telje märki (min, kesk, max) |
| Alumine navigatsioon | `BottomNav.tsx`, `.bottom-nav` | 5 linki, aktiivse treeningu täpp |
| Saavutuse märk | `AchievementsPage.tsx` | emoji ikoon, edenemisriba |

## Paigutus

- Telefon on esmane. Murdepunktid on `max-width: 640px`, `min-width: 641px` ja
  `min-width: 860px`. Viimasest alates kasutab treeningvaade kahte veergu.
- Sisu maksimaalne laius on `76rem`.
- Brändipäis (`.topbar`) on ainult lehel `/treening`. Teistel lehtedel algab
  sisu ilma ülemise täiteta.

## Liikumine

- Üleminekud kestavad 160–180 ms ja on `ease`/`ease-out` tüüpi. Hoia-all-nupu täitumine on lineaarne.
- `prefers-reduced-motion` lülitab välja puhkusetaimeri animatsiooni.

## Võlg (teadaolevad lahknevused)

- 30 fondisuurust ja skaalat ei ole.
- 85 kõvakodeeritud rem-väärtust padding/gap/margin jaoks, tokeneid kasutatakse 100 korral.
- Nuppude raadius `0.72rem` on tokenitest väljas.
- `.eyebrow` on defineeritud kaks korda (rida ~386 ja ~1716).
- `index.html`: `lang="en"`, `<title>app</title>`; manifesti `theme_color`
  (`#0b1120`) ei vasta ühelegi paletile.
