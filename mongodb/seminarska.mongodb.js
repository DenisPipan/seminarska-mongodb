// Seminarska naloga: vsebinska analiza videoposnetkov
// Prej je treba uvoziti zbirki besede in stavki.
// Prvič poženi vse po vrsti, potem dela tudi vsak ukaz posebej.

// 0.1 preverim uvoz
use("seminarska");
print("Število besed in stavkov");
printjson(db.besede.aggregate([
  { $group: { _id: "$video_id", stevilo_besed: { $sum: 1 } } },
  { $lookup: {
      from: "stavki",
      let: { v: "$_id" },
      pipeline: [ { $match: { $expr: { $eq: ["$video_id", "$$v"] } } }, { $count: "n" } ],
      as: "st" } },
  { $project: { _id: 0, video_id: "$_id", stevilo_besed: 1,
                stevilo_stavkov: { $arrayElemAt: ["$st.n", 0] } } },
  { $sort: { video_id: 1 } }
]).toArray());

// 0.2 primer dokumenta
use("seminarska");
print("Primer besede");
printjson(db.besede.find({ video_id: "v01" }, { _id: 0 }).limit(3).toArray());

// indeksa za hitrejše poizvedbe
use("seminarska");
db.besede.createIndex({ video_id: 1, lema: 1 });

use("seminarska");
db.stavki.createIndex({ video_id: 1, sentence_id: 1 });

// 4.2 podatki o videih
use("seminarska");
db.videoposnetki.deleteMany({});

use("seminarska");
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

// vsak video je v zbirki samo enkrat
use("seminarska");
db.videoposnetki.createIndex({ video_id: 1 }, { unique: true });

// 4.2 pregled vnesenih videov
use("seminarska");
print("Videoposnetki");
printjson(db.videoposnetki.find({}, { _id: 0 }).toArray());

// 5.1 10 najpogostejših lem za vsak video
use("seminarska");
print("Najpogostejše leme");
printjson(db.besede.aggregate([
  { $match: { del_govora: { $in: ["NOUN", "PROPN", "ADJ", "VERB"] } } },
  { $group: { _id: { video_id: "$video_id", lema: "$lema" }, stevilo: { $sum: 1 } } },
  { $sort: { "_id.video_id": 1, stevilo: -1, "_id.lema": 1 } },
  { $group: { _id: "$_id.video_id",
              besede: { $push: { lema: "$_id.lema", stevilo: "$stevilo" } } } },
  { $project: { _id: 0, video_id: "$_id", najpogostejse: { $slice: ["$besede", 10] } } },
  { $sort: { video_id: 1 } }
]).toArray());

// 5.1b samostalniki, glagoli, pridevniki in lastna imena posebej
use("seminarska");
print("Top 10 po besednih vrstah");
printjson(db.besede.aggregate([
  { $match: { del_govora: { $in: ["NOUN", "PROPN", "ADJ", "VERB"] } } },
  { $group: { _id: { video_id: "$video_id", pos: "$del_govora", lema: "$lema" },
              stevilo: { $sum: 1 } } },
  { $sort: { stevilo: -1, "_id.lema": 1 } },
  { $group: { _id: { video_id: "$_id.video_id", pos: "$_id.pos" },
              besede: { $push: { $concat: ["$_id.lema", " (", { $toString: "$stevilo" }, ")"] } } } },
  { $project: { _id: 0, video_id: "$_id.video_id", del_govora: "$_id.pos",
                top10: { $slice: ["$besede", 10] } } },
  { $sort: { video_id: 1, del_govora: 1 } }
]).toArray());

// 5.2 izračun TF-IDF, rezultat gre v zbirko tfidf
// TF = pojavitve leme / vse vsebinske besede v videu, IDF = ln(4 / DF)
use("seminarska");
db.besede.aggregate([
  { $match: { del_govora: { $in: ["NOUN", "PROPN", "ADJ", "VERB"] } } },
  // pojavitve leme v videu
  { $group: { _id: { video_id: "$video_id", lema: "$lema" }, n: { $sum: 1 } } },
  // vse vsebinske besede v videu
  { $group: { _id: "$_id.video_id", skupaj: { $sum: "$n" },
              leme: { $push: { lema: "$_id.lema", n: "$n" } } } },
  { $unwind: "$leme" },
  { $project: { _id: 0, video_id: "$_id", lema: "$leme.lema", n: "$leme.n",
                TF: { $divide: ["$leme.n", "$skupaj"] } } },
  // DF: v koliko videih je lema
  { $group: { _id: "$lema", DF: { $sum: 1 },
              pojavitve: { $push: { video_id: "$video_id", n: "$n", TF: "$TF" } } } },
  { $unwind: "$pojavitve" },
  { $project: { _id: 0, lema: "$_id", video_id: "$pojavitve.video_id",
                n: "$pojavitve.n", TF: "$pojavitve.TF", DF: 1,
                IDF: { $ln: { $divide: [4, "$DF"] } } } },
  { $set: { TF_IDF: { $multiply: ["$TF", "$IDF"] } } },
  // rang v videu, pri enaki oceni odloča abeceda
  { $set: { kljuc: { ocena: { $multiply: [-1, "$TF_IDF"] }, lema: "$lema" } } },
  { $setWindowFields: { partitionBy: "$video_id", sortBy: { kljuc: 1 },
                        output: { rang: { $documentNumber: {} } } } },
  { $out: "tfidf" }
]);

// 5.2 10 besed z najvišjim TF-IDF
use("seminarska");
print("Top 10 TF-IDF");
printjson(db.tfidf.aggregate([
  { $match: { rang: { $lte: 10 } } },
  { $sort: { video_id: 1, rang: 1 } },
  { $group: { _id: "$video_id",
              kljucne: { $push: { lema: "$lema", n: "$n", DF: "$DF",
                                  TF_IDF: { $round: ["$TF_IDF", 5] } } } } },
  { $project: { _id: 0, video_id: "$_id", kljucne: 1 } },
  { $sort: { video_id: 1 } }
]).toArray());

// 5.2b katere leme so v obeh seznamih
use("seminarska");
print("Primerjava pogostosti in TF-IDF");
printjson(db.tfidf.aggregate([
  { $set: { kljuc_n: { n: { $multiply: [-1, "$n"] }, lema: "$lema" } } },
  { $setWindowFields: { partitionBy: "$video_id", sortBy: { kljuc_n: 1 },
                        output: { rang_pogostost: { $documentNumber: {} } } } },
  { $match: { $or: [ { rang_pogostost: { $lte: 10 } }, { rang: { $lte: 10 } } ] } },
  { $group: { _id: "$video_id",
              leme: { $push: { lema: "$lema", rp: "$rang_pogostost", rt: "$rang" } } } },
  { $project: {
      pogostost: { $map: { input: { $filter: { input: "$leme", cond: { $lte: ["$$this.rp", 10] } } }, in: "$$this.lema" } },
      tfidf:     { $map: { input: { $filter: { input: "$leme", cond: { $lte: ["$$this.rt", 10] } } }, in: "$$this.lema" } } } },
  { $project: { _id: 0, video_id: "$_id",
                v_obeh: { $setIntersection: ["$pogostost", "$tfidf"] },
                samo_pogostost: { $setDifference: ["$pogostost", "$tfidf"] },
                samo_tfidf: { $setDifference: ["$tfidf", "$pogostost"] } } },
  { $sort: { video_id: 1 } }
]).toArray());

// 6. shranjevanje v zbirko analize
use("seminarska");
db.analize.deleteMany({});

use("seminarska");
db.analize.createIndex({ video_id: 1 }, { unique: true });

// ključne besede z ocenami
use("seminarska");
db.tfidf.aggregate([
  { $match: { rang: { $lte: 10 } } },
  { $sort: { video_id: 1, rang: 1 } },
  { $group: { _id: "$video_id",
              kljucne_besede: { $push: { beseda: "$lema", ocena: { $round: ["$TF_IDF", 4] } } } } },
  { $project: { _id: 0, video_id: "$_id", metoda: "TF-IDF", kljucne_besede: 1 } },
  { $merge: { into: "analize", on: "video_id" } }
]);

// 5.3 slovar tem, sestavljen po vsebini videov
use("seminarska");
db.teme_slovar.deleteMany({});

use("seminarska");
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

// 5.3 predlog tem: presek top 20 TF-IDF lem s slovarjem
use("seminarska");
print("Predlog tem");
printjson(db.tfidf.aggregate([
  { $match: { rang: { $lte: 20 } } },
  { $group: { _id: "$video_id", leme: { $addToSet: "$lema" } } },
  { $lookup: {
      from: "teme_slovar",
      let: { kb: "$leme" },
      pipeline: [
        { $project: { _id: 0, tema: 1, zadetki: { $setIntersection: ["$leme", "$$kb"] } } },
        { $set: { st_zadetkov: { $size: "$zadetki" } } },
        { $match: { st_zadetkov: { $gt: 0 } } },
        { $sort: { st_zadetkov: -1, tema: 1 } }
      ],
      as: "predlog" } },
  { $project: { _id: 0, video_id: "$_id", predlog: 1 } },
  { $sort: { video_id: 1 } }
]).toArray());

// teme z vsaj dvema zadetkoma zapišem v analize
use("seminarska");
db.tfidf.aggregate([
  { $match: { rang: { $lte: 20 } } },
  { $group: { _id: "$video_id", leme: { $addToSet: "$lema" } } },
  { $lookup: { from: "teme_slovar", let: { kb: "$leme" },
      pipeline: [
        { $project: { tema: 1, k: { $size: { $setIntersection: ["$leme", "$$kb"] } } } },
        { $match: { k: { $gte: 2 } } }, { $sort: { k: -1, tema: 1 } } ],
      as: "t" } },
  { $project: { _id: 0, video_id: "$_id", teme: "$t.tema" } },
  { $merge: { into: "analize", on: "video_id", whenMatched: "merge", whenNotMatched: "discard" } }
]);

// končne teme in utemeljitev, pregledano ročno
use("seminarska");
db.analize.updateOne({ video_id: "v01" }, { $set: {
  teme: ["politika", "mednarodni odnosi in vojna", "šport", "gledališče in likovna umetnost"],
  utemeljitev_tem: "Leme stranka, deželjen, poslanski, predsednik, Magdeburg, Zigmund kažejo na volitve v Saški-Anhaltu (politika); Moskva, Kijev, Nemčija, obveščevalen, ameriški na odnose Rusija–Evropa–ZDA; oder, kamera, empatija in nasilje na gledališko predstavo Changes. Šport je dodan ročno: samodejni predlog ima zanj le en zadetek (igra), prispevek o rokometni tekmi pa je v poročilih." } });

use("seminarska");
db.analize.updateOne({ video_id: "v02" }, { $set: {
  teme: ["zdravstvo in socialna oskrba", "vreme", "mednarodni odnosi in vojna", "kulturna dediščina in zgodovina", "šport"],
  utemeljitev_tem: "Hospic, palijativen in mreža opisujejo prispevek o hiši Hospic; vreme in temperatura vremensko napoved; izraelski (premier Eisenkot) mednarodno novico (en zadetek, tema dodana ročno); Floriančič in zemljevid prispevek o kartografski dediščini; trening in ekipen smučarske skoke. Poročila so tematsko razpršena, zato imajo več tem." } });

use("seminarska");
db.analize.updateOne({ video_id: "v03" }, { $set: {
  teme: ["kulturna dediščina in zgodovina", "sakralna arhitektura in religija", "mesto in urbanizem"],
  utemeljitev_tem: "Konica/koniški, stoletje, star, grad, gotika, jedro kažejo na zgodovinski potopis po Slovenskih Konjicah; kartuzija, žički, samostan, cerkev, cerkven na sakralno dediščino (Žička kartuzija, cerkev sv. Jurija). Konj/kon se nanaša na mestni grb in legendo." } });

use("seminarska");
db.analize.updateOne({ video_id: "v04" }, { $set: {
  teme: ["meja in slovenska manjšina", "mesto in urbanizem", "kulturna dediščina in zgodovina"],
  utemeljitev_tem: "Gorica, goriški, meja, slovenec, italijanski kažejo na življenje ob državni meji in slovensko prisotnost v Gorici; stavba, mesto, trg, blok, urbanističen, zasnova na nastanek Nove Gorice (Ravnikar); stoletje, vojna, likoven, Kostanjevica na zgodovino in umetnostno dediščino." } });

// 6. primer shranjene analize (prve 3 ključne besede)
use("seminarska");
print("Analize");
printjson(db.analize.find({ video_id: "v01" },
  { _id: 0, video_id: 1, metoda: 1, teme: 1, kljucne_besede: { $slice: 3 } }).toArray());

// 6b. ključne besede in teme dodam v videoposnetki
use("seminarska");
db.analize.aggregate([
  { $project: { _id: 0, video_id: 1, teme: 1,
                kljucne_besede: "$kljucne_besede.beseda" } },
  { $merge: { into: "videoposnetki", on: "video_id", whenMatched: "merge", whenNotMatched: "discard" } }
]);

// isto še z updateOne
use("seminarska");
db.analize.find().forEach(a => {
  db.videoposnetki.updateOne(
    { video_id: a.video_id },
    { $set: { kljucne_besede: a.kljucne_besede.map(k => k.beseda), teme: a.teme || [] } });
});

// 6b. videoposnetki po posodobitvi
use("seminarska");
print("Videoposnetki s temami");
printjson(db.videoposnetki.find({}, { _id: 0 }).toArray());

// 5.4.1 deleži besednih vrst, razmerji NOUN:VERB in ADJ:NOUN
use("seminarska");
print("Besedne vrste");
printjson(db.besede.aggregate([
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
]).toArray());

// 5.4.2a dolžina stavkov po videih
use("seminarska");
print("Dolžina stavkov");
printjson(db.stavki.aggregate([
  { $group: { _id: { video_id: "$video_id", vrsta: "$tip_teksta" },
              st_stavkov: { $sum: 1 },
              povprecje: { $avg: "$stevilo_besed" },
              min: { $min: "$stevilo_besed" }, max: { $max: "$stevilo_besed" },
              std: { $stdDevPop: "$stevilo_besed" } } },
  { $project: { _id: 0, video_id: "$_id.video_id", vrsta: "$_id.vrsta", st_stavkov: 1, min: 1, max: 1,
                povprecje: { $round: ["$povprecje", 2] }, std: { $round: ["$std", 2] } } },
  { $sort: { video_id: 1 } }
]).toArray());

// 5.4.2b poročila in dokumentarci, dolgi stavki imajo vsaj 25 besed
use("seminarska");
print("Dolžina stavkov po vrsti");
printjson(db.stavki.aggregate([
  { $group: { _id: "$tip_teksta", povprecje: { $avg: "$stevilo_besed" },
              dolgi_stavki: { $sum: { $cond: [{ $gte: ["$stevilo_besed", 25] }, 1, 0] } },
              st_stavkov: { $sum: 1 } } },
  { $project: { _id: 0, vrsta: "$_id", st_stavkov: 1, povprecje: { $round: ["$povprecje", 2] },
                delez_dolgih_pct: { $round: [{ $multiply: [{ $divide: ["$dolgi_stavki", "$st_stavkov"] }, 100] }, 1] } } }
]).toArray());

// 5.4.2c povprečna dolžina besed v znakih
use("seminarska");
print("Dolžina besed");
printjson(db.besede.aggregate([
  { $group: { _id: "$tip_teksta", povp_dolzina: { $avg: { $strLenCP: "$beseda" } } } },
  { $project: { _id: 0, vrsta: "$_id", povp_dolzina: { $round: ["$povp_dolzina", 2] } } }
]).toArray());

// 5.4.2d koliko različnih lem je na 100 besed
use("seminarska");
print("Različne leme na 100 besed");
printjson(db.besede.aggregate([
  { $group: { _id: "$video_id", besed: { $sum: 1 }, leme: { $addToSet: "$lema" } } },
  { $project: { _id: 0, video_id: "$_id", besed: 1, razlicnih_lem: { $size: "$leme" },
                lem_na_100: { $round: [{ $multiply: [{ $divide: [{ $size: "$leme" }, "$besed"] }, 100] }, 1] } } },
  { $sort: { video_id: 1 } }
]).toArray());

// 5.4.3 Jaccardov indeks za vsak par videov
use("seminarska");
print("Podobnost besedišča");
printjson(db.besede.aggregate([
  { $match: { del_govora: { $in: ["NOUN", "PROPN", "ADJ", "VERB"] } } },
  { $group: { _id: "$lema", videi: { $addToSet: "$video_id" } } },
  { $project: { a: "$videi", b: "$videi" } },
  { $unwind: "$a" }, { $unwind: "$b" },
  { $match: { $expr: { $lt: ["$a", "$b"] } } },
  { $group: { _id: { a: "$a", b: "$b" }, skupne: { $sum: 1 } } },
  { $lookup: { from: "besede", let: { a: "$_id.a", b: "$_id.b" },
      pipeline: [
        { $match: { $expr: { $and: [ { $in: ["$video_id", ["$$a", "$$b"]] },
                                     { $in: ["$del_govora", ["NOUN", "PROPN", "ADJ", "VERB"]] } ] } } },
        { $group: { _id: "$lema" } }, { $count: "unija" } ],
      as: "u" } },
  { $project: { _id: 0, par: { $concat: ["$_id.a", " – ", "$_id.b"] }, skupne: 1,
                unija: { $arrayElemAt: ["$u.unija", 0] } } },
  { $set: { jaccard: { $round: [{ $divide: ["$skupne", "$unija"] }, 3] } } },
  { $sort: { jaccard: -1 } }
]).toArray());

// 5.4.3b besede v istem stavku kot lema slovenski
use("seminarska");
print("Besede ob lemi slovenski");
printjson(db.besede.aggregate([
  { $match: { lema: "slovenski" } },
  { $group: { _id: { video_id: "$video_id", sentence_id: "$sentence_id" } } },
  { $lookup: { from: "besede",
      let: { v: "$_id.video_id", s: "$_id.sentence_id" },
      pipeline: [ { $match: { $expr: { $and: [
                    { $eq: ["$video_id", "$$v"] }, { $eq: ["$sentence_id", "$$s"] },
                    { $ne: ["$lema", "slovenski"] }, { $in: ["$del_govora", ["NOUN", "PROPN", "ADJ", "VERB"]] } ] } } } ],
      as: "sosedi" } },
  { $unwind: "$sosedi" },
  { $group: { _id: "$sosedi.lema", stevilo: { $sum: 1 } } },
  { $sort: { stevilo: -1, _id: 1 } }, { $limit: 15 }
]).toArray());

// 7.1 leme, ki so v vseh štirih videih
use("seminarska");
print("Skupne leme");
printjson(db.tfidf.aggregate([
  { $match: { DF: 4 } },
  { $group: { _id: "$lema", skupaj: { $sum: "$n" }, po_videih: { $push: { k: "$video_id", v: "$n" } } } },
  { $project: { _id: 0, lema: "$_id", skupaj: 1, po_videih: { $arrayToObject: "$po_videih" } } },
  { $sort: { skupaj: -1, lema: 1 } }, { $limit: 15 }
]).toArray());

// 7.2 ključne besede, ki jih ima samo en video
use("seminarska");
print("Značilne ključne besede");
printjson(db.analize.aggregate([
  { $unwind: "$kljucne_besede" },
  { $group: { _id: "$kljucne_besede.beseda", videi: { $addToSet: "$video_id" } } },
  { $match: { videi: { $size: 1 } } },
  { $unwind: "$videi" },
  { $group: { _id: "$videi", samo_tu: { $push: "$_id" } } },
  { $project: { _id: 0, video_id: "$_id", samo_tu: 1, stevilo: { $size: "$samo_tu" } } },
  { $sort: { video_id: 1 } }
]).toArray());

// 7.3 skupne ključne besede po parih (top 20)
use("seminarska");
print("Skupne ključne besede");
printjson(db.tfidf.aggregate([
  { $match: { rang: { $lte: 20 }, DF: { $lt: 4 } } },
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
]).toArray());

// 7.4 ali imajo videi iste vrste podobne teme
use("seminarska");
print("Teme po vrsti videa");
printjson(db.videoposnetki.aggregate([
  { $unwind: "$teme" },
  { $group: { _id: { vrsta: "$vrsta", tema: "$teme" }, videi: { $push: "$video_id" } } },
  { $group: { _id: "$_id.vrsta",
              teme: { $push: { tema: "$_id.tema", videi: "$videi", st: { $size: "$videi" } } } } },
  { $project: { _id: 0, vrsta: "$_id", teme: 1,
                skupne_vsem_videom_vrste: { $filter: { input: "$teme", cond: { $gte: ["$$this.st", 2] } } } } }
]).toArray());

// 7.5a leme, ki so v poročilih in dokumentarcih
use("seminarska");
print("Skupne leme obeh vrst");
printjson(db.besede.aggregate([
  { $match: { del_govora: { $in: ["NOUN", "PROPN", "ADJ", "VERB"] } } },
  { $group: { _id: { lema: "$lema", vrsta: "$tip_teksta" }, n: { $sum: 1 } } },
  { $group: { _id: "$_id.lema", vrste: { $push: { k: "$_id.vrsta", v: "$n" } }, skupaj: { $sum: "$n" } } },
  { $match: { $expr: { $gte: [{ $size: "$vrste" }, 2] } } },
  { $project: { _id: 0, lema: "$_id", skupaj: 1, po_vrstah: { $arrayToObject: "$vrste" } } },
  { $sort: { skupaj: -1, lema: 1 } }, { $limit: 20 }
]).toArray());

// 7.5b pogoste v eni vrsti, redke v drugi (na 1000 besed)
use("seminarska");
print("Razlike med vrstama");
printjson(db.besede.aggregate([
  { $match: { del_govora: { $in: ["NOUN", "PROPN", "ADJ", "VERB"] } } },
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
      znacilno_za_dokumentarce: [ { $sort: { razlika: -1, lema: 1 } }, { $limit: 10 } ],
      znacilno_za_porocila:     [ { $sort: { razlika: 1, lema: 1 } },  { $limit: 10 } ] } }
]).toArray());

// 7.6 koliko stavkov vsebuje vsaj eno ključno besedo
use("seminarska");
print("Pokritost stavkov");
printjson(db.analize.aggregate([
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
]).toArray());

// 8.1 videi z izbrano temo
use("seminarska");
print("Videi po temi");
printjson(db.videoposnetki.find({ teme: "kulturna dediščina in zgodovina" }, { _id: 0, video_id: 1, naslov: 1, teme: 1 }).toArray());

// 8.2 vsaj ena od ključnih besed
use("seminarska");
print("Videi po ključnih besedah");
printjson(db.videoposnetki.find({ kljucne_besede: { $in: ["grad", "cerkev", "meja", "vlada"] } },
                        { _id: 0, video_id: 1, naslov: 1, kljucne_besede: 1 }).toArray());

// 8.3 videi s skupnimi ključnimi besedami z v03
use("seminarska");
print("Podobni videi");
printjson(db.videoposnetki.aggregate([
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
]).toArray());

// 8.4 tema v izbranem obdobju
use("seminarska");
print("Tema in obdobje");
printjson(db.videoposnetki.find({ teme: "kulturna dediščina in zgodovina", datum: { $gte: "2026-11-01", $lte: "2026-11-30" } },
                        { _id: 0, video_id: 1, naslov: 1, datum: 1 }).sort({ datum: 1 }).toArray());

// 8.5 dokumentarci z izbrano temo
use("seminarska");
print("Vrsta in tema");
printjson(db.videoposnetki.find({ vrsta: "dokumentarni film", teme: "kulturna dediščina in zgodovina" },
                        { _id: 0, video_id: 1, naslov: 1, vrsta: 1, teme: 1 }).toArray());

// 8.6 kolikokrat se iskane leme pojavijo v prepisu
use("seminarska");
print("Zadetki v prepisih");
printjson(db.besede.aggregate([
  { $match: { lema: { $in: ["grad", "cerkev", "meja", "vlada"] } } },
  { $group: { _id: "$video_id", zadetki: { $sum: 1 }, najdene: { $addToSet: "$lema" } } },
  { $lookup: { from: "videoposnetki", localField: "_id", foreignField: "video_id", as: "v" } },
  { $unwind: "$v" },
  { $project: { _id: 0, video_id: "$_id", naslov: "$v.naslov", zadetki: 1, najdene: 1 } },
  { $sort: { zadetki: -1 } }
]).toArray());

// 8.7 besedilni indeks
use("seminarska");
db.videoposnetki.createIndex(
  { naslov: "text", opis: "text", kljucne_besede: "text", teme: "text" },
  { default_language: "none", name: "iskanje_vsebina" });

// 8.7 iskanje po naslovu, opisu, ključnih besedah in temah
use("seminarska");
print("Iskanje po besedilu");
printjson(db.videoposnetki.find({ $text: { $search: "grad cerkev meja vlada" } },
                        { _id: 0, video_id: 1, naslov: 1, ocena: { $meta: "textScore" } })
                  .sort({ ocena: { $meta: "textScore" } }).toArray());
