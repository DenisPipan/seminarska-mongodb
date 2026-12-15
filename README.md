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
| `rezultati/rezultati_poizvedb.txt` | izpis vseh poizvedb | 9 |
| `dokumenti/Porocilo.docx` | poročilo s poizvedbami, rezultati in ugotovitvami | 10.5 |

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
