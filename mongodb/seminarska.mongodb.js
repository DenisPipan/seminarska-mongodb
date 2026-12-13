/* =============================================================================
   SEMINARSKA NALOGA: Vsebinska analiza videoposnetkov z uporabo MongoDB
   -----------------------------------------------------------------------------
   Zaženete lahko:
     * v VS Code (razširitev "MongoDB for VS Code") kot Playground  -> ▶ Run
     * v mongosh:  mongosh "VAŠ_CONNECTION_STRING" --file seminarska.mongodb.js
   Pred zagonom morata biti v bazi uvoženi zbirki  besede  in  stavki
   (glej README.md, korak 4 – uvoz JSON-datotek).

   Zbirke:  besede, stavki, videoposnetki, analize  (+ pomožni tfidf, teme_slovar)
   ============================================================================= */

use("seminarska");                       // ime baze – po želji spremenite

// -------------------------------------------------------------------- nastavitve
const VSEBINSKE = ["NOUN", "PROPN", "ADJ", "VERB"];   // vsebinsko pomembne besedne vrste
const TOP = 10;

function izpis(naslov, rezultat) {
  print("\n==================== " + naslov + " ====================");
  printjson(Array.isArray(rezultat) ? rezultat : rezultat.toArray());
}

/* =============================================================================
   0. PREVERJANJE UVOZA (find, countDocuments)
   ============================================================================= */
izpis("0.1 Število besed in stavkov po videih", db.besede.aggregate([
  { $group: { _id: "$video_id", stevilo_besed: { $sum: 1 } } },
  { $lookup: {
      from: "stavki",
      let: { v: "$_id" },
      pipeline: [ { $match: { $expr: { $eq: ["$video_id", "$$v"] } } }, { $count: "n" } ],
      as: "st" } },
  { $project: { _id: 0, video_id: "$_id", stevilo_besed: 1,
                stevilo_stavkov: { $arrayElemAt: ["$st.n", 0] } } },
  { $sort: { video_id: 1 } }
]));

izpis("0.2 Primer dokumenta iz zbirke besede (find)",
  db.besede.find({ video_id: "v01" }, { _id: 0 }).limit(3));

// indeksi za hitrejše poizvedbe
db.besede.createIndex({ video_id: 1, lema: 1 });
db.stavki.createIndex({ video_id: 1, sentence_id: 1 });

/* =============================================================================
   4.2 ZBIRKA videoposnetki  (insertMany)
   >>> PODATKE ZAMENJAJTE S SVOJIMI ŠTIRIMI VIDEI <<<
   ============================================================================= */
db.videoposnetki.deleteMany({});
db.videoposnetki.insertMany([
  { video_id: "v01", naslov: "Poročila ob 9h (8. 12. 2026)", datum: "2026-12-08", vrsta: "poročilo",
    vir: "RTV Slovenija", povezava: "https://365.rtvslo.si/arhiv/porocila/175270903", trajanje_min: 9,
    opis: "Jutranja TV poročila: volitve ministrskega predsednika Saške-Anhalta in AfD, ameriški ultimat o financiranju vlade, napetosti med Rusijo in Evropo, prestop poslanke v SDS, podražitev goriv, poraz rokometašic na EP in premiera predstave Changes." },
  { video_id: "v02", naslov: "Poročila ob 9h (11. 12. 2026)", datum: "2026-12-11", vrsta: "poročilo",
    vir: "RTV Slovenija", povezava: "https://365.rtvslo.si/arhiv/porocila/175271710", trajanje_min: 10,
    opis: "Jutranja TV poročila: vremenska napoved za konec tedna, novi izraelski premier Gadi Eisenkot, hiša Hospic na Sveti Gori, monografija o Floriančičevem zemljevidu Kranjske in smučarski skoki v Titisee-Neustadtu." },
  { video_id: "v03", naslov: "Mestne promenade: Slovenske Konjice", datum: "2026-11-24", vrsta: "dokumentarni film",
    vir: "RTV Slovenija", povezava: "https://365.rtvslo.si/arhiv/mestne-promenade/175094626", trajanje_min: 26,
    opis: "Dokumentarni kulturni potopis po Slovenskih Konjicah: legenda o sv. Juriju in zmaju, staro trško jedro, muzeja, nadžupnijska cerkev sv. Jurija, Stari grad in Žička kartuzija." },
  { video_id: "v04", naslov: "Mestne promenade: Gorica in Nova Gorica", datum: "2026-11-07", vrsta: "dokumentarni film",
    vir: "RTV Slovenija", povezava: "https://365.rtvslo.si/arhiv/mestne-promenade/175180136", trajanje_min: 49,
    opis: "Dokumentarni potopis po Gorici in Novi Gorici ob Evropski prestolnici kulture: goriški grad, stolnica, Travnik, slovenska prisotnost v Gorici, Kostanjevica z grobnico Burbonov in Ravnikarjeva zasnova Nove Gorice." }
]);
db.videoposnetki.createIndex({ video_id: 1 }, { unique: true });

izpis("4.2 Zbirka videoposnetki (find)", db.videoposnetki.find({}, { _id: 0 }));

const N = db.videoposnetki.countDocuments();        // število videov (4)

/* =============================================================================
   5.1 ANALIZA POGOSTOSTI BESED – 10 najpogostejših lem za vsak video
   ============================================================================= */
izpis("5.1 Najpogostejše leme (vsebinske besedne vrste)", db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  { $group: { _id: { video_id: "$video_id", lema: "$lema" }, stevilo: { $sum: 1 } } },
  { $sort: { "_id.video_id": 1, stevilo: -1, "_id.lema": 1 } },
  { $group: { _id: "$_id.video_id",
              besede: { $push: { lema: "$_id.lema", stevilo: "$stevilo" } } } },
  { $project: { _id: 0, video_id: "$_id", najpogostejse: { $slice: ["$besede", TOP] } } },
  { $sort: { video_id: 1 } }
]));

// Najpogostejše besede po kategorijah (samostalniki, glagoli, pridevniki, lastna imena)
izpis("5.1b Top 10 po besednih vrstah", db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  { $group: { _id: { video_id: "$video_id", pos: "$del_govora", lema: "$lema" },
              stevilo: { $sum: 1 } } },
  { $sort: { stevilo: -1, "_id.lema": 1 } },
  { $group: { _id: { video_id: "$_id.video_id", pos: "$_id.pos" },
              besede: { $push: { $concat: ["$_id.lema", " (", { $toString: "$stevilo" }, ")"] } } } },
  { $project: { _id: 0, video_id: "$_id.video_id", del_govora: "$_id.pos",
                top10: { $slice: ["$besede", TOP] } } },
  { $sort: { video_id: 1, del_govora: 1 } }
]));

/* =============================================================================
   5.2 TF-IDF
       TF  = pojavitve leme v videu / število vsebinskih besed v videu
       IDF = ln(N / DF),  DF = v koliko videih se lema pojavi
   Rezultat vseh lem shranimo v pomožno zbirko tfidf ($out).
   ============================================================================= */
db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  // TF – štetje pojavitev leme v posameznem videu
  { $group: { _id: { video_id: "$video_id", lema: "$lema" }, n: { $sum: 1 } } },
  // skupno število (vsebinskih) besed v videu
  { $group: { _id: "$_id.video_id", skupaj: { $sum: "$n" },
              leme: { $push: { lema: "$_id.lema", n: "$n" } } } },
  { $unwind: "$leme" },
  { $project: { _id: 0, video_id: "$_id", lema: "$leme.lema", n: "$leme.n",
                TF: { $divide: ["$leme.n", "$skupaj"] } } },
  // DF – v koliko različnih videih se lema pojavi
  { $group: { _id: "$lema", DF: { $sum: 1 },
              pojavitve: { $push: { video_id: "$video_id", n: "$n", TF: "$TF" } } } },
  { $unwind: "$pojavitve" },
  { $project: { _id: 0, lema: "$_id", video_id: "$pojavitve.video_id",
                n: "$pojavitve.n", TF: "$pojavitve.TF", DF: 1,
                IDF: { $ln: { $divide: [N, "$DF"] } } } },
  { $set: { TF_IDF: { $multiply: ["$TF", "$IDF"] } } },
  // rang znotraj videa ($documentNumber dovoli le en ključ – pri enakem TF-IDF odloča pogostost)
  { $set: { kljuc: { $add: ["$TF_IDF", { $multiply: ["$n", 1e-9] }] } } },
  { $setWindowFields: { partitionBy: "$video_id", sortBy: { kljuc: -1 },
                        output: { rang: { $documentNumber: {} } } } },
  { $out: "tfidf" }
]);

izpis("5.2 Top 10 TF-IDF za vsak video", db.tfidf.aggregate([
  { $match: { rang: { $lte: TOP } } },
  { $sort: { video_id: 1, rang: 1 } },
  { $group: { _id: "$video_id",
              kljucne: { $push: { lema: "$lema", n: "$n", DF: "$DF",
                                  TF_IDF: { $round: ["$TF_IDF", 5] } } } } },
  { $project: { _id: 0, video_id: "$_id", kljucne: 1 } },
  { $sort: { video_id: 1 } }
]));

// Primerjava: katere leme so v obeh seznamih (pogostost ∩ TF-IDF)
izpis("5.2b Prekrivanje top10 pogostosti in top10 TF-IDF", db.tfidf.aggregate([
  { $setWindowFields: { partitionBy: "$video_id", sortBy: { n: -1 },
                        output: { rang_pogostost: { $documentNumber: {} } } } },
  { $match: { $or: [ { rang_pogostost: { $lte: TOP } }, { rang: { $lte: TOP } } ] } },
  { $group: { _id: "$video_id",
              leme: { $push: { lema: "$lema", rp: "$rang_pogostost", rt: "$rang" } } } },
  { $project: {
      pogostost: { $map: { input: { $filter: { input: "$leme", cond: { $lte: ["$$this.rp", TOP] } } }, in: "$$this.lema" } },
      tfidf:     { $map: { input: { $filter: { input: "$leme", cond: { $lte: ["$$this.rt", TOP] } } }, in: "$$this.lema" } } } },
  { $project: { _id: 0, video_id: "$_id",
                v_obeh: { $setIntersection: ["$pogostost", "$tfidf"] },
                samo_pogostost: { $setDifference: ["$pogostost", "$tfidf"] },
                samo_tfidf: { $setDifference: ["$tfidf", "$pogostost"] } } },
  { $sort: { video_id: 1 } }
]));

/* =============================================================================
   6. SHRANJEVANJE REZULTATOV V ZBIRKO analize  ($merge)
   ============================================================================= */
db.analize.deleteMany({});
db.analize.createIndex({ video_id: 1 }, { unique: true });

db.tfidf.aggregate([
  { $match: { rang: { $lte: TOP } } },
  { $sort: { video_id: 1, rang: 1 } },
  { $group: { _id: "$video_id",
              kljucne_besede: { $push: { beseda: "$lema",
                                         ocena: { $round: ["$TF_IDF", 5] },
                                         TF: { $round: ["$TF", 5] },
                                         IDF: { $round: ["$IDF", 5] },
                                         pojavitve: "$n" } } } },
  { $project: { _id: 0, video_id: "$_id", metoda: "TF-IDF", kljucne_besede: 1,
                datum_analize: "$$NOW" } },
  { $merge: { into: "analize", on: "video_id", whenMatched: "merge", whenNotMatched: "insert" } }
]);

// dodamo še 10 najpogostejših lem (metoda pogostosti) – za primerjavo
db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  { $group: { _id: { video_id: "$video_id", lema: "$lema" }, stevilo: { $sum: 1 } } },
  { $sort: { stevilo: -1, "_id.lema": 1 } },
  { $group: { _id: "$_id.video_id", b: { $push: { beseda: "$_id.lema", stevilo: "$stevilo" } } } },
  { $project: { _id: 0, video_id: "$_id", najpogostejse_besede: { $slice: ["$b", TOP] } } },
  { $merge: { into: "analize", on: "video_id", whenMatched: "merge", whenNotMatched: "discard" } }
]);

/* =============================================================================
   5.3 DOLOČANJE VSEBINSKIH TEM
   a) tematski slovar (insertMany) – PRILAGODITE ga vsebini svojih videov
   b) samodejni predlog tem: presek top 20 TF-IDF lem s slovarjem
   c) končna odločitev in utemeljitev z updateOne (ročno)
   ============================================================================= */
db.teme_slovar.deleteMany({});
db.teme_slovar.insertMany([
  { tema: "politika",       leme: ["vlada", "minister", "parlament", "poslanec", "poslanski", "stranka", "volitve", "predsednik", "premier", "koalicija", "deželjen", "deželen", "glasovanje", "kongres", "članica", "politični"] },
  { tema: "mednarodni odnosi in vojna", leme: ["rusija", "ruski", "ukrajina", "ukrajinski", "kijev", "moskva", "nato", "ameriški", "nemčija", "izraelski", "izrael", "obveščevalen", "pogajanje", "sankcija", "napad", "gaza"] },
  { tema: "gospodarstvo",   leme: ["gorivo", "cena", "benzin", "cent", "trošarina", "denar", "financiranje", "podražiti", "gospodarski", "trgovina"] },
  { tema: "šport",          leme: ["tekma", "polčas", "prvenstvo", "trening", "ekipen", "skakalen", "gol", "zmaga", "poraz", "trener", "skakalka", "igra"] },
  { tema: "vreme",          leme: ["vreme", "temperatura", "dež", "megla", "veter", "sončen", "oblačnost", "fronta", "jasen", "razjasniti"] },
  { tema: "zdravstvo in socialna oskrba", leme: ["hospic", "palijativen", "oskrba", "umiranje", "umirajoč", "svojec", "bolnišnica", "prostovoljec", "žalovanje", "mreža"] },
  { tema: "gledališče in likovna umetnost", leme: ["oder", "kamera", "predstava", "drama", "uprizoritev", "igralec", "likoven", "slikar", "freska", "umetnik", "kipar", "razstava", "nasilje"] },
  { tema: "kulturna dediščina in zgodovina", leme: ["stoletje", "grad", "zgodovina", "dediščina", "spomenik", "star", "nekdan", "gotika", "barok", "romanika", "muzej", "legenda", "zemljevid", "floriančič", "vojna", "knjižnica"] },
  { tema: "sakralna arhitektura in religija", leme: ["cerkev", "cerkven", "kartuzija", "žički", "samostan", "kapela", "oltar", "župnik", "menih", "stolnica", "frančiškan", "kostanjevica"] },
  { tema: "mesto in urbanizem", leme: ["mesto", "mesten", "stavba", "trg", "blok", "urbanističen", "zasnova", "jedro", "arhitekt", "ulica", "konica", "koniški", "konjica"] },
  { tema: "meja in slovenska manjšina", leme: ["meja", "slovenec", "italijanski", "goriški", "gorica", "manjšina", "zamejstvo", "fašizem", "fašističen", "trgovski"] }
]);

izpis("5.3 Predlog tem (presek top 20 TF-IDF lem s tematskim slovarjem)", db.tfidf.aggregate([
  { $match: { rang: { $lte: 20 } } },
  { $group: { _id: "$video_id", leme: { $addToSet: "$lema" } } },
  { $lookup: {
      from: "teme_slovar",
      let: { kb: "$leme" },
      pipeline: [
        { $project: { _id: 0, tema: 1, zadetki: { $setIntersection: ["$leme", "$$kb"] } } },
        { $set: { st_zadetkov: { $size: "$zadetki" } } },
        { $match: { st_zadetkov: { $gt: 0 } } },
        { $sort: { st_zadetkov: -1 } }
      ],
      as: "predlog" } },
  { $project: { _id: 0, video_id: "$_id", predlog: 1 } },
  { $sort: { video_id: 1 } }
]));

// samodejno zapišemo predlagane teme v analize (teme z vsaj dvema zadetkoma)
db.tfidf.aggregate([
  { $match: { rang: { $lte: 20 } } },
  { $group: { _id: "$video_id", leme: { $addToSet: "$lema" } } },
  { $lookup: { from: "teme_slovar", let: { kb: "$leme" },
      pipeline: [
        { $project: { tema: 1, k: { $size: { $setIntersection: ["$leme", "$$kb"] } } } },
        { $match: { k: { $gte: 2 } } }, { $sort: { k: -1 } } ],
      as: "t" } },
  { $project: { _id: 0, video_id: "$_id", teme: "$t.tema" } },
  { $merge: { into: "analize", on: "video_id", whenMatched: "merge", whenNotMatched: "discard" } }
]);

// c) Končne teme in utemeljitev – ročni pregled samodejnega predloga (updateOne)
db.analize.updateOne({ video_id: "v01" }, { $set: {
  teme: ["politika", "mednarodni odnosi in vojna", "šport", "gledališče in likovna umetnost"],
  utemeljitev_tem: "Leme stranka, deželjen, poslanski, predsednik, Magdeburg, Zigmund kažejo na volitve v Saški-Anhaltu (politika); Rusija, Moskva, Kijev, ukrajinski, obveščevalen, ameriški na odnose Rusija–Evropa–ZDA; polčas in igra na rokometno tekmo; oder, kamera in nasilje na gledališko predstavo Changes. Samodejni predlog je spregledal gledališče, ker ima lema 'igra' dvojni pomen." } });
db.analize.updateOne({ video_id: "v02" }, { $set: {
  teme: ["zdravstvo in socialna oskrba", "vreme", "mednarodni odnosi in vojna", "kulturna dediščina in zgodovina", "šport"],
  utemeljitev_tem: "Hospic, palijativen, mreža in oskrba opisujejo prispevek o hiši Hospic; vreme in temperatura vremensko napoved; izraelski (premier Eisenkot) mednarodno novico; Floriančič in zemljevid prispevek o kartografski dediščini; trening, tekma in ekipen smučarske skoke. Poročila so tematsko razpršena, zato imajo več tem." } });
db.analize.updateOne({ video_id: "v03" }, { $set: {
  teme: ["kulturna dediščina in zgodovina", "sakralna arhitektura in religija", "mesto in urbanizem"],
  utemeljitev_tem: "Konica/koniški, stoletje, star, grad, gotika, jedro kažejo na zgodovinski potopis po Slovenskih Konjicah; kartuzija, žički, samostan, cerkev, cerkven na sakralno dediščino (Žička kartuzija, cerkev sv. Jurija). Konj/kon se nanaša na mestni grb in legendo." } });
db.analize.updateOne({ video_id: "v04" }, { $set: {
  teme: ["meja in slovenska manjšina", "mesto in urbanizem", "kulturna dediščina in zgodovina"],
  utemeljitev_tem: "Gorica, goriški, meja, slovenec, italijanski kažejo na življenje ob državni meji in slovensko prisotnost v Gorici; stavba, mesto, trg, blok, urbanističen, zasnova na nastanek Nove Gorice (Ravnikar); stoletje, vojna, likoven, Kostanjevica na zgodovino in umetnostno dediščino." } });

izpis("6. Zbirka analize", db.analize.find({}, { _id: 0 }).sort({ video_id: 1 }));

/* =============================================================================
   6b. POSODOBITEV ZBIRKE videoposnetki s ključnimi besedami in temami
       ($merge iz analize + primer z updateOne)
   ============================================================================= */
db.analize.aggregate([
  { $project: { _id: 0, video_id: 1, teme: 1,
                kljucne_besede: "$kljucne_besede.beseda" } },
  { $merge: { into: "videoposnetki", on: "video_id", whenMatched: "merge", whenNotMatched: "discard" } }
]);

// enako z updateOne (za vsak video posebej – pokaže uporabo updateOne)
db.analize.find().forEach(a => {
  db.videoposnetki.updateOne(
    { video_id: a.video_id },
    { $set: { kljucne_besede: a.kljucne_besede.map(k => k.beseda), teme: a.teme || [] } });
});

izpis("6b. Posodobljena zbirka videoposnetki", db.videoposnetki.find({}, { _id: 0 }));

/* =============================================================================
   5.4 OSTALE ANALIZE
   ============================================================================= */

// 5.4.1 Besedne vrste – deleži in razmerja NOUN:VERB, ADJ:NOUN
izpis("5.4.1 Struktura besednih vrst (%)", db.besede.aggregate([
  { $group: { _id: { video_id: "$video_id", pos: "$del_govora" }, n: { $sum: 1 } } },
  { $group: { _id: "$_id.video_id", skupaj: { $sum: "$n" },
              vrste: { $push: { k: "$_id.pos", v: "$n" } } } },
  { $project: { _id: 0, video_id: "$_id", skupaj: 1,
                delezi: { $arrayToObject: { $map: { input: "$vrste", as: "x", in: {
                  k: "$$x.k", v: { $round: [{ $multiply: [{ $divide: ["$$x.v", "$skupaj"] }, 100] }, 1] } } } } },
                st: { $arrayToObject: "$vrste" } } },
  { $project: { video_id: 1, skupaj: 1, delezi: 1,
                NOUN_VERB: { $round: [{ $divide: [{ $ifNull: ["$st.NOUN", 0] }, { $max: [{ $ifNull: ["$st.VERB", 0] }, 1] }] }, 2] },
                ADJ_NOUN:  { $round: [{ $divide: [{ $ifNull: ["$st.ADJ", 0] },  { $max: [{ $ifNull: ["$st.NOUN", 0] }, 1] }] }, 2] } } },
  { $sort: { video_id: 1 } }
]));

// 5.4.2 Dolžina stavkov po videih in po vrsti videa
izpis("5.4.2a Dolžina stavkov po videih", db.stavki.aggregate([
  { $group: { _id: { video_id: "$video_id", vrsta: "$tip_teksta" },
              st_stavkov: { $sum: 1 },
              povprecje: { $avg: "$stevilo_besed" },
              min: { $min: "$stevilo_besed" }, max: { $max: "$stevilo_besed" },
              std: { $stdDevPop: "$stevilo_besed" } } },
  { $project: { _id: 0, video_id: "$_id.video_id", vrsta: "$_id.vrsta", st_stavkov: 1, min: 1, max: 1,
                povprecje: { $round: ["$povprecje", 2] }, std: { $round: ["$std", 2] } } },
  { $sort: { video_id: 1 } }
]));

izpis("5.4.2b Dolžina stavkov po vrsti videa", db.stavki.aggregate([
  { $group: { _id: "$tip_teksta", povprecje: { $avg: "$stevilo_besed" },
              dolgi_stavki: { $sum: { $cond: [{ $gte: ["$stevilo_besed", 25] }, 1, 0] } },
              st_stavkov: { $sum: 1 } } },
  { $project: { _id: 0, vrsta: "$_id", st_stavkov: 1, povprecje: { $round: ["$povprecje", 2] },
                delez_dolgih_pct: { $round: [{ $multiply: [{ $divide: ["$dolgi_stavki", "$st_stavkov"] }, 100] }, 1] } } }
]));

// Povprečna dolžina besed (v znakih) po vrsti besedila
izpis("5.4.2c Povprečna dolžina besed po vrsti", db.besede.aggregate([
  { $group: { _id: "$tip_teksta", povp_dolzina: { $avg: { $strLenCP: "$beseda" } } } },
  { $project: { _id: 0, vrsta: "$_id", povp_dolzina: { $round: ["$povp_dolzina", 2] } } }
]));

// Leksikalna raznolikost: število različnih lem na 100 besed (TTR × 100)
izpis("5.4.2d Različne leme na 100 besed", db.besede.aggregate([
  { $group: { _id: "$video_id", besed: { $sum: 1 }, leme: { $addToSet: "$lema" } } },
  { $project: { _id: 0, video_id: "$_id", besed: 1, razlicnih_lem: { $size: "$leme" },
                lem_na_100: { $round: [{ $multiply: [{ $divide: [{ $size: "$leme" }, "$besed"] }, 100] }, 1] } } },
  { $sort: { video_id: 1 } }
]));

// 5.4.3 Primerjava besedišča – Jaccardov indeks skupnih lem med pari videov
izpis("5.4.3 Podobnost besedišča med pari videov (Jaccard)", db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  { $group: { _id: "$lema", videi: { $addToSet: "$video_id" } } },
  { $project: { a: "$videi", b: "$videi" } },
  { $unwind: "$a" }, { $unwind: "$b" },
  { $match: { $expr: { $lt: ["$a", "$b"] } } },
  { $group: { _id: { a: "$a", b: "$b" }, skupne: { $sum: 1 } } },
  { $lookup: { from: "besede", let: { a: "$_id.a", b: "$_id.b" },
      pipeline: [
        { $match: { $expr: { $and: [ { $in: ["$video_id", ["$$a", "$$b"]] },
                                     { $in: ["$del_govora", VSEBINSKE] } ] } } },
        { $group: { _id: "$lema" } }, { $count: "unija" } ],
      as: "u" } },
  { $project: { _id: 0, par: { $concat: ["$_id.a", " – ", "$_id.b"] }, skupne: 1,
                unija: { $arrayElemAt: ["$u.unija", 0] } } },
  { $set: { jaccard: { $round: [{ $divide: ["$skupne", "$unija"] }, 3] } } },
  { $sort: { jaccard: -1 } }
]));

// Najpogostejše besede v bližini (v istem stavku) izbrane leme – kolokacije
const CILJNA_LEMA = "slovenski";   // lema, ki se pojavi v vseh štirih videih
izpis("5.4.3b Besede v istem stavku kot '" + CILJNA_LEMA + "'", db.besede.aggregate([
  { $match: { lema: CILJNA_LEMA } },
  { $group: { _id: { video_id: "$video_id", sentence_id: "$sentence_id" } } },
  { $lookup: { from: "besede",
      let: { v: "$_id.video_id", s: "$_id.sentence_id" },
      pipeline: [ { $match: { $expr: { $and: [
                    { $eq: ["$video_id", "$$v"] }, { $eq: ["$sentence_id", "$$s"] },
                    { $ne: ["$lema", CILJNA_LEMA] }, { $in: ["$del_govora", VSEBINSKE] } ] } } } ],
      as: "sosedi" } },
  { $unwind: "$sosedi" },
  { $group: { _id: "$sosedi.lema", stevilo: { $sum: 1 } } },
  { $sort: { stevilo: -1, _id: 1 } }, { $limit: 15 }
]));

// 5.4.4 Vsebinski arhiv – glej poglavje 8 (iskanje po ključnih besedah in temah)

/* =============================================================================
   7. PRIMERJAVA VIDEOPOSNETKOV
   ============================================================================= */

// 7.1 Besede, ki se pojavijo v VSEH štirih videih (DF = N), po skupni pogostosti
izpis("7.1 Leme, prisotne v vseh videih", db.tfidf.aggregate([
  { $match: { DF: N } },
  { $group: { _id: "$lema", skupaj: { $sum: "$n" }, po_videih: { $push: { k: "$video_id", v: "$n" } } } },
  { $project: { _id: 0, lema: "$_id", skupaj: 1, po_videih: { $arrayToObject: "$po_videih" } } },
  { $sort: { skupaj: -1 } }, { $limit: 15 }
]));

// 7.2 Ključne besede, značilne samo za en video (ni jih med ključnimi besedami drugih)
izpis("7.2 Ključne besede, značilne samo za posamezen video", db.analize.aggregate([
  { $unwind: "$kljucne_besede" },
  { $group: { _id: "$kljucne_besede.beseda", videi: { $addToSet: "$video_id" } } },
  { $match: { videi: { $size: 1 } } },
  { $unwind: "$videi" },
  { $group: { _id: "$videi", samo_tu: { $push: "$_id" } } },
  { $project: { _id: 0, video_id: "$_id", samo_tu: 1, stevilo: { $size: "$samo_tu" } } },
  { $sort: { video_id: 1 } }
]));

// 7.3 Kateri videi imajo največ skupnih ključnih besed (top 20 TF-IDF, da je presek smiseln)
izpis("7.3 Skupne ključne besede med pari videov", db.tfidf.aggregate([
  { $match: { rang: { $lte: 20 }, DF: { $lt: N } } },
  { $group: { _id: "$video_id", kb: { $addToSet: "$lema" } } },
  { $lookup: { from: "tfidf", let: { v: "$_id", kb: "$kb" },
      pipeline: [
        { $match: { $expr: { $and: [ { $gt: ["$video_id", "$$v"] }, { $lte: ["$rang", 20] } ] } } },
        { $group: { _id: "$video_id", kb2: { $addToSet: "$lema" } } },
        { $project: { skupne: { $setIntersection: ["$kb2", "$$kb"] } } } ],
      as: "pari" } },
  { $unwind: "$pari" },
  { $project: { _id: 0, par: { $concat: ["$_id", " – ", "$pari._id"] },
                skupne: "$pari.skupne", stevilo: { $size: "$pari.skupne" } } },
  { $sort: { stevilo: -1 } }
]));

// 7.4 Ali imajo videi iste vrste podobne teme?
izpis("7.4 Teme po vrsti videa", db.videoposnetki.aggregate([
  { $unwind: "$teme" },
  { $group: { _id: { vrsta: "$vrsta", tema: "$teme" }, videi: { $push: "$video_id" } } },
  { $group: { _id: "$_id.vrsta",
              teme: { $push: { tema: "$_id.tema", videi: "$videi", st: { $size: "$videi" } } } } },
  { $project: { _id: 0, vrsta: "$_id", teme: 1,
                skupne_vsem_videom_vrste: { $filter: { input: "$teme", cond: { $gte: ["$$this.st", 2] } } } } }
]));

// 7.5 Besedišče poročil vs. dokumentarcev: skupne leme in značilne leme posamezne vrste
izpis("7.5a Skupne leme obeh vrst (najpogostejše)", db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  { $group: { _id: { lema: "$lema", vrsta: "$tip_teksta" }, n: { $sum: 1 } } },
  { $group: { _id: "$_id.lema", vrste: { $push: { k: "$_id.vrsta", v: "$n" } }, skupaj: { $sum: "$n" } } },
  { $match: { $expr: { $gte: [{ $size: "$vrste" }, 2] } } },
  { $project: { _id: 0, lema: "$_id", skupaj: 1, po_vrstah: { $arrayToObject: "$vrste" } } },
  { $sort: { skupaj: -1 } }, { $limit: 20 }
]));

izpis("7.5b Pogoste v eni vrsti, redke/odsotne v drugi", db.besede.aggregate([
  { $match: { del_govora: { $in: VSEBINSKE } } },
  { $group: { _id: "$tip_teksta", skupaj: { $sum: 1 }, leme: { $push: "$lema" } } },
  { $unwind: "$leme" },
  { $group: { _id: { vrsta: "$_id", lema: "$leme" }, n: { $sum: 1 }, skupaj: { $first: "$skupaj" } } },
  { $project: { vrsta: "$_id.vrsta", lema: "$_id.lema", n: 1,
                na_1000: { $multiply: [{ $divide: ["$n", "$skupaj"] }, 1000] } } },
  { $group: { _id: "$lema", vrste: { $push: { vrsta: "$vrsta", n: "$n", na_1000: "$na_1000" } } } },
  { $match: { "vrste.n": { $gte: 3 } } },
  { $project: { _id: 0, lema: "$_id",
                porocilo: { $ifNull: [{ $first: { $filter: { input: "$vrste", cond: { $eq: ["$$this.vrsta", "poročilo"] } } } }, { na_1000: 0 }] },
                dokumentarec: { $ifNull: [{ $first: { $filter: { input: "$vrste", cond: { $eq: ["$$this.vrsta", "dokumentarni film"] } } } }, { na_1000: 0 }] } } },
  { $project: { lema: 1,
                porocilo_na_1000: { $round: ["$porocilo.na_1000", 2] },
                dokumentarec_na_1000: { $round: ["$dokumentarec.na_1000", 2] },
                razlika: { $round: [{ $subtract: ["$dokumentarec.na_1000", "$porocilo.na_1000"] }, 2] } } },
  { $facet: {
      znacilno_za_dokumentarce: [ { $sort: { razlika: -1 } }, { $limit: 10 } ],
      znacilno_za_porocila:     [ { $sort: { razlika: 1 } },  { $limit: 10 } ] } }
]));

// 7.6 Ali seznam ključnih besed dobro opisuje vsebino? – pokritost stavkov s ključnimi besedami
izpis("7.6 Delež stavkov, ki vsebujejo vsaj eno ključno besedo", db.analize.aggregate([
  { $project: { video_id: 1, kb: "$kljucne_besede.beseda" } },
  { $lookup: { from: "besede", let: { v: "$video_id", kb: "$kb" },
      pipeline: [
        { $match: { $expr: { $eq: ["$video_id", "$$v"] } } },
        { $group: { _id: "$sentence_id",
                    ima_kb: { $max: { $cond: [{ $in: ["$lema", "$$kb"] }, 1, 0] } } } },
        { $group: { _id: null, stavki: { $sum: 1 }, s_kb: { $sum: "$ima_kb" } } } ],
      as: "p" } },
  { $unwind: "$p" },
  { $project: { _id: 0, video_id: 1, stavkov: "$p.stavki", s_kljucno_besedo: "$p.s_kb",
                pokritost_pct: { $round: [{ $multiply: [{ $divide: ["$p.s_kb", "$p.stavki"] }, 100] }, 1] } } },
  { $sort: { video_id: 1 } }
]));

/* =============================================================================
   8. ISKANJE PO VSEBINI ARHIVA  (zbirka videoposnetki)
   >>> vrednosti spremenljivk prilagodite svojim temam/ključnim besedam <<<
   ============================================================================= */
const ISKANA_TEMA = "kulturna dediščina in zgodovina";
const ISKANE_BESEDE = ["grad", "cerkev", "meja", "vlada"];
const OD = "2026-11-01", DO = "2026-11-30";

// 8.1 Vsi videi, ki obravnavajo izbrano temo
izpis("8.1 Videi s temo '" + ISKANA_TEMA + "'",
  db.videoposnetki.find({ teme: ISKANA_TEMA }, { _id: 0, video_id: 1, naslov: 1, teme: 1 }));

// 8.2 Videi, ki vsebujejo vsaj eno od izbranih ključnih besed
izpis("8.2 Videi z vsaj eno od ključnih besed " + ISKANE_BESEDE,
  db.videoposnetki.find({ kljucne_besede: { $in: ISKANE_BESEDE } },
                        { _id: 0, video_id: 1, naslov: 1, kljucne_besede: 1 }));

// 8.3 Videi, ki imajo skupne ključne besede z izbranim videom (v03), razvrščeni po številu skupnih
izpis("8.3 Videi s skupnimi ključnimi besedami z v03", db.videoposnetki.aggregate([
  { $match: { video_id: "v03" } },
  { $lookup: { from: "videoposnetki", let: { kb: "$kljucne_besede" },
      pipeline: [
        { $match: { video_id: { $ne: "v03" } } },
        { $project: { _id: 0, video_id: 1, naslov: 1,
                      skupne: { $setIntersection: ["$kljucne_besede", "$$kb"] } } },
        { $set: { st_skupnih: { $size: "$skupne" } } },
        { $match: { st_skupnih: { $gt: 0 } } },
        { $sort: { st_skupnih: -1 } } ],
      as: "podobni" } },
  { $project: { _id: 0, video_id: 1, podobni: 1 } }
]));

// 8.4 Videi z izbrano temo, nastali v izbranem obdobju
izpis("8.4 Tema '" + ISKANA_TEMA + "' v obdobju " + OD + " – " + DO,
  db.videoposnetki.find({ teme: ISKANA_TEMA, datum: { $gte: OD, $lte: DO } },
                        { _id: 0, video_id: 1, naslov: 1, datum: 1 }).sort({ datum: 1 }));

// 8.5 Videi določene vrste, ki obravnavajo izbrano temo
izpis("8.5 Dokumentarci s temo '" + ISKANA_TEMA + "'",
  db.videoposnetki.find({ vrsta: "dokumentarni film", teme: ISKANA_TEMA },
                        { _id: 0, video_id: 1, naslov: 1, vrsta: 1, teme: 1 }));

// 8.6 Iskanje po celotnem prepisu: kateri video največkrat omenja izbrane leme (rangirano)
izpis("8.6 Rangiranje videov po pojavitvah iskanih lem v prepisu", db.besede.aggregate([
  { $match: { lema: { $in: ISKANE_BESEDE } } },
  { $group: { _id: "$video_id", zadetki: { $sum: 1 }, najdene: { $addToSet: "$lema" } } },
  { $lookup: { from: "videoposnetki", localField: "_id", foreignField: "video_id", as: "v" } },
  { $unwind: "$v" },
  { $project: { _id: 0, video_id: "$_id", naslov: "$v.naslov", zadetki: 1, najdene: 1 } },
  { $sort: { zadetki: -1 } }
]));

// 8.7 Polnotekstno iskanje (text index) po naslovu, opisu, ključnih besedah in temah
db.videoposnetki.createIndex(
  { naslov: "text", opis: "text", kljucne_besede: "text", teme: "text" },
  { default_language: "none", name: "iskanje_vsebina" });
izpis("8.7 Polnotekstno iskanje: '" + ISKANE_BESEDE.join(" ") + "'",
  db.videoposnetki.find({ $text: { $search: ISKANE_BESEDE.join(" ") } },
                        { _id: 0, video_id: 1, naslov: 1, ocena: { $meta: "textScore" } })
                  .sort({ ocena: { $meta: "textScore" } }));

print("\n*** Konec skripte ***");
