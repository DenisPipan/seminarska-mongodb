# Uvoz JSON-datotek v MongoDB Atlas in izvoz zbirk (MongoDB Database Tools)
# Zaženite iz korenske mape projekta:  powershell -ExecutionPolicy Bypass -File mongodb\uvoz_izvoz.ps1
# >>> Spodnje tri vrstice prilagodite <<<
$TOOLS = "C:\Program Files\MongoDB\Tools\100\bin"
$URI   = "mongodb+srv://UPORABNIK:GESLO@CLUSTER.mongodb.net"   # vaš connection string
$DB    = "seminarska"

# ---- UVOZ (besede, stavki) ----
& "$TOOLS\mongoimport.exe" --uri=$URI --db=$DB --collection=besede --drop --file="podatki\besede.json" --jsonArray
& "$TOOLS\mongoimport.exe" --uri=$URI --db=$DB --collection=stavki --drop --file="podatki\stavki.json" --jsonArray

# ---- Tukaj zaženite mongodb\seminarska.mongodb.js (VS Code Playground ali mongosh) ----
# mongosh $URI --file mongodb\seminarska.mongodb.js > rezultati\rezultati_poizvedb.txt

# ---- IZVOZ (po izvedbi skripte) ----
New-Item -ItemType Directory -Force izvoz | Out-Null
foreach ($z in "videoposnetki", "analize", "besede", "stavki") {
    & "$TOOLS\mongoexport.exe" --uri=$URI --db=$DB --collection=$z --out="izvoz\$z.json" --jsonArray
}
