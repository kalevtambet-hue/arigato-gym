# Kleepuv puhkeaja taimer

## Eesmärk

Hoiduda aktiivse puhkeaja taimer nähtaval ka siis, kui kasutaja kerib treeninguvaates üles või alla.

## Kujundus

- Aktiivne puhkeaja paneel saab eraldi stiiliklassi.
- Paneel kasutab `position: sticky` paigutust ning kinnitub treeninguala ülaserva alles siis, kui kerimine jõuab selleni.
- Paneel on olemas ainult aktiivse taimeri ajal ja säilitab praeguse nimetuse, aja ning nupu `Jätan vahele`.
- Mobiilis lisatakse väike ülaserva vahe, et paneel ei puutuks vastu seadme ekraaniserva; laual jääb see treeninguala sisse.

## Kontroll

- Vaate test kontrollib, et aktiivne puhkeaja paneel saab sticky-klassi.
- Olemasolevad puhkeaja käivitamise, taastamise ja vahelejätmise testid jäävad regressioonikatteks.
- Käivitatakse fokuseeritud treeninguvaate test, lint ja tootmisbuild.
