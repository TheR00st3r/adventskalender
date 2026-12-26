# Türchen befüllen

## Am einfachsten: die Einrichtungsseite

Öffne **`http://HOST:PORT/admin`** und melde dich mit deinem `ADMIN_TOKEN` an. Ein Assistent führt dich durch
**Start** (Titel, Begrüßung, Musik) → **Türchen 1–24** (Titel, Symbol, Minispiel, Texte, Gedichte, Fotos, Lieder, Videos,
Gutscheine, Quiz …) → **Dorfbewohner** (Namen, Sprüche) → **Überraschung** → **Fertig** (Prüfung, Datum zurücksetzen, Antworten).

- Alles wird automatisch gespeichert; Fotos lassen sich direkt hochladen (große Handy-Fotos werden automatisch verkleinert).
- Vor jedem Überschreiben legt der Server eine Sicherung in `content/.backup/` ab.
- **Tage tauschen oder verschieben:** In der Übersicht ein Türchen mit der Maus auf ein anderes ziehen, oder (auch am Handy) im Türchen unter „Verschieben / Tauschen“ den Zieltag wählen. Titel, Inhalt, Dateien und Minispiel (auch das Standard-Spiel) wandern mit. Schon geöffnete Türchen sind gesperrt.
- **Wieder schließen:** Bei geöffneten Türchen gibt es in der Übersicht und im Türchen „🔒 Schließen“. Dabei werden auch ihre Antworten und eingelösten Gutscheine zu diesem Tag gelöscht.
- „👁 Vorschau“ zeigt den Inhalt direkt auf der Einrichtungsseite (auch für noch gesperrte Tage, ohne Datum oder Fortschritt zu ändern). „Spiel ausprobieren“ und „Im Dorf ansehen“ zeigen Spiel und Dorf; „Im Dorf ansehen“ simuliert dafür das Datum.
- Der Docker-Ordner `content/` muss beschreibbar sein (in der docker-compose.yml bereits so eingestellt).
- Die Seite ist nur mit dem Admin-Passwort bedienbar – wähle ein langes, geheimes.

Die folgenden Abschnitte beschreiben das Dateiformat dahinter (für Fortgeschrittene oder zum Bearbeiten per Texteditor).

Alles Inhaltliche liegt in [content/](content/). Es braucht **keinen Neu-Build**: Datei speichern, Seite neu laden.
(Im Docker-Betrieb ist `content/` ein Volume.)

```
content/
  config.json        Titel, Intro-Text, Namen & Sprüche der Figuren, Hintergrundmusik
  shared/            frei zugängliche Dateien (z. B. musik.mp3)
  door01/
    door.json        der Inhalt des Türchens
    foto.jpg ...     Medien, die in door.json per Dateiname genannt werden
  door02/ ... door24/
```

Ein Türchen ohne `door.json` zeigt automatisch „wird noch vom Weihnachtsmann gefüllt".
Medien und Inhalte werden vom Server erst am jeweiligen Tag herausgegeben.

## Aufbau einer door.json

```json
{
  "title": "Titel im Fenster",
  "icon": "💌",
  "minigame": { "type": "catch", "count": 8 },
  "blocks": [
    { "type": "text", "text": "..." },
    { "type": "photo", "file": "foto.jpg", "caption": "..." }
  ]
}
```

- `minigame` ist optional. Fehlt es, gilt das Standard-Spiel aus `config.json` → `minigames` (für Türchen 7–24 schon vorbereitet). Mit `"minigame": null` öffnet sich das Türchen sofort ohne Spiel; eigene Angaben überschreiben den Standard.
- `blocks` werden untereinander angezeigt, beliebig kombinierbar.
- Kurzform für nur einen Block: `{ "title": "...", "type": "text", "text": "..." }`.

## Inhalts-Blöcke (`blocks`)

| type | Felder |
|---|---|
| `text` | `text`, `heading`, `signature`, `typewriter` (true = Schreibmaschine) |
| `poem` | `text`, `author` |
| `photo` | `file`, `caption` |
| `gallery` | `files`: Liste aus `"a.jpg"` oder `{ "file": "a.jpg", "caption": "..." }` |
| `audio` | `file` (mp3/m4a), `title`, `lyrics` |
| `spotify` | `url` (Spotify-Link zu Lied/Album/Playlist), `title`, `lyrics`, `autoplay` (Standard: Lied startet beim Öffnen von selbst; `false` = nur Play-Knopf) – eingebetteter Spotify-Player; ohne Spotify-Login im Browser spielt er nur 30-Sekunden-Ausschnitte |
| `video` | `file` (mp4), `poster` |
| `hint` | `emoji`, `text` (große Mitteilung, z. B. Hinweis auf echte Aktion) |
| `coupon` | `title`, `text`, `valid`, `key` – „Einlösen"-Knopf, wird gespeichert |
| `quiz` | `questions`: `[{ "q", "options": [...], "answer": 0 }]`, `successText` |
| `input` | `prompt`, `placeholder`, `multiline`, `button`, `key` – sie kann etwas eintragen |
| `link` | `url`, `label` |

Dateinamen beziehen sich auf den Türchen-Ordner. `shared/musik.mp3` verweist auf `content/shared/`.

## Minispiele (`minigame`)

| type | Parameter |
|---|---|
| `catch` | `count` (Anzahl Flocken), `symbols` (z. B. `["❄️","⭐"]`), `bad` (z. B. `["🪨"]` = Kohle, die man nicht antippen darf), `badChance`, `intro` |
| `memory` | `pairs` (bis 10), `symbols` oder `images` (Dateinamen im Türchen-Ordner), `intro` |
| `sequence` | `rounds` (Länge der Folge) |
| `slide` | `image` (optional; sonst Zahlenkacheln) – Schiebepuzzle 3×3 |
| `word` | `word` (Lösungswort; Ä/Ö/Ü als AE/OE/UE), `hint` |
| `odd` | `rounds` – Finde das Symbol, das anders aussieht (Felder wachsen von 3×3 bis 6×6) |
| `numbers` | `count` – Zahlen 1…N der Reihe nach antippen |
| `lightsout` | `size` (3–6) – alle Lichter zum Leuchten bringen, Tippen schaltet die Nachbarn mit um (immer lösbar) |
| `timing` | `hits` – Stern im grünen Bereich treffen, wird schneller und enger |
| `maze` | `size` (8 = leicht, 11 = größer) – Labyrinth per Wischen/Pfeilen/Pfeiltasten |
| `hangman` | `word`, `hint`, `lives` – Galgenmännchen mit Schneemann (Ä/Ö/Ü erlaubt) |
| `stack` | `levels` – Geschenke stapeln, überstehende Teile fallen ab |
| `runner` | `count` – Rudolf hüpft über Hindernisse (Tippen/Leertaste) |
| `whack` | `count` – Schneemänner antippen, Kohle-Grinche meiden |

**Standard-Zuordnung** (`config.json` → `minigames`): 7 odd · 8 catch+Kohle · 9 numbers · 10 lightsout · 11 timing · 12 memory · 13 whack · 14 maze · 15 hangman · 16 sequence · 17 stack · 18 runner · 19 slide · 20 word · 21 memory (10 Paare) · 22 maze (groß) · 23 lightsout 5×5 · 24 catch-Finale. Bei Spielen mit Lösungswort (15, 20) passt du `word`/`hint` an – gern etwas Persönliches.

Ein unbekannter Typ zählt als „gewonnen". Neue Spiele: in [public/js/minigames2.js](public/js/minigames2.js) (oder minigames.js) ein Eintrag in `extraGames`/`games`. Automatischer Test aller Spiele: `node tests/minigames.mjs`.

## config.json

- `title`, `intro`: Überschrift und Willkommenstext
- `year`: `null` = aktuelles Jahr (bis Ende Juni gilt noch der letzte Dezember, alle Türchen bleiben offen)
- `names`, `quotes`: Namen und Sprüche, die die Figuren beim Antippen sagen (gern persönlich machen: Insider!)
- `music`: z. B. `"shared/musik.mp3"` (Hintergrundmusik mit Ein/Aus-Knopf)
- `freischaltung`: ab welchem Dezembertag die Winteraktivitäten da sind, z. B. `{ "skate": 4, "bakery": 8 }` (0 = immer, fehlt = Standard; siehe README → Freischaltung)

Die Beispiele in `door01`–`door06` zeigen fast alles; zum Löschen/Überschreiben gedacht.

## Testen mit Admin-Modus

Einmalig im Browser öffnen: `http://HOST:PORT/?admin=DEIN_TOKEN`.
Unten links erscheint die Admin-Leiste: Kalenderdatum simulieren (z. B. 24.12.), Fortschritt zurücksetzen,
Antworten ansehen, Minispiele überspringen. Türchen, die du mit Admin-Link öffnest, gelten nicht als geöffnet, und
abgeschickte Antworten oder eingelöste Gutscheine werden nicht gespeichert. **Vor dem Schenken**: „Echtzeit" setzen und „Fortschritt zurücksetzen" drücken,
und nicht im Browser/Handy der beschenkten Person den Admin-Link öffnen.
`?skipintro` überspringt den Willkommensbildschirm.

## Werkzeuge zum Befüllen

```
npm run new-door -- 7 memory     # legt content/door07/door.json als Vorlage an (Spiel optional: catch | memory | sequence | slide | word)
npm run check                    # prüft alle 24 Türchen: JSON, Block- und Spieltypen, fehlende Fotos/Audios, zu große oder HEIC-Dateien
```

Tipps für Fotos: als **JPG** speichern (iPhone-HEIC zeigen Browser nicht an), Kantenlänge ca. 1600–2000 px reichen, Ziel unter 1 MB pro Bild – das lädt auf dem Handy flott. Dateien einfach in den Türchen-Ordner legen und mit `"file": "name.jpg"` einbinden; nach dem Speichern ist **kein Neustart** nötig.
