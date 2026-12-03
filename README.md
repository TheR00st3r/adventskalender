# Interaktiver Adventskalender: Winterdorf in 3D

![Das Winterdorf in der Übersichtsansicht](docs/screenshot.jpg)

Ein 3D-Winterdorf mit 24 Häuschen rund um einen Weihnachtsbaum. Figuren und Schneemänner laufen
herum und plaudern, wenn man sie antippt. Jedes Häuschen ist ein Türchen: Es öffnet sich erst am
jeweiligen Tag, und vorher muss ein kleines Minispiel gelöst werden. Dahinter: Texte, Gedichte,
Fotos, Lieder, Videos, Gutscheine, Quiz, Wünsche ...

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

**Fortschritt:** Unter `/admin` → „📊 Fortschritt“ siehst du geöffnete Türchen, gefundene Sterne, den Schneemann und wie oft die Spaß-Aktionen im Dorf ausgelöst wurden. Besuche mit Admin-Link zählen bei Sternen, Schneemann und Aktionen nicht mit.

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

Laternen aus Gusseisen mit Lichtkegel, Lichterketten von Laterne zu Laterne, Häuser mit Schindeldach, Holzwänden, Fenstermotiven, Wetterfahne/Vogelhaus/Schlitten u. a., Türkränze mit Nummer, Fußspuren und Schneewehen, drei Baumarten, Teich mit Schlittschuhläufern, Lagerfeuer, Marktstand, Rentiere, Dorfbewohner mit Laternen, Nordlicht, Wolken, Sternschnuppen, Weihnachtsmann-Schlitten, Windböen, Klangkulisse (Wind, Schritte, Feuer, Glocken; Knopf 🔊 oben rechts). Auf schwachen Geräten schaltet das Dorf nach ein paar Sekunden automatisch Effekte ab.

## Zusätze, Easter Eggs & Spielereien

Auf dem Dorfplatz und im Dorf gibt es einiges zu entdecken (vor Ort erscheint ein Knopf bzw. Taste `E`):

- **Adventskranz** (Kerzen = echte Advents-Sonntage), **Wegweiser** mit Countdown bis Heiligabend, **Briefkasten** an den Weihnachtsmann, **Heiße Schokolade** am Marktstand, **Feuerwerk** am Weihnachtsbaum, **Iglu**, **Schneemann-Bauplatz** (3 Schritte), **Rodelbahn** auf dem Hügel.
- **Schneebälle** (`F`), **Hüpfen** (Leertaste), **Schneeengel** (`X`), **Fotomodus** (`P`), **Minikarte** (`M`), **Hilfe** (❓).
- **7 goldene Sterne** sind versteckt (Zähler oben links).
- Tiere: Uhu, Hasen, Rotkehlchen; Katzen in Fenstern; Chor singt „Stille Nacht“.
- Der **Mond** zeigt die echte Mondphase des Tages. Gelegentlich **Schneesturm**.
- **Weihnachtsmann** fliegt vorbei: antippen = er wirft ein Geschenk (Texte: `content/config.json` → `special.gifts`).
- **Sternen-Herz mit Widmung** am Nachthimmel (`special.name`, `special.message`): wer lange hinschaut, bekommt die Nachricht.
- **Konami-Code** (↑↑↓↓←→←→ B A): Weihnachts-Disco. Beim Öffnen von Türchen 24 gibt es Feuerwerk.

Anpassen in `content/config.json`: `special: { "name": "...", "message": "...", "starsMessage": "...", "snowKingMessage": "...", "gifts": ["...", "..."] }`.

Technik: Statische Teile von Häusern, Bäumen und Laternen werden beim Laden zu wenigen Meshes verschmolzen (ca. 2000 statt ~8000 Draw-Calls). Auf schwachen Geräten schaltet sich die Qualität automatisch herunter. Gemessen werden Zeichenaufrufe, Dreiecke und Bildzeit mit `node tests/perf-probe.mjs` (Software-Rendering, nur als Vergleichswert).

## Modelle aus Blender

Dorfbewohner, Rentiere, Schneemänner, Hasen, Uhu, Rotkehlchen, der Schlitten des Weihnachtsmanns und die Hausdächer sind in Blender (4.5, per Skript) modelliert und als `public/models/*.glb` eingebunden (Rückfall: prozedurale Figuren in `characters.js`, falls eine Datei fehlt).
Quellen: `assets/blender/*.py` (gemeinsame Helfer in `bl.py`: Teile verschmelzen, glätten, Vertexfarben, Gelenk-Knoten).

```
cd assets/blender
"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe" --background --python villager.py   # erzeugt public/models/villager.glb
cd ../../tests && node view-model.mjs villager 0.9 3.4                                                 # Vorschau aus 4 Richtungen
```

Das Detailniveau steuert `FACE_SCALE` (Standard 0.4; `FACE_SCALE=1.0` ergibt das alte, rund 2,3-mal feinere Netz): Zielgröße der verschmolzenen Körper und Ausdünnung der Einzelteile beim Export (`bl.py`).

Namen der Knoten (z. B. `head`, `armL`, `legFL`) werden in `characters.js` für die Animation benutzt; Materialnamen `coat`, `hat`, `scarf`, `hair` werden je Figur umgefärbt.

## Steuerung

Standard ist ein **Spaziergang in Ich-Perspektive** durch das Dorf; über den Knopf oben rechts lässt sich auf eine **Übersicht** (Drohnen-Ansicht) umschalten. Die Wahl wird im Browser gemerkt.

| | Rechner | Handy |
|---|---|---|
| Laufen | `W A S D` / Pfeiltasten, `Shift` = rennen | Daumen links auf den Bildschirm legen: der Joystick erscheint dort (stufenlos bis Rennen); Boden antippen = dorthin gehen |
| Umschauen | Maus ziehen (links gedrückt) oder Klick ins Leere = Maus gefangen (Fadenkreuz in der Mitte, `Esc` gibt sie frei) | rechts auf dem Bildschirm wischen |
| Türchen öffnen | Haus anklicken oder vor der Tür `E` | Haus antippen oder den Knopf „Türchen N öffnen" |
| Figur ansprechen | anklicken | antippen |
| Zum heutigen Türchen | Knopf „Heute" (läuft automatisch hin) | dito |
| Alle Türchen auf einen Blick | Knopf „Türchen" oder `T`, Antippen läuft zum Haus | Knopf 📅 |
| Karte / Foto / Hilfe | `M` / `P` / `H` | Karte antippen / 📷 / ❓ |
| Vollbild | Knopf ⛶ | Knopf ⛶ (startet beim ersten Antippen automatisch; iPhone: „Zum Home-Bildschirm“) |
| Lautstärke | ❓ → Regler | dito |

Kollisionen mit Häusern, Bäumen, Weihnachtsbaum, Feuer und Marktstand sind eingebaut; über den Teich kann man laufen.

## Komfort & Technik

- **Ladescreen** mit Fortschrittsbalken und lustigen Sprüchen; freundliche Fehlerseite mit „Nochmal versuchen“, falls der Server nicht erreichbar ist (Abfragen werden bei WLAN-Aussetzern wiederholt).
- **Wegweiser** (Pfeil/Pin) zum heutigen Türchen, **Position bleibt beim Neuladen erhalten**, Kopfzeile blendet sich in Ruhe aus.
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
| [content.example/](content.example/) | Neutrale Vorlage; Kopie nach `content/` = **deine Inhalte** (nicht im Git) |

## Tests

Automatische End-to-End-Tests (Playwright, echter Browser):

```
npm install && npx playwright install chromium   # läuft lokal; die CI prüft nur Inhalte und Server (Rendering ohne GPU ist dort zu langsam)
npm test                                                  # startet eigenen Server
TARGET=http://localhost:8099 ADMIN_TOKEN=... npm test      # gegen laufenden Container
```

Weitere Prüfungen liegen in `tests/` (z. B. `node tests/polish.mjs`). Screenshots landen in `screenshots/` (nicht im Git).

## Lizenz & Herkunft

- Code: [MIT](LICENSE).
- 3D-Modelle (`public/models/*.glb`): vollständig selbst per Skript erzeugt (`assets/blender/*.py`, Blender 4.5), ohne fremde Vorlagen oder Texturen; gleiche Lizenz wie der Code.
- Töne werden zur Laufzeit synthetisiert (WebAudio), Schriften sind Systemschriften (keine Webfonts), Icons selbst gezeichnet.
- Abhängigkeiten: [three.js](https://threejs.org) (MIT); zum Testen Playwright (Apache-2.0).
- Eigene Fotos, Musik und Texte in `content/` gehören dir und sind nicht Teil des Repos.
- Sicherheitshinweise: [SECURITY.md](SECURITY.md).
