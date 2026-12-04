# Rekordiharjutused – disain

## Eesmärk

Lisada päeva harjutusele sihitüüp, millel pole fikseeritud sihti (näiteks
`3 x 15 x 24 kg`), vaid eesmärk on rekord: sangpommiga täna 34 kordust,
järgmisel korral 38. Harjutuse juures kuvatakse senist rekordit.

## Otsused

- **Rekord = parim üksik seeria** (kasutaja valik 2026-12-04). Mõõdetakse
  suurimat korduste arvu ühes tööseerias, mitte trenni kogusummat.
- Rekord on **raskuspõhine**: võrreldakse sama raskusega seeriaid. Kui praeguse
  raskusega rekordit pole, näidatakse parimat tulemust mõne teise raskusega.
- Arvesse lähevad lõpetatud ja poolikud treeningud; aktiivne ja katkestatud
  treening ei lähe. Seega on treeningu ajal näha rekord *enne* tänast.
- Arvesse lähevad kõik sama harjutuse (`exerciseId`) korduspõhised tööseeriad,
  ka need, mis logiti enne rekordtüübile üleminekut, sest `completedReps` on
  tegelikult tehtud kordused. Kestusseeriad ja soojendused ei lähe.
- Viik jätab rekordiks esimese korra, mil tulemus saavutati.

## Andmemudel ja migratsioon

- `RepMode` saab uue väärtuse `'record'`. Dexie skeem ja indeksid ei muutu,
  seega versiooni tõstmist ega andmete migratsiooni pole vaja; olemasolevad
  kirjed jäävad kehtima.
- Rekordit ei salvestata. `src/domain/repRecord.ts` arvutab selle puhtalt
  seansside, seansiharjutuste ja seeriatulemuste põhjal. Ajaloo parandus
  muudab rekordit automaatselt.
- `targetRepsMin` jääb rekordtüübil alles ainult esimese treeningu vaikimisi
  korduste arvuks (kui rekordit veel pole). `targetRepsMax` ja
  `successesRequired` ei mõjuta midagi.
- Varukoopia import tunneb `record` väärtuse ära.

## Treening

- Aktiivse kaardi sihtrida: `2 x max kordused · 24 kg`.
- Rekordipaneel näitab senist rekordit, tänast parimat ja „uus rekord! 🏆”.
- Kordusi saab sisestada väljale või muuta `−`/`+` nupuga, ülempiiri pole.
  Vaikimisi väärtus on senine rekord.
- Alumisel ribal on ainult `Tehtud`; kõik seeriad salvestuvad `success`
  olekuga. Seeria muutmisel on kohe korduste väli.
- Seeria real on `🏆 rekord`, kui seeria ületas senise rekordi ja varasemad
  tänased seeriad.

## Progressioon ja ajalugu

- `decideProgression` tagastab rekordtüübil põhjuse `record`, ei muuda sihti
  ega raskust ja selgitus nimetab tänase parima seeria. Lõpukokkuvõte lisab
  „Uus rekord” või „Rekord jääb”.
- Treeningu lõpp ei kirjuta automaatika muudatussündmusi (väärtused ei muutu).
- Ajaloo parandus ei kirjuta rekordtüübil päeva harjutuse sihti üle.
- Ajalugu kuvab rekordtüüpi sama moodi nagu teisi (siht + tehtud kordused).

## Testid

- `repRecord.test.ts`: oleku-, raskuse-, tüübi-, soojenduse- ja viigireeglid.
- `progression.test.ts`: rekordtüüp ei muuda sihti.
- `progressionRecompute.test.ts`: parandus ei kirjuta raskust üle.
- `WorkoutPage.test.tsx`: päevavaade, vaba korduste sisestus, uus rekord,
  treeningu lõpp.
- `KavadPage.test.tsx`: päeva harjutuse ümberlülitamine rekordtüübile.
