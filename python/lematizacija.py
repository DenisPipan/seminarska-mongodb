"""
Lematizacija prepisov videoposnetkov s knjižnico CLASSLA.

Na podlagi programa iz navodil, razširjeno tako, da:
  * obdela vse štiri videoposnetke naenkrat (seznam VIDEI spodaj),
  * iz besedila odstrani časovne oznake in številke vrstic (če je prepis izvožen iz SRT/CSV),
  * za vsak video ustvari besede_vXX.json in stavki_vXX.json,
  * ustvari tudi združeni datoteki besede.json in stavki.json (za en sam uvoz v MongoDB).

Zagon (v aktiviranem virtualnem okolju, v mapi python/):
    pip install classla
    python lematizacija.py
"""
import json
import re
from pathlib import Path

import classla

# ---------------------------------------------------------------------------
# 1) NASTAVITVE – vpišite svoje datoteke in podatke o videih
#    video_id naj bo povsod enak (male črke), npr. "v01" – tudi v zbirki videoposnetki!
# ---------------------------------------------------------------------------
MAPA_PREPISI = Path(__file__).parent.parent / "prepisi"     # tu so .txt datoteke
MAPA_IZHOD = Path(__file__).parent.parent / "podatki"       # sem se zapišejo JSON-i

VIDEI = [
    # v01 – Poročila ob 9h (8. 12. 2026), v02 – Poročila ob 9h (11. 12. 2026)
    # v03 – Mestne promenade: Slovenske Konjice, v04 – Mestne promenade: Gorica in Nova Gorica
    {"video_id": "v01", "datoteka": "v01.txt", "tip_teksta": "poročilo",          "vir": "RTV Slovenija"},
    {"video_id": "v02", "datoteka": "v02.txt", "tip_teksta": "poročilo",          "vir": "RTV Slovenija"},
    {"video_id": "v03", "datoteka": "v03.txt", "tip_teksta": "dokumentarni film", "vir": "RTV Slovenija"},
    {"video_id": "v04", "datoteka": "v04.txt", "tip_teksta": "dokumentarni film", "vir": "RTV Slovenija"},
]

# classla.download("sl")  # odkomentirajte SAMO ob prvem zagonu

STOP_BESEDE = {
    "a", "ali", "ampak", "bi", "bil", "bila", "bile", "bili", "bilo", "biti", "blizu",
    "bo", "bodo", "bom", "bomo", "boste", "bova", "boš", "brez", "če", "cel", "cela",
    "celo", "dan", "danes", "do", "dol", "dva", "ga", "gor", "hoče", "hočem",
    "i", "in", "iz", "ja", "jaz", "je", "ji", "jih", "jim", "jo", "ju", "kaj", "kam",
    "kar", "kateri", "katere", "katerega", "katerem", "katero", "kdaj",
    "kdo", "ker", "ki", "kje", "kjer", "kot", "krog", "lahko", "le", "lep", "malo",
    "manj", "med", "me", "mi", "mnogo", "moj", "moja", "moje", "mu", "na", "nad",
    "naj", "najbolj", "nam", "nas", "naš", "naša", "naše", "ne", "nek", "neka", "neki",
    "nekaj", "ni", "nikar", "nikoli", "nima", "nimam", "nisem", "niti", "no",
    "ob", "oba", "od", "okoli", "on", "ona", "oni", "ono", "osem", "pa", "po", "pod",
    "pol", "poleg", "polno", "ponovno", "pred", "prej", "pri", "proti", "razen",
    "res", "s", "sam", "sama", "sami", "same", "se", "sedaj", "sem", "smo", "so",
    "spet", "sta", "ste", "stran", "tako", "tam", "te", "tega", "tej", "tem", "težko",
    "ti", "tista", "tiste", "tisti", "tisto", "tja", "to", "toda", "tu", "tudi",
    "tvoj", "tvoja", "tvoje", "u", "v", "vendar", "več", "ves", "vsa", "vse", "vsi",
    "za", "zato", "zelo", "že", "zdaj", "čeprav", "kajti", "ko",
    "koli", "medtem", "nato", "potem", "ravno", "skoraj",
    # dodatno: pogoste besede govorjenega jezika in pomožni glagoli
    "imeti", "iti", "zdaj", "pač", "tak", "ta", "ves", "jaz", "ti", "on", "mi", "vi",
    "svoj", "eden", "kakšen", "takšen", "tisti", "zakaj", "kako", "tukaj", "sicer",
    "torej", "pravzaprav", "seveda", "mogoče", "morda", "vedno", "že", "še", "samo",
}

# Časovne oznake iz Subtitle Edit (SRT: 00:00:04,690 --> 00:00:05,770; CSV: 28.175000 32.850000)
RE_SRT_CAS = re.compile(r"\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}")
RE_DEC_CAS = re.compile(r"^\s*\d+\.\d+\s+\d+\.\d+\s*", re.MULTILINE)
RE_ST_VRSTICE = re.compile(r"^\s*\d+\s*$", re.MULTILINE)


def ocisti(tekst: str) -> str:
    """Odstrani časovne oznake, številke podnapisov in HTML oznake; združi vrstice."""
    tekst = RE_SRT_CAS.sub(" ", tekst)
    tekst = RE_DEC_CAS.sub("", tekst)
    tekst = RE_ST_VRSTICE.sub("", tekst)
    tekst = re.sub(r"<[^>]+>", " ", tekst)          # <i> ... </i>
    tekst = re.sub(r"\s+", " ", tekst)
    return tekst.strip()


def obdelaj(nlp, video: dict):
    pot = MAPA_PREPISI / video["datoteka"]
    tekst = ocisti(pot.read_text(encoding="utf-8-sig"))  # -sig odstrani morebiten BOM
    doc = nlp(tekst)

    besede, stavki = [], []
    for s_id, sentence in enumerate(doc.sentences, start=1):
        # število besed brez ločil
        st_besed = sum(1 for w in sentence.words if w.upos != "PUNCT")
        stavki.append({
            "video_id": video["video_id"],
            "sentence_id": s_id,
            "besedilo": sentence.text,
            "stevilo_besed": st_besed,
            "tip_teksta": video["tip_teksta"],
            "vir": video["vir"],
        })
        for t_id, token in enumerate(sentence.tokens, start=1):
            word = token.text.strip().lower()
            lemma = token.words[0].lemma.lower()
            pos = token.words[0].upos
            if pos in ("PUNCT", "NUM", "SYM", "X"):
                continue
            if re.match(r"^\W+$", word) or re.search(r"\d", word):
                continue
            if word in STOP_BESEDE or lemma in STOP_BESEDE:
                continue
            besede.append({
                "video_id": video["video_id"],
                "sentence_id": s_id,
                "token_id": t_id,
                "beseda": word,
                "lema": lemma,
                "del_govora": pos,
                "tip_teksta": video["tip_teksta"],
                "vir": video["vir"],
            })
    return besede, stavki


def shrani(pot: Path, podatki):
    pot.write_text(json.dumps(podatki, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    MAPA_IZHOD.mkdir(parents=True, exist_ok=True)
    nlp = classla.Pipeline("sl", processors="tokenize,pos,lemma")

    vse_besede, vsi_stavki = [], []
    for video in VIDEI:
        besede, stavki = obdelaj(nlp, video)
        shrani(MAPA_IZHOD / f"besede_{video['video_id']}.json", besede)
        shrani(MAPA_IZHOD / f"stavki_{video['video_id']}.json", stavki)
        vse_besede += besede
        vsi_stavki += stavki
        print(f"{video['video_id']}: {len(stavki)} stavkov, {len(besede)} besed")

    shrani(MAPA_IZHOD / "besede.json", vse_besede)
    shrani(MAPA_IZHOD / "stavki.json", vsi_stavki)
    print("Obdelava končana.")


if __name__ == "__main__":
    main()
