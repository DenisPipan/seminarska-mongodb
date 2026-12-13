# Vsebinska analiza videoposnetkov z MongoDB – seminarska naloga

## Struktura repozitorija

| Mapa / datoteka | Vsebina | Točka navodil |
|---|---|---|
| `dokumenti/Opis_videoposnetkov.docx` | opis štirih videov in viri | 10.1 |
| `prepisi/v01.txt … v04.txt` | prepisi govora iz Subtitle Edit | 3 |
| `python/lematizacija.py` | lematizacija in besedne vrste (CLASSLA) | 3, 4.1, 4.4 |
| `podatki/besede.json`, `podatki/stavki.json` (+ po videih) | JSON za uvoz | 10.2 |
| `mongodb/seminarska.mongodb.js` | vse poizvedbe in agregacijski cevovodi | 5–8, 10.4 |
| `mongodb/uvoz_izvoz.ps1` | mongoimport / mongoexport | 9, 10.3 |
| `izvoz/videoposnetki.json`, `izvoz/analize.json` | izvoz zbirk | 10.3 |
| `dokumenti/Porocilo.docx` | poročilo z ugotovitvami | 10.5 |

## Postopek

### 1. Izbira videov
Izberi 4 javno dostopne videe s sorodno temo (2 poročili, 2 dokumentarca), npr. z RTV 4D ali YouTuba.
Podatke vpiši v `dokumenti/Opis_videoposnetkov.docx` in v `insertMany` v `mongodb/seminarska.mongodb.js` (poglavje 4.2).

### 2. Prepis (Subtitle Edit)
Video → *Speech to text* → Purfview Faster Whisper XXL, model `large-v3-turbo`, jezik *Slovenian* → *Transcribe*.
Prepis popravi in ga shrani kot navadno besedilo (*File → Export → Plain text*) v `prepisi/v01.txt` itd.
Če shraniš SRT/CSV, ga lahko le preimenuješ v `.txt`: skripta odstrani časovne oznake.

### 3. Lematizacija
```powershell
cd python
python -m venv .venv310
.venv310\Scripts\activate
pip install classla
python lematizacija.py
```
Ob prvem zagonu v skripti odkomentiraj `classla.download("sl")`. V seznamu `VIDEI` popravi `tip_teksta` in `vir`.
Vrednost `tip_teksta` mora biti `"poročilo"` ali `"dokumentarni film"` (enako kot `vrsta` v zbirki videoposnetki).

### 4. Uvoz v MongoDB Atlas
V Atlasu ustvari bazo `seminarska`. Uvozi `podatki/besede.json` v zbirko `besede` in `podatki/stavki.json` v `stavki`
(Atlas → Collections → *Insert document / Import JSON*, Compass → *Import data*, ali `mongodb/uvoz_izvoz.ps1`).

### 5. Analiza
Odpri `mongodb/seminarska.mongodb.js` v VS Code (razširitev *MongoDB for VS Code*), poveži se z Atlasom in zaženi (▶).
Preden zaženeš, popravi:
* `insertMany` z resničnimi podatki videov (4.2),
* tematski slovar `teme_slovar`, tako da ustreza tvojim videom (5.3),
* `updateOne` z utemeljitvami tem (5.3),
* `CILJNA_LEMA`, `ISKANA_TEMA`, `ISKANE_BESEDE`, `OD`/`DO` (5.4 in 8).

Izpis rezultatov shrani (kopiraj iz izhodnega okna ali `mongosh … --file … > rezultati.txt`) in ga vstavi v poročilo.

### 6. Izvoz
Izvozi zbirke `videoposnetki` in `analize` z `mongoexport` (glej `mongodb/uvoz_izvoz.ps1`) v mapo `izvoz/`.

### 7. Oddaja
Vse naloži v javni GitHub repozitorij in oddaj povezavo.

## Kaj pokriva skripta (obvezne tehnične zahteve)
* uvoz JSON, 4+ zbirke (`besede`, `stavki`, `videoposnetki`, `analize`, pomožni `tfidf`, `teme_slovar`)
* `find`, `insertMany`, `updateOne`, `createIndex`
* agregacijske stopnje: `$match`, `$group`, `$project`, `$sort`, `$unwind`, `$lookup`, `$set`, `$setWindowFields`,
  `$facet`, `$limit`, `$out`, `$merge`; operatorji `$ln`, `$divide`, `$multiply`, `$setIntersection`, `$setDifference`,
  `$filter`, `$map`, `$arrayToObject`, `$strLenCP`, `$addToSet`, `$avg`, `$stdDevPop`, `$text`
* izračun TF-IDF: TF = pojavitve leme / število vsebinskih besed videa, IDF = ln(N/DF)
* shranjevanje rezultatov (`$merge` v `analize`, posodobitev `videoposnetki`)
* 7 poizvedb za iskanje po vsebini arhiva (poglavje 8)

> Vsebinske besedne vrste: `NOUN`, `PROPN`, `ADJ`, `VERB` (pomožni glagoli `AUX`, zaimki, predlogi … so izločeni).
> `video_id` je povsod z malimi črkami (`v01`), da se zbirke pravilno povezujejo.
