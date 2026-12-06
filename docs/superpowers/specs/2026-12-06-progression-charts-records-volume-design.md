# Progressioonigraafik, isiklikud rekordid ja mahuanalüüs – disain

## Eesmärk

Kasutaja valis (2026-12-06) teiste jõusaalirakenduste eeskujul kolm vaadet, mis
kasutavad juba logitud andmeid:

1. progressioonigraafik harjutuse kohta (raskus või hinnanguline 1RM ajas);
2. automaatne raskuse ja e1RM-i rekordi tuvastus ning „Uus rekord!” märge
   treeningu kokkuvõttes;
3. mahuanalüüs (tonnaaž) nädala, kuu ja harjutuse kaupa.

Rakendus jääb täiesti lokaalseks: serverit, väliseid API-sid ega uusi
sõltuvusi (ka mitte graafikuteeki) ei lisata.

## Andmed ja reeglid

- Kõik arvutatakse puhtalt `src/domain/strengthStats.ts` failis seansside,
  seansiharjutuste ja seeriatulemuste põhjal. Midagi ei salvestata, seega
  Dexie skeem ei muutu ja ajaloo parandus muudab graafikuid ja rekordeid kohe.
- Arvesse lähevad lõpetatud ja poolikud treeningud. Aktiivne ja katkestatud
  treening ei lähe (v.a aktiivne treening enda kokkuvõttes).
- Arvesse lähevad tööseeriad, kus on vähemalt üks kordus. Soojendused ja
  ajapõhised harjutused ei lähe. Ebaõnnestunud seeria läheb arvesse, sest
  kordused tehti päriselt ära.
- Raskus = `usedWeight`, selle puudumisel seansiharjutuse `currentWeight`
  (sama reegel nagu rekordiharjutustel).
- Harjutus tuvastatakse `exerciseId` järgi; vanadel ridadel ilma selleta
  päeva harjutuse kaudu.
- **e1RM** = Epley valem `raskus × (1 + kordused / 30)`, 1 kordus = raskus ise.
  Üle 12 korduse ja kehakaaluga (0 kg) seeriatel hinnangut ei anta, sest see
  oleks ebausaldusväärne (nt sangpommi 34 kordust).
- **Maht (tonnaaž)** = kordused × raskus. Kehakaaluga seeriad annavad 0 kg.

## Progressioonigraafik

- Harjutuse detailvaates on paneel „Progressioon”: üks punkt treeningu kohta.
- Näitajad: Hinnanguline 1RM, Raskus (suurim), Kordused (parim seeria), Maht.
  Näidatakse ainult neid, mille kohta on andmeid; vaikimisi esimene neist.
- Punkti saab puudutada/klõpsata (ja noolenuppudega valida); valitud väärtus
  ja kuupäev on graafiku kohal. Graafiku all on „Näita tabelina”.

## Isiklikud rekordid

- `detectPersonalRecords` võrdleb tänast treeningut kõigi varasemate
  lõpetatud/poolikute treeningutega: **raskuse rekord** (suurim raskus) ja
  **e1RM-i rekord**.
- Esimest korda logitud harjutus rekordit ei saa (pole midagi ületada).
- Lõpukokkuvõtte kohal on „Uus rekord! 🏆 …” bänner ja iga harjutuse all
  vastavad read, nt „🏆 Uus raskuse rekord: 65 kg × 10 (varem 60 kg)”.
- Rekordiharjutuste olemasolev korduste rekord („Uus rekord: N kordust”) jääb
  samaks ja eraldi.

## Mahuanalüüs

- Uus leht `/analuus`, link lehel „Veel”. Alumist navigatsiooni ei muudeta.
- Tulpdiagramm: viimased 8 nädalat (E–P, kohalik aeg) või 6 kuud; tühjad
  perioodid on nullid. Tulba valimine näitab selle perioodi harjutusi.
- „Harjutuste kaupa”: tonnaaž, seeriad ja kordused, suurimast väiksemani;
  harjutuse nimi viib detailvaatesse.
