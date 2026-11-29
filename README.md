# Interaktiver Adventskalender: Winterdorf in 3D

Ein 3D-Winterdorf mit 24 Häuschen rund um einen Weihnachtsbaum. Figuren und Schneemänner laufen
herum und plaudern, wenn man sie antippt. Jedes Häuschen ist ein Türchen: Es öffnet sich erst am
jeweiligen Tag, und vorher muss ein kleines Minispiel gelöst werden. Dahinter: Texte, Gedichte,
Fotos, Lieder, Videos, Gutscheine, Quiz, Wünsche ...

Läuft als Docker-Container auf dem HomeServer (Node.js + Three.js, keine Datenbank, kein Build-Schritt).

## Status

- [x] Ideen gesammelt -> [IDEEN.md](IDEEN.md) (Konzept gewählt: Variante 5 "Kleine Welt")
- [x] **Grundgerüst fertig** (3D-Dorf, Datumssperre, Minispiele, Inhalts-Typen, Admin-Modus, Docker)
- [ ] Türchen-Inhalte festlegen und befüllen -> [CONTENT.md](CONTENT.md)
- [ ] Echt-Aktionen besprechen (IDEEN.md, Abschnitt C)
- [ ] Auf dem HomeServer deployen, am echten Handy testen

## Schnellstart

Lokal (Node >= 20):

```
npm install
ADMIN_TOKEN=geheim npm start        # PowerShell: $env:ADMIN_TOKEN="geheim"; npm start
```

Dann `http://localhost:3000/?admin=geheim` (Admin-Leiste ⚙ am Rand, Datum simulieren; am Handy zunächst eingeklappt).

Docker (HomeServer) – beim ersten Mal die eigenen Inhalte aus der Vorlage anlegen (`content/` und `.env` sind nicht im Git, damit Privates privat bleibt):

```
cp -r content.example content   # neutrale Beispiele, dann in der Admin-Seite /admin oder per Hand anpassen
cp .env.example .env            # ADMIN_TOKEN ändern!
```

Dann:

```
docker compose up -d --build
```

- Erreichbar unter `http://HOMESERVER:PORT`. Zeitzone ist `Europe/Berlin` (Türchen öffnen um 0:00).
- `./content` (Inhalte) und `./data` (Fortschritt, Antworten) sind Volumes. Inhalte ändern = Datei speichern, **kein Rebuild**.
- Nicht ungeschützt ins Internet stellen (private Fotos). Von unterwegs: VPN oder Reverse Proxy mit HTTPS.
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

Technik: Statische Teile von Häusern, Bäumen und Laternen werden beim Laden zu wenigen Meshes verschmolzen (ca. 2000 statt ~8000 Draw-Calls). Auf schwachen Geräten schaltet sich die Qualität automatisch herunter.

## Modelle aus Blender

Dorfbewohner, Rentiere, Schneemänner, Hasen, Uhu, Rotkehlchen, der Schlitten des Weihnachtsmanns und die Hausdächer sind in Blender (4.5, per Skript) modelliert und als `public/models/*.glb` eingebunden (Rückfall: prozedurale Figuren in `characters.js`, falls eine Datei fehlt).
Quellen: `assets/blender/*.py` (gemeinsame Helfer in `bl.py`: Teile verschmelzen, glätten, Vertexfarben, Gelenk-Knoten).

```
cd assets/blender
"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe" --background --python villager.py   # erzeugt public/models/villager.glb
cd ../../tests && node view-model.mjs villager 0.9 3.4                                                 # Vorschau aus 4 Richtungen
```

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
| [ARCHITEKTUR.md](ARCHITEKTUR.md) | Technische Überlegungen (ursprünglicher Entwurf) |

## Dateien

| Datei | Zweck |
|---|---|
| [IDEEN.md](IDEEN.md) | Brainstorming |
| [CONTENT.md](CONTENT.md) | Anleitung zum Befüllen der Türchen |
| [OFFENE-FRAGEN.md](OFFENE-FRAGEN.md) | Offene Entscheidungen |

## Tests

Automatischer End-to-End-Test (Playwright, echter Browser, Screenshots nach `screenshots/`):

```
cd tests && npm install && npx playwright install chromium
node e2e.mjs                                                   # startet eigenen Server
TARGET=http://localhost:8099 ADMIN_TOKEN=... node e2e.mjs      # gegen laufenden Container
```

Tests: `npm test` (Playwright nötig: `npm i` und `npx playwright install chromium`). Stand: 57/57 Prüfungen bestanden (lokal und gegen den Docker-Container, Desktop + Handy-Ansicht).
