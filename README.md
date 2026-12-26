# Interaktiver Adventskalender: Winterdorf in 3D

![Das Winterdorf in der Übersichtsansicht](docs/screenshot.jpg)

Ein 3D-Winterdorf mit 24 Häuschen rund um einen Weihnachtsbaum. Figuren und Schneemänner laufen
herum und plaudern, wenn man sie antippt. Jedes Häuschen ist ein Türchen: Es öffnet sich erst am
jeweiligen Tag, und vorher muss ein kleines Minispiel gelöst werden. Dahinter: Texte, Gedichte,
Fotos, Lieder, Videos, Gutscheine, Quiz, Wünsche ...

| | |
|---|---|
| ![Unser Häuschen am Ende des Weges mit Lichterbogen](docs/haeuschen.jpg) | ![In der Stube vor dem Kamin](docs/stube.jpg) |
| Unser Häuschen: ein Blockhaus etwas außerhalb | Drinnen: Kamin, Kakao, Katze und der selbst geschlagene, geschmückte Christbaum |
| ![Der Weg zum Bahnhof](docs/bahnhof.jpg) | ![Nordlichter am Nordpol](docs/nordpol.jpg) |
| Mit dem PolarXpress rund ums Dorf | Ab Heiligabend: die Fahrt zum Nordpol |

**Außerdem im Dorf:** Café, Buchhandlung und Weihnachtsmarkt · eine lebende Krippe, die bis Heiligabend wächst · Backstube, Schlittschuhe, Eisstockschießen, Schneeballschlacht, Schneemobil-Rennen und ein Skihang mit Sessellift und begehbarem Berggasthof am Gipfel, eine Gondel hinüber zur Skisprungschanze · Briefkasten für echte Wunschzettel · Schneefüchse, Eichhörnchen zum Füttern, Skilangläufer, verlorene Geschenke, die zurück zu ihren Besitzern wollen, und ein Sammelheft mit 91 Stickern. Am Nordpol: Goldenes Buch, Postamt, Geschenke packen, Mitfliegen im Schlitten und die Folge „Grantelbarts Streich“. Manches öffnet erst im Lauf des Dezembers.

Läuft als Docker-Container auf dem Heimserver (Node.js + Three.js, keine Datenbank, kein Build-Schritt). Gedacht als persönliches Geschenk: eigene Texte, Fotos und Lieder kommen in den Ordner `content/`, mitgeliefert sind nur neutrale Beispiele.

## Schnellstart

Lokal (Node >= 22):

```
npm install
ADMIN_TOKEN=geheim npm start        # PowerShell: $env:ADMIN_TOKEN="geheim"; npm start
```

Dann `http://localhost:3000/?admin=geheim` (Admin-Leiste ⚙ am Rand, Datum simulieren; am Handy zunächst eingeklappt).

Docker: siehe [Auf dem Heimserver / NAS betreiben](#auf-dem-heimserver--nas-betreiben).

## Auf dem Heimserver / NAS betreiben

**Voraussetzungen:** Docker mit Compose v2 (`docker compose`), ca. 500 MB Platz, x86 oder ARM (Basis ist `node:24-alpine`). Die CI baut bei jedem Push auf `main` ein Image für x86 und ARM und veröffentlicht es als `ghcr.io/ther00st3r/adventskalender` (Tags `latest`, `sha-…`, bei `v1.2.3`-Tags auch die Version). Das NAS lädt es nur noch herunter, ein Bauen vor Ort ist nicht nötig. Beim ersten Mal muss das Paket in GitHub (Profil → Packages → Paket → Package settings) auf **Public** gestellt werden, sonst ist ein `docker login ghcr.io` nötig.

**1. Einrichten** (`content/`, `data/` und `.env` sind nicht im Git, damit Privates privat bleibt):

```
git clone <REPO-URL> adventskalender && cd adventskalender
cp -r content.example content   # neutrale Beispiele, später in /admin oder per Hand anpassen
cp .env.example .env            # ADMIN_TOKEN ändern! Optional PORT
docker compose pull && docker compose up -d
```

(Ohne Git genügen `docker-compose.yml`, `.env` und der Ordner `content/` aus `content.example/`. Selbst bauen statt ziehen: `docker compose up -d --build`.)

**2. Aufrufen:** `http://SERVER-IP:PORT` (Standard-Port 8080). Einrichtung der Türchen unter `http://SERVER-IP:PORT/admin` mit dem `ADMIN_TOKEN`. Ohne gesetztes `ADMIN_TOKEN` startet der Container absichtlich nicht.

**Einstellungen** (in `.env`):

| Variable | Bedeutung | Standard |
|---|---|---|
| `PORT` | Port auf dem Server (im Container immer 3000) | `8080` |
| `ADMIN_TOKEN` | Passwort für `/admin` und die Admin-Leiste | Pflicht |
| `MAX_UPLOAD_MB` | größte Datei beim Upload in `/admin` | `300` |

Die Zeitzone ist fest `Europe/Berlin` (Türchen öffnen um 0:00; in `docker-compose.yml` und `Dockerfile` änderbar).

**Fortschritt:** Unter `/admin` → „📊 Fortschritt“ siehst du geöffnete Türchen, gefundene Sterne, den Schneemann und wie oft die Spaß-Aktionen im Dorf ausgelöst wurden. Besuche mit Admin-Link zählen nicht mit: weder geöffnete Türchen noch Antworten, Sterne, Schneemann oder Aktionen. Einzelne geöffnete Türchen lassen sich unter „🚪 Türchen“ wieder schließen (ihre Antworten dazu werden dabei gelöscht).

**Daten:** `./content` (Texte, Fotos, Lieder; die Admin-Seite schreibt hierhin) und `./data` (Fortschritt, Antworten) liegen als Ordner neben der Compose-Datei. Inhalte ändern = Datei speichern, **kein Rebuild**.

**NAS (Synology, QNAP, Unraid, Portainer):** Einen Ordner auf dem NAS anlegen mit `docker-compose.yml`, `.env` und einer Kopie von `content.example/` als `content/`, dann in Container Manager bzw. Portainer ein Projekt/Stack aus dieser Compose-Datei erstellen (das Image wird aus GHCR gezogen, kein Build-Kontext nötig). Die Variablen aus `.env` ggf. in der Oberfläche als Umgebungsvariablen eintragen. Der Container läuft als root, daher gibt es keine Rechteprobleme auf den Ordnern.

**Betrieb:**

```
docker compose logs -f                  # Logs
docker compose ps                       # Status inkl. Healthcheck (/health)
docker compose pull && docker compose up -d   # Update auf das neueste Image (content/ und data/ bleiben erhalten)
docker compose down                     # Stoppen
```

**Backup:** Die Ordner `content/` und `data/` sichern, mehr gibt es nicht (keine Datenbank).

**Hinweise:**

- Nicht ungeschützt ins Internet stellen (private Fotos). Von unterwegs: VPN (WireGuard/Tailscale) oder Reverse Proxy mit HTTPS, z. B. mit Caddy:
  ```
  advent.example.org {
      reverse_proxy localhost:8080
  }
  ```
- Fehlersuche: „port is already allocated“ → anderen `PORT` in `.env` wählen. Seite lädt nicht → `docker compose logs`.
- Auf dem Handy: im Browser "Zum Home-Bildschirm hinzufügen" -> Vollbild wie eine App.

## Szene & Stimmung

Laternen aus Gusseisen mit Lichtkegel, Lichterketten von Laterne zu Laterne, Häuser mit Schindeldach, Holzwänden, Fenstermotiven, Wetterfahne/Vogelhaus/Schlitten u. a., Türkränze mit Nummer, Fußspuren und Schneewehen, drei Baumarten, Teich mit Schlittschuhläufern, Lagerfeuer, Marktstand, Rentiere, Dorfbewohner mit Laternen, Nordlicht, Wolken, Sternenhimmel mit echten Wintersternbildern (Orion, Stier mit Plejaden, Zwillinge, Fuhrmann, Kleiner Hund, Großer und Kleiner Bär, Kassiopeia, Perseus, Schwan, Pegasus, Andromeda, Fische; berechnet für 50° N, 21 Uhr am Kalendertag), Sternschnuppen, Weihnachtsmann-Schlitten, Windböen, Klangkulisse (Wind, Schritte, Feuer, Glocken; Knopf 🔊 oben rechts). Auf schwachen Geräten schaltet das Dorf nach ein paar Sekunden automatisch Effekte ab.

## Winteraktivitäten

Vor Ort erscheint jeweils ein Knopf bzw. Taste `E`, sobald man nah herangeht **und hinschaut**; die Hilfe (❓) erklärt die Steuerung.

- **Schlittschuhlaufen** auf dem zugefrorenen Teich (rund 23 × 42 m, die ganze Fläche ist Schlittschuhbahn): Ohne Schlittschuhe schlittert man auf dem Eis hilflos herum wie am Nordpol; mit den Schlittschuhen von der Bank am vorderen Ufer gleitet man kontrolliert, springt (Leertaste), dreht Pirouetten (`C`) und schlägt Rückwärtssalti (`Q`).
- **Eisstockschießen** auf der eigenen Eisstockbahn gleich neben dem Teich (eigenes Eis mit Holzbande ringsum, vorne ein Durchgang; Gestell und Herr Eisbein auf der Teichseite), gegen den Schneemann Herr Eisbein: je 4 Stöcke, abwechselnd. Am Gestell am Ufer oder an der Abwurfstelle `E`, dann mit Maus bzw. `A`/`D` (Handy: wischen) zielen, `E` bzw. den Knopf halten = Kraft aufbauen (halbe Kraft reicht bis zur Daube), loslassen = werfen. Stöcke schubsen sich und auch die Daube, hinten hinaus zählt nicht. Wer am nächsten liegt, gewinnt (ein Punkt je eigenem Stock, der näher ist als der beste gegnerische); `B`, `X` oder ✕ beendet. Siege und bestes Spiel merkt sich der Browser.
- **Glockenspiel** am Weihnachtsmarkt: sechs Glocken an einem Holzgestell. Zuhören und nachspielen (Glocke antippen, Klick oder `1`–`6`), jede Runde einen Ton länger; die Folgen ergeben „Freude, schöner Götterfunken“, „Morgen kommt der Weihnachtsmann“ oder freie Winterklänge. Einmal je Runde nochmal hören (`R`), auch ohne Ton lösbar (Glocken schwingen und leuchten), mit Glühwein im Kopf tanzen sie. Rekord im Browser-Speicher, Sticker „Glockenspieler“ und Zähler `glockenspiel` ab 5 Tönen. Immer offen ([public/js/glockenspiel.js](public/js/glockenspiel.js), Test `node tests/glockenspiel.mjs`).
- **Dosenwerfen** am Weihnachtsmarkt: eine Wurfbude in der Standreihe zwischen Glühwein- und Kerzenstand. Drei Schneebälle je Runde gegen eine Dosenpyramide (antippen, wischen oder klicken; Tasten: Pfeile/`WASD` zielen, `Leertaste` werfen); danach wackeln die Dosen, die Pyramide wird höher, das Brett fährt und eine schwere Eisendose kommt dazu. Übrige Bälle geben Bonuspunkte, der Rekord bleibt im Browser. Wer drei Runden abräumt, bekommt den Sticker „Dosenkönig“; mit Schwips torkelt das Fadenkreuz.
- **Eisskulpturen** am Teich: Am Ufer neben der Schlittschuhbank steht die kleine Eisschnitzerei. `E`, ein Motiv wählen (Stern, Schwan, Tannenbaum, Rentier, Eule, Herz; Klick oder `1`–`6`) und acht leuchtende Stellen anschlagen (Antippen, Klick, `E` oder Leertaste) – Eissplitter fliegen, und die Figur kommt aus dem Block. Sie bleibt stehen (Browser-Speicher), bis man eine neue schnitzt; Sticker „Eiskünstler“, Zähler `icecarve`. Immer offen ([public/js/icecarve.js](public/js/icecarve.js), Test `node tests/icecarve.mjs`).
- **Schneeballschlacht** gegen die Dorfkinder in der Arena am Dorfrand (Südwesten): am Schild `E`. Die Kinder tauchen hinter Schneemauern auf, holen sichtbar aus (❗, Warnpfeil am Rand, wenn sie nicht im Bild sind) und werfen. Zurückwerfen mit `F`, `E` oder Klick (Handy: Kind antippen oder ❄️), mit leichter Wurfhilfe; die hohen Mauern geben Deckung. 60 Sekunden, drei Wärmepunkte ❤; mit der Zeit wird deutlich öfter geworfen, und es kommen hohe Bogenwürfe über die Mauer dazu (blaues Zeichen, roter Ring am Zielpunkt); `B`, `X` oder ✕ beendet. Den Trefferrekord merkt sich der Browser.
- **Backstube**: Am Dorfrand (auf der Karte ein Plätzchen) steht ein Backhaus mit rauchendem Schornstein und warm leuchtendem Schaufenster. An der Tür `E`, dann geht es hinein (eigener Raum, kein Schneefall). Der Reihe nach, jeweils an der Station `E`: am **Arbeitstisch** den Teig ausrollen (`E` halten oder das Nudelholz ziehen), Form wählen (Stern, Baum, Herz, Mond, Männchen) und bis zu sechs Plätzchen ausstechen (`E` oder auf den Teig tippen), aufs Blech; am **Ofen** das Blech hineinschieben und im goldenen Moment herausnehmen (Farbe, Balken und Küchenwecker zeigen ihn – zu lange wird es verkohlt); am **Verziertisch** Guss (weiß, rot, grün) und Streusel, Perlen oder Nüsse wählen, verzieren und in den Geschenkbeutel packen. `X` oder ✕ verlässt eine Station, hinaus geht es durch die Tür. Mit Plätzchen im Beutel (Zähler 🍪) zeigen Dorfbewohner und Schneemänner draußen „Plätzchen schenken“ – sie bedanken sich, je nachdem wie die Plätzchen geraten sind. Den Stand merkt sich der Browser; die Modelle für drinnen werden erst beim ersten Betreten geladen.
- **PolarXpress**: Eine Dampfbahn fährt auf einer geschlossenen Runde um das ganze Dorf – über ein Viadukt, durch den Wolfswald (mit Geheul), hinter dem Teich vorbei und durch den Tunnel im Ausläufer des Skigebirges. Der Bahnhof liegt am Dorfrand im Nordwesten (auf der Karte rot); vom äußeren Ringweg führt ein geschwungener Pflasterweg mit Laternen und Wegschild hin. Kommt man hin, fährt der Zug mit Pfiff, Dampf und Spitzenlicht ein und der Schaffner ruft „Alle einsteigen!“. Über die Treppe auf den Bahnsteig, an der offenen Tür `E`. Drinnen frei umschauen, an einem freien Platz `E` = Fensterplatz, durch den Gang in den Kakaowagen gehen und an der Theke heiße Schokolade bestellen (dann `E` = Schluck), mit den Fahrgästen singen (`L` oder 🎵, gemeinfreie Lieder: „Stille Nacht“, „O Tannenbaum“; mit 🎶 fangen sie nicht mehr von selbst an, die Wahl merkt sich der Browser), Pfeife ziehen (`Q`, 📣 oder `E` am Platz), Fahrkarte ansehen (`K`, 🎫). Eine Runde dauert gut zwei Minuten; unterwegs gibt es Ansagen, an Viadukt, Wolfswald und Tunnel fährt der Zug langsamer. Nach jeder ganzen Runde locht der Schaffner einen Buchstaben in die Fahrkarte, bis das Wort komplett ist (danach darf man natürlich weiterfahren). Vorzeitig aussteigen mit 🛑 oder `X`: der Zug hält an der nächsten sicheren Stelle (nicht auf dem Viadukt oder im Tunnel) und fährt leer zurück. Fortschritt im Browser; die Modelle (`station.glb`, `trackside.glb`, `train.glb`) werden nach dem Start im Hintergrund geladen. Ohne Fahrgast fährt der Zug nicht herum (kein Rechenaufwand).
- **Grüße aus dem Norden** (4. bis 22.12., jeden zweiten Tag, zehn Stück): Mal schwebt **Trixi** funkelnd über dem Weg, mal führen **Balbos Tatzenspuren** zu einem Zettel, mal hat **Grantelbart** eine mürrische Nachricht angeschlagen. Das ✉-Zeichen auf der Karte zeigt den Ort, `E` liest. Es liegt immer nur ein Gruß bereit, der Reihe nach – wer ein paar Tage fehlt, verpasst nichts. Gelesene Grüße stehen im Briefkasten. Eigene Texte: `content/config.json` → `special.greetings` (Liste mit bis zu zehn Texten, leere Einträge = Standard).
- **Zum Nordpol** (ab Heiligabend, 24.12. bis Jahresende; Tag einstellbar, siehe [Freischaltung](#freischaltung-im-lauf-des-dezembers)): Im PolarXpress lässt sich dann ein zweites Ziel wählen, 🎅 „Zum Nordpol“. Der Zug fährt durchs Dorf, biegt im Bergtunnel ab (Überblendung) und kommt unter dem Nordlicht am Bahnhof „Nordpol“ an – einer eigenen, abgelegenen Welt, angelehnt an die Zeichentrickwelt von „Weihnachtsmann & Co. KG“ (eigene Modelle): Platz mit dem rot-weißen Pfahl und Wegweisern, großer Weihnachtsbaum, die begehbare **Werkstatt unter der Glaskuppel** mit gläserner Schiebetür, die sich öffnet, wenn man darauf zugeht (Förderband, hämmernde Wichtel, große Spielzeugmaschine mit Zahnrädern), auf dem Berg dahinter das **Haus des Weihnachtsmanns** mit goldenen Zwiebeltürmen, von dem eine **gelbe Rutsche** Päckchen (und Wichtel) zur Werkstatt bringt, die **Startbahn in Tannenbaumform**, ein Riesengeschenk, Wichtelhäuser, Tannenwälder und Schlitten mit Rentieren. Am Pfahl wartet der Weihnachtsmann und schenkt das erste Geschenk von Weihnachten: ein **silbernes Glöckchen**; danach startet sein Schlitten und dreht eine Runde über dem Platz. Heim geht es an der Zugtür (`E`) – durch den Berg zurück zum Dorfbahnhof. Das Glöckchen bleibt gespeichert und lässt sich überall läuten (Knopf 🔔 oder `G`); Dorfbewohner und Rentiere in der Nähe reagieren, und manchmal kommt der Schlitten vorbei. Außerdem am Nordpol: zwei **Eisbären**, ein **Walross** und vier **Pinguine** an einer Eisfläche, ein **Husky-Gespann** mit Schlitten und Wichtel auf einer kleinen Runde (hält an, wenn man näher kommt) – alle zum Streicheln –, eine Rentierherde mit Schlitten, die hoch am Himmel kreist, und **wechselnde Nordlichter** (lange Bänder in fünf Szenen – weit hinten, langes Band, über Kopf, Schichten, Fleck –, ohne Stillstand und ohne Sprünge ineinander übergehend (70 Sekunden von einer Szene zur nächsten); dasselbe Nordlicht steht im Norden des Dorfes). Das Datum lässt sich in der Admin-Leiste simulieren; der Nordpol erscheint bzw. verschwindet dann sofort. Vor diesem Tag führt kein Weg dorthin; wer beim Zurückstellen gerade dort ist, landet wieder im Dorf.
- **Am Café-Tisch sitzen:** Vor dem Café „Zimtstern“ an den linken Tisch `E`: Platz nehmen, Kakao trinken und dem Dorf zuschauen; Loslaufen oder `X` steht auf.
- **Café Zimtstern von innen:** An der Tür `E` (Handy: Knopf), dann geht es hinein (eigener Raum mit warmem Licht, wie Backstube und Buchhandlung). Karierte Fliesen, gestreifte Tapete, grüner Kachelofen, Eckbank, Marmortischchen mit Bugholzstühlen, Christbaum, Hängelampen, Girlanden und Schaufenster mit Blick auf das verschneite Dorf (Schnee fällt hinter dem Glas). Hinter dem Tresen steht **Frau Zimt** neben der alten Siebträgermaschine, an den Tischen sitzen fünf Gäste (Dorfbewohner-Figuren, die sich unterhalten, trinken, lachen, Zeitung lesen). Am **Tresen** bestellen: Frau Zimt dreht sich zur Maschine, es zischt und dampft, nach ein paar Sekunden steht der Becher (fünf Getränke der Reihe nach, mit Kuchen) am **Fensterplatz** – dort `E` = hinsetzen, dann `E` = Schluck (fünf Schlucke; Maus/Wischen schaut umher, Loslaufen oder `X` steht auf). Außerdem: in die **Kuchenvitrine** schauen, die **Tresenglocke** läuten, **Trinkgeld** ins Glas, die **Spieluhr** mit Karussell aufziehen (gemeinfreie Lieder), die **Schneekugel** auf dem Fensterbrett schütteln, mit den Gästen plaudern, am **Kachelofen** die Hände wärmen. Sticker „Café Zimtstern“ (bestellen) und „Platz am Fenster“ (trinken, drinnen oder draußen). Bestellung, Schlucke und Trinkgeld merkt sich der Browser (`cafe`). Immer offen. Modell [assets/blender/cafe.py](assets/blender/cafe.py) → `public/models/cafe.glb` (erst beim ersten Betreten geladen; ohne Datei ein schlichter Ersatzraum), Code [public/js/cafe.js](public/js/cafe.js), Test `node tests/cafe.mjs` (eigener Server auf Port 3101).
- **Lebende Krippe** (Figuren aus [assets/blender/nativity.py](assets/blender/nativity.py), Tiere aus [assets/blender/crib.py](assets/blender/crib.py)), die bis Heiligabend wächst: ab 1.12. der leere Stall, 3. Futterkrippe, 5. Ochse, 7. erstes Schaf, 9. Hirte, 11. zwei weitere Schafe, 13. Hirtin, 15. Esel, 17. Josef, 19. Maria, 21. Stern, 23. Engel, **24. das Kind**. Neues wird beim Besuch gemeldet. Die Tiere lassen sich streicheln; an der Krippe gibt es die Weihnachtsgeschichte (Lukas 2, Luther 1912) Vers für Vers, bis zum 23. nur bis vor die Geburt. Ab dem 24. spielt davor leise „Stille Nacht“. Die Stufen stehen in [public/js/crib.js](public/js/crib.js).
- **Husky-Schlitten selbst lenken** (Nordpol): beim Schlittenwichtel `E`, dann mit `A`/`D` lenken, `W` schneller, `S` bremsen (Handy: Joystick) – 16 Fähnchentore auf Zeit, der Rekord bleibt gespeichert.
- **Wettrutschen mit den Pinguinen** (Nordpol): am Schild beim Eis `E` – ein Wichtelzauber trägt dich auf den Eisberg im Osten, dann geht es auf dem Bauch die Eisbahn hinunter: Kehren, Bogentunnel, Brücke über das Gleis, Ziel auf der Eisfläche. `W` schieben, `S` bremsen, `A`/`D` lenken (die Bande bremst), 6 Eistore und 8 Fische geben Schwung, `X` bricht ab (Handy: Joystick). Danach stehen alle nach Platzierung auf dem Siegerpodest; die Bestzeit bleibt gespeichert. Auch zu Fuß ist das Eis glatt.
- **Goldenes Buch** (Nordpol, Pult neben dem Pfahl): `E` – der Weihnachtsmann hat alles aus dem Sammelheft nach Tagen aufgeschrieben. Eine eigene Widmung darunter kommt aus `content/config.json` → `special.goldenBook` (Admin-Seite „Überraschung“).
- **Große Rutsche** (Nordpol): an der Treppe des orangen Kastens neben der Werkstatt `E` – ein Wichtelzauber trägt dich sichtbar durch die Luft zum Haus hinauf (ohne Ladebild), dann geht es in Schleifen hinunter und mit einem Hopser aus dem Kasten; `A`/`D` lenken (18 Sterne), `W` schneller, `S` bremsen, `X` bricht ab (Handy: Joystick). Bestzeit bleibt gespeichert.
- **Figuren aus der Serie** (Nordpol): die Elfen **Trixi** (schwebt vor der Werkstatt), **Jordi** (an der Spielzeugmaschine) und **Gilfi** (am Eingang) und der tollpatschige Eisbär **Balbo** – nach Szenenbildern nachgebaut (die Elfen in Rot mit weißem Kragen, blond, mit großen Ohren und Spitznasen; Balbo mit wehendem rotem Schal) und alle zum Ansprechen.
- **Grantelbarts Streich** (Nordpol): Kurz vor dem Start des Schlittens schnappt sich Grantelbart die Wunschzettel. Trixi fragen, den Stiefelspuren folgen und sechs verlorene Zettel aufheben, Troll **Gugor** dreimal im Versteck finden, an Grantelbarts Hütte hinter der Startbahn das silberne Glöckchen läuten und den Sack zurückbringen. Beginnt von selbst nach der Bescherung (wer das Glöckchen schon hat: bei Trixi); der Stand bleibt gespeichert, bei Gugor kann man die Folge wiederholen.
- **Elfenkräfte:** Jordi verwandelt sich in Pinguin, Hase oder Fuchs, Gilfi lässt Päckchen schweben (jedes zweite Ansprechen), und im funkelnden Kreis neben Trixi fliegt man mit ihr eine Runde um die Kuppel.
- **Wie in der Serie:** grüner Schlitten mit Gold, vorn **Rudolph** mit riesiger roter Nase (zum Kraulen), und nach dem ersten Besuch sitzt der Weihnachtsmann mit geschwungenem Schnurrbart auf seinem roten Thron in der Werkstatt.
- **Postamt** (Nordpol, östlich des Platzes): Am Schalter liegen die echten Wunschzettel aus dem Dorf-Briefkasten samt Antworten; jeder lässt sich einmal abstempeln, und man kann gleich einen neuen schreiben.
- **Geschenke packen** (in der Werkstatt, `E` am Packtisch): fünf Päckchen nach Wunschzettel. Auf dem Bildschirm steht nur der Zettel; Spielzeug, Papier und Band liegen im Regal über dem Tisch – anvisieren und nehmen (`E`, Klick, Knopf oder antippen), dann dreimal an der Schleife ziehen. Zeit zählt, die Bestzeit bleibt gespeichert.
- **Mitfliegen im Schlitten** (Nordpol): Nach dem Glöckchen lädt der Weihnachtsmann ein; neben ihm geht es durchs Nordlicht tief über das eigene Dorf und ums Häuschen. `E` wirft Päckchen ab, Maus/Wischen schaut umher, `X` landet sofort. Wer nicht einsteigt, sieht ihn nach kurzer Zeit allein starten; der Schlitten kommt wieder.
- **Sammelheft** (📔 oben links, am Handy hochkant unten, oder `J`): 91 Sticker für Tiere, Orte, Winterspaß, Wunder und den Nordpol. Gespeichert im Browser; was der Server schon aus früheren Besuchen kennt, wird nachgetragen.
- **Eisfischen** am Eisloch: Bei Biss schnell `E` – an den Haken gehen allerdings nur alte Schuhe, Dosen, Töpfe, Reifen … (und ganz selten etwas Schönes).
- **Verlorene Geschenke**: Manchmal liegt draußen ein glitzerndes Päckchen im Schnee. Aufheben (`E` bzw. Knopf), am Anhänger steht, wem es gehört, und kurz darauf kommt die Person angelaufen und holt es ab. Immer nur eines, es übersteht das Neuladen (im Browser gespeichert); Sticker „Ehrlicher Finder“, Zähler `lostgift` ([public/js/lostgift.js](public/js/lostgift.js), Test `node tests/lostgift.mjs`).
- **Laternenumzug**: Alle paar Minuten (zuerst nach etwa vier, leise angekündigt) ziehen acht Dorfbewohner samt Kindern mit Laternen singend über die Wege zur Krippe – solange die noch zu ist, zum Weihnachtsmarkt –, verweilen und gehen heim. Am Laternenständer beim Dorfplatz (Karte 🏮) lässt er sich jederzeit starten. Eigene Laterne nehmen (`E` bzw. Knopf), mitlaufen, mitsingen (`L` oder 🎵); Sticker „Laternenkind“, Zähler `lantern` ([public/js/lantern.js](public/js/lantern.js), Test `node tests/lantern.mjs`).
- **Rentierherde im Umland**: auf der Wiese neben der Kota (auf der Karte 🦌; ein Schiebeschlitten steht gleich am Weg zur Hütte) äsen fünf Rentiere und zwei Kälber. Sie schnuppern im Schnee, heben den Kopf, ziehen weiter und sehen sich nach dir um; wer leise kommt, darf sie streicheln (Sticker). Vor Rennenden, Schneemobil und Schneebällen weichen sie aus, beim Glöckchen horchen sie auf.
- **Rentierflug**: Am Glühweinstand gibt es in der Mitte eine Tasse Punsch zum Mitnehmen (macht nicht beschwipst, sichtbar in der Hand; drinnen, im Zug und am Nordpol verstaut, nach dem Neuladen weg). Gib sie einem großen Rentier – Herde, Rudolf, Blitzen, Donner oder (ab Schlitten-Freischaltung) Komet und Tänzer –: es trinkt, glitzert, du steigst auf und steuerst selbst über Dorf und Umland (`W`/`S` Tempo, `A`/`D` lenken, `Leertaste` steigen, `Shift` sinken, `E` Geschenk abwerfen, `X`/`L` landen; Handy: Knüppel + ⬆️ ⬇️ 🎁 🛬). Hinten sprühen Funken, Geschenke fallen in den Schnee (höchstens 10 liegen, 6 fallen gleichzeitig), am Rand dreht das Rentier sanft um, über Dächern und Bäumen hält es Abstand. Landen geht jederzeit auf freiem Grund; danach fliegt das Tier allein an seinen Platz. Übersicht, Türchen und Versetzen landen sofort, offene Fenster pausieren; währenddessen fliegt kein Weihnachtsmann-Schlitten. Mit Schwips wird nicht geflogen. Sticker „Rentierflug“, Zähler `deerfly` ([public/js/deerfly.js](public/js/deerfly.js), Test `node tests/deerfly.mjs`).
- **Rentierschlitten-Rundfahrt** auf fester Route ums Dorf, Haltestelle am äußeren Ringweg. Die beiden Rentiere lassen sich streicheln.
- **Schneemobile** zum freien Fahren (`W`/`S`, `A`/`D`, `Shift` = Turbo), hinterlassen Spuren im Schnee: ein blaues, getuntes (schneller, aber ohne Startrecht beim Rennen) am östlichen Dorfrand, eines an der Startlinie der Rennstrecke, dazu auf dem Abstellplatz an der Sprungschanze drei weitere (gelb, grün, violett) und ein **Snowbike** (Motorrad mit Ski vorn und Raupe hinten, legt sich in die Kurve; ebenfalls nicht fürs Rennen). Immer verfügbar; jedes bleibt dort stehen, wo man absteigt. Im Umland liegen ein paar **Schneewellen** (feste Buckel an freien Stellen, abseits von Wegen, Gleis, Loipe, Renn- und Skistrecke): Wer mit Schwung darüberfährt, hebt ab – je schneller, desto höher und weiter, langsam bleibt man am Boden; Landung mit Rumms und Schneestaub. Auch andere Kuppen im Gelände können so zum Sprung werden (nicht im Rennen, dort zählt nur die Schanze). Im Umland steht außerdem die **Sternschanze** (gelbe Fähnchen): Einer der goldenen Sterne schwebt über der Tanne hinter der Rampe und ist nur mit Schwung im Flug zu holen ([public/js/starjump.js](public/js/starjump.js), Test `node tests/starjump.mjs`). Das **Snowbike** am Parkplatz der Schanze ist spritziger als alle anderen: `Shift` (Handy: Turbo-Knopf) + Gas aus dem Stand oder bei langsamer Fahrt gibt einen **Wheelie**, bis man loslässt.
- **Schneemobil-Rennen „Westschleife“** am Dorfrand im Westen (auf der Karte ein Zielflaggen-Zeichen, immer offen): Auf dem Schneemobil an der Startlinie `E` (Handy: Knopf 🏁), dann zählt die Ampel herunter. Zwei Runden auf gut 320 m ins westliche Hinterland – durch einen Bogen des Viadukts und unter einer Gleisbrücke hindurch –, mit sieben Slalomtoren (rot/blau) und einer Schanze kurz nach dem Start, gegen den Schneemann Frosti und Wichtel Flink; ein ausgelassenes Tor gibt +3 s Zeitstrafe, nur der Reihe nach gefahrene Strecke zählt. Rundenzeiten, Platz und Rekord stehen oben (Rekord im Browser; Bestzeiten der früheren, kürzeren Strecke verfallen); `X` oder ✕ Verlassen bricht ab, am Ende gibt es „Nochmal“. Streckenplan und Fahrlogik in [public/js/race.js](public/js/race.js).
- **Skihang mit Sessellift** im Norden hinter dem Bahnhof, ein Kessel zwischen West- und Ostkamm mit Gipfel, die Piste schwingt in weiten Kurven; der Ostkamm läuft bis über das Gleis aus und trägt den Bahntunnel. Wie weit man gehen kann, steht in `WELT` (`public/js/plaetze.js`): wer außerhalb etwas Neues baut, erweitert die Liste. Westlich der Piste der Funpark (zwei Schanzen, Box, Rail; in der Luft lenken = drehen, `S` = Salto, Leertaste = Griff), oben östlich der Bergstation zwei lange Abfahrten mit eigener Zeit: die Umfahrung außen um den Ostkamm (orange Stangen) und der Kammweg oben auf dem Grat (grün). (auf der Karte Piste, Liftlinie und ⛷️, immer offen): Am Verleih Ski oder Snowboard ausleihen (`E`), an der gelben Linie der Talstation in den Sessellift (oben steigt man von selbst aus; auch talwärts möglich; `X` tritt aus der Schlange zurück und überspringt ab der zweiten Fahrt den Rest). Fahren: `A`/`D` lenken, `W` Hocke (schneller, in der Ebene anschieben), `Shift` halten = noch schneller (Stockschub, bis ~100 km/h), `S` bremsen, Leertaste springen, Maus umschauen, `X` abschnallen; am Handy linker Knüppel quer lenken, vor/zurück Hocke/Bremse, 💨 gedrückt halten = schneller, ⤴️ springen, rechter Knüppel umschauen. Der Berg ist ~45 m hoch, die Abfahrt vom Start am Gipfel bis ins Ziel ~140 m lang (Liftfahrt gut 30 s). Durch den Startbogen beginnt ein Torlauf mit zehn Toren (13 m auseinander, 5 m breit – mit Tempo in sanften Bögen zu fahren; ausgelassen +2 s, Bestzeit je Ski/Brett im Browser), auf halber Höhe links eine große Schanze mit steilem Landehang (je nach Tempo 10–45 m weit). Oben auf dem Gipfelplateau ist Platz für die Après-Ski-Hütte (`planSki().HUT`). Am Verleih stehen taillierte Leihski mit Bindung, Boards und Stöcke im Holzständer. Vier Leute aus dem Dorf fahren Lift und Piste mit. Code in [public/js/skihang.js](public/js/skihang.js).
- **Skisprung** östlich außerhalb des Skigebiets: oben mit der Schanzenbahn vom Gipfel zum Turmfuß, unten über den Laternenweg vom Dorf zur Zuschauertribüne (Modul `public/js/skisprung.js`, Entwurf und Regeln in [docs/skisprung.md](docs/skisprung.md)): Anlaufturm mit Tisch, Aufsprunghang mit Weitenmarken und rundem Auslauf; am Turmfuß starten (Ski nicht nötig), mit `X` oder ✕ verlassen (`Esc` gibt nur die Maus frei). Vom Auslauf führt neben dem Hang ein Einsitzer-Lift (`E`, Modul [public/js/springerlift.js](public/js/springerlift.js)) wieder hinauf zum Turm und auf Wunsch auch hinunter: Einstieg oben auf dem Holzdeck am Turmfuß, Ausstieg neben dem Osttor des Auslaufs. Auch ohne Spieler ist Betrieb: Fünf Springer springen reihum, fahren mit dem Lift hoch und lassen dem Spieler den Vortritt ([public/js/springer.js](public/js/springer.js)). Vier Phasen mit je eigener Steuerung – Anlauf (Hoch/Runter: Hocke halten, Tempo in km/h), Absprung (Leertaste kurz vor der Kante), Flug (links/rechts: Balance halten, die Ski wackeln seitlich, wenn sie nicht stimmt), Landung (in der letzten Sekunde schrumpft ein Kreis, Leertaste wenn er bei 0 ist; zu früh = kürzer, zu spät = Sturz mit 0 Punkten). Bestweite wird im Browser gemerkt; Album-Eintrag „Schanzenspringer“.
- **Schanzenbahn** (Modul [public/js/gondel.js](public/js/gondel.js), Lage in `PLAETZE.gondel`, Modelle aus [assets/blender/gondel.py](assets/blender/gondel.py)): Pendelbahn mit zwei Kabinen und zwei Stützen vom Gipfel zum Turmfuß der Schanze, immer offen, in beide Richtungen, zu Fuß wie mit Ski oder Board. Durch die offene Tür zu Fuß hinein und wieder hinaus; `E` (Handy: Knopf) an der Tür oder in der Kabine startet die Fahrt, die Türen schließen, nach gut einer halben Minute steigt man drüben von selbst aus; unterwegs frei umsehen. Ist niemand in der Nähe, pendeln die Kabinen ab und zu leer. Ab der zweiten Fahrt überspringt `X` (Handy: ✕) den Rest; `Esc` gibt nur die Maus frei. Sticker „Schanzenbahn“, Test `node tests/gondel.mjs`.
- **Schneeschuhwanderer:** Zwei kleine Gruppen drehen mit Schneeschuhen und Stöcken ihre Runden abseits der Wege: im Südosten zwischen Eisstockbahn und Bahngleis und am Fuß des Aufstiegs zur Eisgrotte. Unterwegs rasten sie (Aussicht, Tee aus der Thermoskanne), grüßen, wenn man näher kommt, und machen Platz.
- **Laternenweg zum Skisprung** (Modul [public/js/schanzenweg.js](public/js/schanzenweg.js), Verlauf in `PLAETZE.schanzenweg`): zweigt im Osten vom äußeren Ringweg ab (Schild „Skisprung“), quert das Gleis auf ebener Strecke ein gutes Stück vor dem Tunnel und führt in Kehren knapp 200 m weit bis zum Auslauf der Schanze, quer eben und mit breitem Randstreifen, zu Fuß oder mit dem Schneemobil (Abstellplatz kurz davor). Der Auslauf ist eine ebene, gewalzte, am Ende runde Fläche mit Banden, Lichterketten und Zielbogen; dort kommen die Springer zum Stehen, ringsum stehen 35 Zuschauer ([public/js/zuschauer.js](public/js/zuschauer.js)). Auf der Tribüne daneben mit drei Stufen stehen fünf Dorfleute, die während des Sprungs mit Kuhglocken und Holzratschen anfeuern und bei einem gelungenen Sprung jubeln.
- **Berggasthof „Gipfelgaudi“** oben am Skihang (auf der Karte 🎉; Modul [public/js/gasthof.js](public/js/gasthof.js), Modelle aus [gasthof.py](assets/blender/gasthof.py) (außen, mit einfacher Fernstufe) und [gasthofstube.py](assets/blender/gasthofstube.py) (innen, Licht eingebacken), gemeinsame Maße in [gasthofbau.py](assets/blender/gasthofbau.py)): zwei Stockwerke zum Hineingehen, ohne Abblenden. Unten Schankraum mit Stammtisch, Zirbenstube mit Kachelofen und Erker, Jagerstüberl mit Stiege, Kuchl und Rodlerstube; oben Flur, Matratzenlager, Balkon und zwei Söller. Mitmachen (`E` bzw. Knopf): Ofenbank, Kaiserschmarrn wenden, zerreißen, zuckern und essen, Glockenseil (oben schwingt die Glocke im Dachreiter), Matratzenlager, Fernrohr (Dorf, Lift, Gondel, Schanze) und die Reifenrutsche vom Söller in den Schneehaufen. Aufhören mit `X` oder Loslaufen; `Esc` gibt nur die Maus frei. Sticker „Kaiserschmarrn“, „Reifenrutsche“ und „Weitblick“ (alle vier Fernrohr-Ziele). Das Innere wird erst ab 45 m geladen, die Gäste bewegen sich nur in der Nähe. Mit Ski, Schneemobil und Pistenbully kommt man nicht hinein. Ein Laternenweg mit Feuerschale führt vom Haus zur Schanzenbahn (`createHuettenweg`). Wände, Möbel und Stufen stehen als Kästen oben in `gasthof.js`; wer im Blender-Skript umbaut, zieht sie dort nach (`PLAN=<datei>` beim Bauen von `gasthofstube.py` schreibt die Möbelkästen heraus).
- **Terrasse der Gipfelgaudi** vor dem Gasthof (Modul `public/js/apreski.js`, steht auf dem ebenen Platz `plan.HUT`, den `skihang.js` am Gipfel freihält): Schirmbar, Bühne mit Akkordeon-Toni, Lichttraverse mit bunten Scheinwerfern, Discokugel, Leuchttanzfläche, Bühnennebel, Lichterketten, Stehtischen, Liegestühlen und Ski im Schnee; Dorfleute tanzen und feiern. Mitmachen (`E` bzw. Knopf): an der Bar Kakao oder Kinderpunsch (alkoholfrei), an der Bühne Musikwunsch (Polka → Gipfel-Disco → Schunkelwalzer) und Applaus, am Stehtisch eine Schunkelrunde, auf der Tanzfläche das Takt-Spiel (Toni zählt vor, dann laufen 16 Marker ★ im Takt in das Klatschfeld – `E`, Leertaste oder Antippen; ab 12 Treffern Sticker „Hüttengaudi“, für die Schunkelrunde „Schunkelrunde“). Die Musik wird im Browser erzeugt (WebAudio, bei jedem Lied eine neue, eigene Melodie – keine fremden Lieder), ist nur in der Nähe zu hören, wird zur Hütte hin lauter und folgt dem Ton-Schalter. Hinter dem Plateau und an seinen Seiten steht ein Fangnetz (zu Fuß, auf Ski und mit dem Schneemobil; talwärts bleibt offen). Die Schanze auf der Piste trägt auch das Schneemobil. Test: `node tests/apreski.mjs`. An der Gipfelgaudi wechselt das Partylicht mit dem Musikstil. Das Strobo-Licht lässt sich in den Einstellungen abschalten.
- **Gletscherpfad** (Wanderweg, ca. 780 m, Schild „Gletscherpfad“ im Dorf; Module `gletscher.js`, `gletscherwald.js`, `gletscheratmo.js`, `gletscherleben.js`, `schneetroll.js`, Wegverlauf und Maße in `PLAETZE.gletscher`): Er führt über eine Fußgängerbrücke über das Gleis, in weiten Kehren den Westhang hinauf durch einen Märchenwald (fünf Baumformen, Leuchtpilze, Hexenringe, Nebel, hunderte Glühwürmchen – fünf davon berühren schenkt dem Schneetroll etwas), über ein Brücklein über den Bach mit Teich bis zur Gletscherhöhle und von dort als Gipfelweg durch einen kleinen Felstunnel an der Ostflanke zur Bergstation. Unterwegs liegen zehn Märchenstationen (`gletschermaerchen.js`: Laternenbaum, Wichtelhaus, schlafender Fuchs, Eule, Runenkreis, Schneemann-Familie, Futterkrippe, Eistor, Wunschbrunnen, Kristallgarten; Modelle aus [assets/blender/maerchen.py](assets/blender/maerchen.py)), jede auf einem eben gemachten Platz am Weg. In der Höhle wohnt der Schneetroll Brummel (weiches Schalen-Fell, Teestube): begrüßen → Tee trinken → mit fünf Lichtwesen ein Geschenk → kraulen → tanzen (dazu hallt Griegs „In der Halle des Bergkönigs“ durch die Höhle). Am Weg: Murmeltiere an ihren Bauen, Steinböcke auf Felsen, ein kreisender Adler, Tierspuren im Schnee, Steinmännchen, Wegweiser, zwei Rastbänke (`E` = hinsetzen, Laufen = aufstehen) und Laternen. Der Boden wird an steilen Hängen zu Fels (Schichten, Risse), Schnee wechselt zwischen Pulver, Harsch und Eis. Ins Wasser laufen geht nicht (man wird ans Ufer zurückgesetzt). Sticker im Sammelheft: Murmeltier, Adler, Steinbock, Rast, Lichtwesen, Troll, Tee, Geschenk. Tests: `node tests/glacier.mjs` (Weg abgehen, Brücken, Bank, Troll, Höhle) und `node tests/maerchen.mjs` (Stationen, Felstunnel, Tanz).
- **Christbaum selbst schlagen** im Tannenwäldchen am Dorfrand: Axt (Hiebe mit `E`) oder Handsäge (`E` halten), Baum mitnehmen – er steht dann in der Hütte und wird dort am Schmucktisch an der Fensterwand geschmückt (nur ein Baum; weitere werden Brennholz, im Wäldchen wächst alles nach).
- **Bäume schmücken** am Schmucktisch daneben: Kugeln, Lichterkette, Lametta, Spitze, Zuckerstangen, Lebkuchenmännchen – und eine einzige Weihnachtsgurke zum Verstecken. Bäume und Schmuck bleiben im Browser gespeichert.

### Freischaltung im Lauf des Dezembers

Nicht alles ist vom 1. Dezember an da – manche Aktivitäten kommen nach und nach dazu (wie die Türchen, maßgeblich ist der Kalendertag des Servers):

| ab | Aktivität (Schlüssel) | solange gesperrt |
|---|---|---|
| immer | Schneemobil, Rodelbahn, Schneebälle, Iglu, Schneemann bauen, heiße Schokolade, goldene Sterne, Disco und alles Übrige | – |
| 1.12. | Lebende Krippe (`krippe`): Stall, der bis zum 24. wächst | am Platz steht nur das Hinweisschild |
| 4.12. | Schlittschuhlaufen und Eisfischen (`skate`) | keine Schlittschuhe auf der Bank, kein Eisloch, keine Angel (die Läufer auf dem Eis drehen trotzdem ihre Runden) |
| 6.12. | PolarXpress-Rundfahrten (`train`) | Bahnhof und Strecke stehen, aber es kommt kein Zug |
| 8.12. | Backstube und Plätzchen verschenken (`bakery`) | das Haus steht, die Tür ist zu; kein Verschenken, der 🍪-Zähler ist ausgeblendet |
| 10.12. | Eisstockschießen (`curling`) | Eis und Bande sind da, aber ohne Bahnlinien und Zielkreise; Gestell mit Stöcken und Herr Eisbein fehlen (Schild mit Datum) |
| 12.12. | Schneeballschlacht (`snowfight`) | Arena (Mauern, Wimpel, Schild) und Kinder fehlen |
| 13.12. | Christbaum schlagen und schmücken (`grove`) | die Tannen stehen, Schild, Werkzeugständer und Schmucktisch fehlen; der Baum in der Hütte bleibt |
| 16.12. | Rentierschlitten-Rundfahrt (`sleigh`) | Schlitten samt Rentieren fehlt |
| 24.12. | Zum Nordpol (`nordpol`, bis Jahresende) | nur die Dorfrunde |

Wo etwas fehlt, steht ein kleines, schlichtes Holzschild ohne Thema: „Ab dem 8.12. – schau wieder vorbei!“ (an der Backstube hängt es an der Tür; in der Nähe erscheint ein Knopf 🔒 mit demselben Hinweis). Nur die große Werbetafel am Bahnhof nennt die Rundfahrten und die Nordpol-Fahrt ausdrücklich, mit den eingestellten Tagen. Gesperrtes fehlt auch in der Hilfe und auf der Karte. Am Tag der Freischaltung erscheint „✨ Neu im Dorf: …“, und die Dorfbewohner erzählen davon. Vor dem Dezember des eingestellten Jahres ist alles Gelistete zu, nach dem Jahr alles offen.

Das Datum in der Admin-Leiste schaltet alles sofort um, in beide Richtungen und ohne Neuladen. Wer gerade mittendrin ist (Backstube, Schlittschuhe, im Zug, im Spiel, mit der Axt in der Hand), wird sauber herausgeholt; gespeicherter Fortschritt (Beutel, Rekorde, Fahrkarte, Bäume) bleibt.

**Eigene Tage:** In `/admin` unter „Start“ → „Winteraktivitäten freischalten“ (ein Feld je Aktivität; leer = Standard, 0 = von Anfang an offen, sonst 1 bis 24). Gespeichert wird in `content/config.json`:

```json
"freischaltung": { "skate": 4, "train": 6, "bakery": 8, "curling": 10, "snowfight": 12, "grove": 13, "sleigh": 16, "krippe": 1, "nordpol": 24 }
```

Fehlende Einträge gelten als Standard. Die Nordpol-Fahrt braucht den Zug: liegt ihr Tag vor dem der Rundfahrten, beginnt sie mit den Rundfahrten. Standard-Tage und Prüfung stehen in [public/js/unlocks.js](public/js/unlocks.js).

## Zusätze, Easter Eggs & Spielereien

Auf dem Dorfplatz und im Dorf gibt es einiges zu entdecken (vor Ort erscheint ein Knopf bzw. Taste `E`):

- **Adventskranz** (Kerzen = echte Advents-Sonntage), **Wegweiser** mit Countdown bis Heiligabend, **Briefkasten** für echte Wunschzettel (siehe unten), **Heiße Schokolade** und **Glühwein** am Marktstand (ab dem dritten Becher schwankt das Dorf, mit jedem Becher mehr: Blick, Gang und Doppelbild; beim siebten wird es für 5 s schwarz, danach wacht man nüchtern auf, Eingaben sind solange gesperrt; sonst klingt es von selbst ab, ein Becher je 45 s; mit „Bewegung reduzieren“ nur Tönung, Abblende und Hinweise), **Feuerwerk** am Weihnachtsbaum, **Iglu**, **Schneemann-Bauplatz** (3 Schritte), **Rodelbahn** auf dem Hügel.
- **Schneebälle** (`F`), **Hüpfen** (Leertaste, auch am Nordpol), **Schneeengel** (`X`), **Fotomodus** (`P`), **Minikarte** (`M`), **Hilfe** (❓).
- **Leben im Dorf:** Am Lagerfeuer kann man sich auf die Baumstämme setzen und die Hände wärmen. Café „Zimtstern“ und die Buchhandlung „Eulenfeder“ zum Hineingehen (Bücherregale, Kamin, die Eule als Buchhändlerin, im Regal stöbern und im Lesesessel gemeinfreie Wintergedichte von Eichendorff, Storm, Rilke, Anna Ritter, Morgenstern und Claudius lesen; [public/js/bookshop.js](public/js/bookshop.js)), ein Weihnachtsmarkt (drei weitere Stände für gebrannte Mandeln, Kerzen und Holzspielzeug rund um den Glühweinstand, mit Pflaster, Eingangsbögen, Lichterketten und Stehtischen), drei Schneefüchse zum Streicheln, vier Eichhörnchen, denen man Nüsse zuwerfen kann, und vier Skilangläufer auf einer Rundloipe. Füchse und Skiläufer reagieren auf Antippen, Schneebälle, Fahrzeuge und das Glöckchen; den Skiläufern kann man Plätzchen schenken. Immer offen; die Plätze sucht [public/js/village.js](public/js/village.js) beim Start. Café und Buchhandlung haben gepflasterte Vorplätze, zur Krippe führt ein Laternenweg, und ein **Dorfwegweiser** auf dem Platz zeigt zu allen schon geöffneten Orten (mit Entfernung beim Lesen).
- **Wunschpost:** In den Briefkasten kommt ein selbst geschriebener Wunschzettel. Am nächsten Tag liegt die Antwort vom Weihnachtsmann darin (ein leuchtender Brief schwebt über dem Kasten). Unter `/admin` → „Wunschpost“ liest du die Briefe und kannst selbst antworten; ohne eigene Antwort kommt eine vorbereitete. Briefe aus der Admin-Ansicht werden nicht gespeichert, „Zurücksetzen“ löscht sie.
- **Unser Häuschen:** Etwas außerhalb des Dorfes, hinter dem großen Baum, am Ende eines geschwungenen Weges mit Lichterbogen steht ein eigenes Blockhaus mit Veranda, Lichterketten, Zaun und zwei Schneemännern Arm in Arm (auf der Karte ein Häuschen mit Herz, auch der Dorfwegweiser zeigt hin). An der Tür `E`, dann geht es hinein: Wohnstube mit Kamin (Holz nachlegen), Küche (Kakao für zwei kochen und auf dem Sofa trinken), schwarze Katze im Körbchen, der selbst geschlagene Christbaum samt Schmucktisch (Gerüst: `grove`, world.js), Grammophon, Fensterplatz mit Blick in die Winternacht und Bücherregal. Immer offen; Kakao und Baumlichter merkt sich der Browser. Draußen springt eine kleine graue Katze ums Haus: Sie kommt angerannt, sobald man sich zu Fuß nähert, miaut, lässt sich streicheln, kneift immer das linke Auge zu und geht nie mit hinein ([public/js/graukatze.js](public/js/graukatze.js)). Platz und Innenraum in [public/js/cabin.js](public/js/cabin.js).
- **7 goldene Sterne** sind versteckt (Zähler oben links).
- Tiere: Uhu, Hasen, Rotkehlchen; Katzen in Fenstern; Chor singt „Stille Nacht“.
- Der **Mond** zeigt die echte Mondphase des Tages. Gelegentlich **Schneesturm**.
- **Weihnachtsmann** fliegt vorbei: antippen = er wirft ein Geschenk (Texte: `content/config.json` → `special.gifts`).
- **Sternen-Herz mit Widmung** am Nachthimmel (`special.name`, `special.message`): wer lange hinschaut, bekommt die Nachricht.
- **Konami-Code** (↑↑↓↓←→←→ B A): Weihnachts-Disco. Beim Öffnen von Türchen 24 gibt es Feuerwerk.

Anpassen in `content/config.json`: `special: { "name": "...", "message": "...", "starsMessage": "...", "snowKingMessage": "...", "goldenBook": "...", "gifts": ["...", "..."] }`.

Technik: Statische Teile von Häusern, Bäumen und Laternen werden beim Laden zu wenigen Meshes verschmolzen (ca. 2000 statt ~8000 Draw-Calls). Auf schwachen Geräten schaltet sich die Qualität automatisch herunter. Gemessen werden Zeichenaufrufe, Dreiecke und Bildzeit mit `node tests/perf-probe.mjs` (Software-Rendering, nur als Vergleichswert).

## Modelle aus Blender

Dorfbewohner, Rentiere, Schneemänner, Hasen, Uhu, Rotkehlchen, der Schlitten des Weihnachtsmanns, die Hausdächer sowie Rentierschlitten, Schneemobil, Schlittschuhe, Axt und Säge, die Fundstücke beim Eisfischen und der Christbaumschmuck samt Tisch sind in Blender (per Skript) modelliert und als `public/models/*.glb` eingebunden (Rückfall: prozedurale Figuren in `characters.js`, falls eine Datei fehlt).
Quellen: `assets/blender/*.py` (gemeinsame Helfer in `bl.py`: Teile verschmelzen, glätten, Vertexfarben, Gelenk-Knoten). Gebaut wird mit Blender 5.3.

```
cd assets/blender
"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python villager.py   # erzeugt public/models/villager.glb
cd ../../tests && node view-model.mjs villager 0.9 3.4                                                 # Vorschau aus 4 Richtungen
```

Feindetail (`public/js/detail.js`): Korn-Bump per Shader für Schnee, Fell, Stoff und Gebäudefarbe sowie echte Bump-Maps für Hauswände; gemeinsame Oberfläche für Gebautes (`bau()`/`powder()`: Schnee im Ton des Schneebodens, Holz mit Maserung in Faserrichtung; `mergeStatic(gruppe, true)` verteilt sie nach der Farbe); Geländeschichten (`terrain()`: steile Hänge als Fels, Schneesorten), Rinde/Nadeln/Fels aus Vertexfarben (`foliage()`) und Muster für Gestein, Holz und Gefieder (`fabric(mat, 'rock'|'wood'|'feathers')`); alles lässt sich mit `setDetail(false)` abschalten (Grafikstufe „Niedrig“, von Anfang an mit `?low` in der Adresse).

Grafikstufen (`LEVELS` in `world.js`): Niedrig, Mittel (kleine Mondschatten in der Nähe, 2 Laternenlichter), Gut (dazu Schatten in Innenräumen, 4 Laternenlichter) und Hoch (dazu Schatten von Feuer und Laterne, Eckenschatten); darunter gibt es nur für die Automatik eine Notstufe. „Automatisch“ beginnt je nach Gerät mit Niedrig, Mittel oder Gut, misst die Bildrate und wechselt in beide Richtungen; das Ergebnis merkt sich der Browser drei Tage (`gfxAuto`). Handys gehen von selbst höchstens bis Gut. Bodennebel in den Senken (`nebel.js`): ab Mittel eine Schicht, ab Gut drei. Tannen im Wald (`waldlod.js`) sind im Umkreis von 10 bis 70 m fein, dahinter einfach.

Nach jedem Export `npm run optimize-models` ausführen (`tools/optimize-models.mjs`): entfernt ungenutzte UVs, behält leere Anker-Knoten und komprimiert verlustfrei mit Meshopt (27 MB -> 9 MB, übertragen ca. 4 MB statt 11 MB); `models.js` dekodiert und wandelt auf Float32 um.

Helfer in `bl.py` für Figuren: `limb()` (durchgehendes Glied statt Kugelkette), `blend_smooth(..., fill=0.03)` (rundet nur die Kehlen zwischen Teilen), `paint_world()` (teilt das Netz genau an Farbkanten, daher saubere Säume) und `export(name, ao=0.6)` (backt weiche Schatten in die Vertexfarben, kostet im Spiel nichts).

Das Detailniveau steuert `FACE_SCALE` (Standard 0.4; `FACE_SCALE=1.0` ergibt das alte, rund 2,3-mal feinere Netz): Zielgröße der verschmolzenen Körper und Ausdünnung der Einzelteile beim Export (`bl.py`).

Namen der Knoten (z. B. `head`, `armL`, `legFL`) werden in `characters.js` für die Animation benutzt; Materialnamen `coat`, `hat`, `scarf`, `hair` werden je Figur umgefärbt.

## Steuerung

Standard ist ein **Spaziergang in Ich-Perspektive** durch das Dorf; über den Knopf oben rechts lässt sich auf eine **Übersicht** (Drohnen-Ansicht) umschalten. Die Wahl wird im Browser gemerkt.

| | Rechner | Handy |
|---|---|---|
| Laufen | `W A S D` / Pfeiltasten, `Shift` = rennen | Daumen links auf den Bildschirm legen: der Joystick erscheint dort (stufenlos bis Rennen); Boden antippen = dorthin gehen |
| Umschauen | Maus ziehen (links gedrückt) oder Klick ins Leere = Maus gefangen (Fadenkreuz in der Mitte, `Esc` gibt sie frei) | rechts auf dem Bildschirm wischen |
| Türchen öffnen | vor die Tür stellen, hinschauen, dann `E` oder Klick | vor die Tür stellen, hinschauen, dann Knopf „Türchen N öffnen“ oder Haus antippen |
| Dinge benutzen | nah herangehen und anschauen, dann `E` | nah herangehen und anschauen, dann den Knopf drücken |
| Figur ansprechen | anklicken | antippen |
| Zum heutigen Türchen | Knopf „Heute" (läuft automatisch hin) | dito |
| Alle Türchen auf einen Blick | Knopf „Türchen" oder `T`, Antippen läuft zum Haus | Knopf 📅 |
| Fahrt, Spiel oder Sitzplatz beenden | `X` (gibt es überall, wo man fährt, spielt oder sitzt; sonst Schneeengel). `Esc` gibt nur die Maus frei und schließt Fenster | ✕ bzw. Knopf, beim Sitzen loslaufen |
| Karte / Foto / Hilfe | `M` / `P` / `H` | Karte antippen / 📷 / ❓ |
| Sammelheft | `J` oder 📔 oben links | 📔 |
| Vollbild | Knopf ⛶ | Knopf ⛶ (startet beim ersten Antippen automatisch; iPhone: „Zum Home-Bildschirm“) |
| Lautstärke | ❓ → Regler | dito |

Kollisionen mit Häusern, Bäumen, Weihnachtsbaum, Feuer und Marktstand sind eingebaut; über den Teich kann man laufen (ohne Schlittschuhe schlitternd), auf die Eisstockbahn nur durch den Durchgang in der Bande. Steuerung für Schlittschuhe, Schneemobil, Angeln und Holzfällen: siehe [Winteraktivitäten](#winteraktivitäten) bzw. Hilfe (❓).

## Komfort & Technik

- **Ladescreen** mit Fortschrittsbalken und lustigen Sprüchen; freundliche Fehlerseite mit „Nochmal versuchen“, falls der Server nicht erreichbar ist (Abfragen werden bei WLAN-Aussetzern wiederholt).
- **Wegweiser:** runde Karte am Bildschirmrand (Norden oben, heutiges Türchen und eigener Punkt am Rand als Wegweiser) oder Kompassstreifen, umschaltbar im Menü unter Einstellungen; Antippen oder `M` öffnet die große Karte.
- **Position bleibt beim Neuladen erhalten**; solange das heutige Türchen noch zu ist, startet man stattdessen davor. Die Kopfzeile blendet sich in Ruhe aus.
- **Türchen-Fenster** schließt per Zurück-Taste, Wischen nach unten oder Tippen daneben; Handy vibriert kurz bei besonderen Momenten.
- **Leistung:** Auflösung passt sich fließend an das Gerät an, Dateien werden gzip-komprimiert und per ETag zwischengespeichert (zweiter Start lädt fast nichts neu). Ton pausiert im Hintergrund.
- **Barrierefreiheit:** Beschriftungen für Screenreader, sichtbarer Tastaturfokus, respektiert „weniger Bewegung“.
- **Inhalte pflegen:** `npm run new-door -- 7 memory` und `npm run check` (siehe [CONTENT.md](CONTENT.md)).

## Aufbau

| Pfad | Inhalt |
|---|---|
| [server/index.js](server/index.js) | Node-Server ohne Abhängigkeiten: API, Datumssperre, geschützte Medien, Admin |
| [public/js/world.js](public/js/world.js) | 3D-Welt: Häuser, Baum, Schnee, Figuren mit Wander-KI, Sprechblasen |
| [public/admin.html](public/admin.html), [admin.js](public/admin.js) | Einrichtungsseite `/admin` (Assistent, Editor, Upload); API in `server/index.js` unter `/api/admin/*` |
| [public/js/minigames.js](public/js/minigames.js), [minigames2.js](public/js/minigames2.js) | Minispiele (14 Typen: catch, memory, sequence, slide, word, odd, numbers, lightsout, timing, maze, hangman, stack, runner, whack) |
| [public/js/doors.js](public/js/doors.js) | Inhalts-Typen (text, poem, photo, gallery, audio, video, coupon, quiz, input ...) |
| [public/js/ui.js](public/js/ui.js) | Intro, Fenster, Konfetti, Klang, Admin-Leiste |
| [public/js/train.js](public/js/train.js), [trainpath.js](public/js/trainpath.js) | PolarXpress: Strecke (Geraden + Bögen), Bodenangleichung, Bahnhof, Viadukt, Tunnel, Zug, Fahrt, Fahrkarte, Routen/Halte für weitere Ziele |
| [public/js/curling.js](public/js/curling.js), [snowfight.js](public/js/snowfight.js), [bakery.js](public/js/bakery.js), [race.js](public/js/race.js), [skihang.js](public/js/skihang.js), [skisprung.js](public/js/skisprung.js), [gondel.js](public/js/gondel.js), [schanzenweg.js](public/js/schanzenweg.js), [springerlift.js](public/js/springerlift.js), [springer.js](public/js/springer.js), [zuschauer.js](public/js/zuschauer.js), [apreski.js](public/js/apreski.js), [gasthof.js](public/js/gasthof.js) | Eisstockschießen, Schneeballschlacht, Backstube (eigener Innenraum), Schneemobil-Rennen, Skihang mit Sessellift, Skisprung mit Schanzenbahn, Springerlift, Sprungbetrieb, Laternenweg und Zuschauern, Terrasse am Gipfel (eigene Hüttenmusik über WebAudio) und begehbarer Berggasthof |
| [public/js/village.js](public/js/village.js), [crib.js](public/js/crib.js), [bookshop.js](public/js/bookshop.js), [cafe.js](public/js/cafe.js) | Café und Buchhandlung (beide mit begehbarem Innenraum), Weihnachtsmarkt, Schneefüchse, Skilangläufer, Dorfwegweiser und lebende Krippe |
| [public/js/album.js](public/js/album.js) | Sammelheft mit Stickern |
| [public/js/cabin.js](public/js/cabin.js) | Unser Häuschen: Standortsuche, Blockhaus samt Garten, begehbare Stube ohne Abblenden (echte Fenster und Tür); Modelle aus [assets/blender/blockhaus.py](assets/blender/blockhaus.py) und [blockstube.py](assets/blender/blockstube.py) |
| [public/js/graukatze.js](public/js/graukatze.js) | Graue Katze vor dem Häuschen: Wegsuche ums Haus, Herbeirennen, Miauen; Modell aus [assets/blender/cat.py](assets/blender/cat.py) |
| [public/js/stubenlicht.js](public/js/stubenlicht.js) | Licht, Schatten und Oberflächen der Stube in einem Shader (Feuerschein, Kerzen, Mond durchs Fenster; Holz, Stein, Stoff, Teppich …) ohne echte Lampen in der Szene. Die Schatten liegen als 3D-Raster in `public/models/blockstube.bin`: nach Änderungen an `blockstube.py` erst dieses, dann [stubenlicht.py](assets/blender/stubenlicht.py) in Blender ausführen, danach `npm run optimize-models` |
| [public/js/ways.js](public/js/ways.js) | Gestaltete Wege zum Bahnhof (Kopfsteinpflaster, Laternen mit Girlanden, Wegschild, Gepäckkarren, Bank) und zum Blockhaus (Holzscheiben, Lichterbogen mit Herz, Schneeball-Laternen, Fußspuren zu zweit) |
| [public/js/mail.js](public/js/mail.js) | Briefkasten: Wunschzettel schreiben, Antwort vom Weihnachtsmann lesen |
| [public/js/unlocks.js](public/js/unlocks.js) | Freischaltung der Winteraktivitäten: Standard-Tage, Prüfung, Hinweisschilder (auch vom Server und `/admin` benutzt) |
| [public/js/nordgruss.js](public/js/nordgruss.js) | Grüße aus dem Norden im Dorf (vor Heiligabend); Texte und Briefansicht in [public/js/gruesse.js](public/js/gruesse.js) |
| [public/js/northpole.js](public/js/northpole.js) | Nordpol (ab 24.12.): eigene Szene und Strecke, Weihnachtsmann, Wichtel, Schlitten, silbernes Glöckchen; Tiere in [public/js/arctic.js](public/js/arctic.js) (Modelle aus [assets/blender/arctic.py](assets/blender/arctic.py)), Nordlichter in [public/js/aurora.js](public/js/aurora.js); Modelle aus [assets/blender/nordpol.py](assets/blender/nordpol.py); Kuppel, Berg mit Haus, Rutsche, Startbahn und Wälder in [public/js/npland.js](public/js/npland.js) (Modelle aus [assets/blender/npdome.py](assets/blender/npdome.py)) |
| [public/js/nppack.js](public/js/nppack.js), [npflight.js](public/js/npflight.js), [npbook.js](public/js/npbook.js), [nppost.js](public/js/nppost.js) | Mitmachen am Nordpol: Geschenke packen, Rundflug, Goldenes Buch, Postamt; Modelle aus [assets/blender/npfun.py](assets/blender/npfun.py) |
| [content.example/](content.example/) | Neutrale Vorlage; Kopie nach `content/` = **deine Inhalte** (nicht im Git) |

## Tests

Automatische End-to-End-Tests (Playwright, echter Browser):

```
npm install && npx playwright install chromium   # läuft lokal; die CI prüft nur Inhalte und Server (Rendering ohne GPU ist dort zu langsam)
npm test                                                  # startet eigenen Server
TARGET=http://localhost:8099 ADMIN_TOKEN=... npm test      # gegen laufenden Container
```

`npm run test:all` führt alle Prüfungen aus `tests/` parallel aus (mit Grafikkarte rund 15 Minuten statt einer Dreiviertelstunde; `node tests/all.mjs -j 3 nordpol train` für eine Auswahl, Protokolle in `screenshots/logs/`).

Weitere Prüfungen liegen in `tests/` (z. B. `node tests/polish.mjs`; zu den Winteraktivitäten `unlocks.mjs` (Freischaltung: Tage, Schilder, Minikarte, Dorfbewohner-Hinweise, Zurückstellen mitten in einer Aktivität, Admin-Felder), `skate.mjs`, `curling.mjs`, `snowfight.mjs`, `bakery.mjs`, `train.mjs`, `nordpol.mjs`, `race.mjs` (Schneemobil-Rennen), `smjump.mjs` (Schneemobil-Sprünge über die Schneewellen), `starjump.mjs` (Sternschanze), `glacier.mjs` (Gletscherpfad: Weg, Brücken, Bank, Troll, Höhle), `maerchen.mjs` (Märchenstationen, Felstunnel, Tanz mit Brummel), `skihang.mjs` (Skihang: Lage, Fahrphysik, Lift, Torlauf, Leute, Sticker, Handy hoch/quer), `gondel.mjs` (Schanzenbahn, Laternenweg, Tribüne, Abstellplatz, Jubel; Teile einzeln startbar), `mail.mjs` (Wunschzettel: Schreiben, Antwort am nächsten Tag, Wunschpost im Admin), `cabin.mjs` (Blockhaus: freier Standort, hinein und hinaus, alles im Innenraum, Handyformat), `bookshop.mjs` (Buchhandlung: hinein und hinaus, stöbern, Eule, Lesesessel mit Umblättern, Handyformat), `village.mjs` (Café mit Sitzplatz, Buchhandlung, Marktstände, Füchse, Skiloipe, lebende Krippe, Sammelheft), `npfun.mjs` (Goldenes Buch, Postamt, Geschenke packen, Mitfliegen), `npsecret.mjs` (ein kleines Geheimnis rund um den Nordpol, erst ab dessen Freischaltung – Näheres im Kopf von `northpole.js`), `gaze.mjs` (Blicksteuerung: Knöpfe nur für das, was man aus der Nähe anschaut), `vehicles.mjs`, `grove.mjs`, `decorate.mjs`, `sky.mjs`, `rocks.mjs` – Software-Rendering, dauern ein paar Minuten). `layout.mjs` prüft in fünf Bildschirmformaten (Handy hoch/quer, kleines Handy hoch/quer, Desktop), dass sich Bedienelemente und Einblendungen nirgends überlappen oder aus dem Bild ragen; `perf-probe.mjs` misst Zeichenaufrufe, Dreiecke und Bildzeit (Vergleichswert). Screenshots landen in `screenshots/` (nicht im Git).

## Lizenz & Herkunft

- Code: [MIT](LICENSE).
- 3D-Modelle (`public/models/*.glb`): vollständig selbst per Skript erzeugt (`assets/blender/*.py`, Blender 5.3), ohne fremde Vorlagen oder Texturen; gleiche Lizenz wie der Code.
- Töne werden zur Laufzeit synthetisiert (WebAudio), Schriften sind Systemschriften (keine Webfonts), Icons selbst gezeichnet.
- Abhängigkeiten: [three.js](https://threejs.org) (MIT); zum Testen Playwright (Apache-2.0).
- Eigene Fotos, Musik und Texte in `content/` gehören dir und sind nicht Teil des Repos.
- Sicherheitshinweise: [SECURITY.md](SECURITY.md).
