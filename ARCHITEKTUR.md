# Technischer Plan (Entwurf)

Ziel: Kleine, robuste Web-App im Docker-Container auf dem HomeServer, am Handy bedienbar,
Inhalte als einfache Dateien austauschbar, ohne Neu-Build.

## Stack-Vorschlag

**Variante A (empfohlen): Statisches Frontend + winziges Backend**
- Frontend: Vanilla HTML/CSS/JS (oder Vite + leichtes Framework), keine schweren Abhängigkeiten
- Backend: Node.js (Express/Fastify) oder Python (FastAPI) – nur für:
  - Serverseitige Datumsprüfung (Türchen vorher nicht abrufbar, auch nicht per URL-Raten)
  - Speichern von Rückkanal-Daten (Wünsche, Gutschein "eingelöst", Rätselstand)
  - Admin/Test-Modus
- Persistenz: JSON-Dateien oder SQLite in einem Docker-Volume
- Inhalte: `content/doorXX/` mit `door.json` + Medien

**Variante B: Rein statisch (nginx)**
- Einfachste Variante, aber Datum nur im Browser geprüft (spoilerbar per Dev-Tools/URL).
- Für eine liebevolle Überraschung reicht das ggf., aber kein Rückkanal.

Empfehlung: Variante A. Aufwand nur wenig höher, gibt Spoiler-Schutz und Rückkanal.

## Ordnerstruktur (Ziel)

```
Adventskalender/
  docker-compose.yml
  Dockerfile
  app/                  # Server + Frontend
    server/
    public/             # HTML/CSS/JS, Typen-Komponenten (text, photo, quiz, ...)
  content/              # NUR Inhalte, per Volume gemountet -> ohne Rebuild änderbar
    config.json         # Titel, Startdatum, Namen, Theme, Admin-Passwort-Hash
    door01/
      door.json         # { "type": "text", "title": "...", "body": "...", ... }
      foto1.jpg
    door02/ ...
  data/                 # Laufzeitdaten (Volume): Fortschritt, Antworten
```

Wichtig: Jedes Türchen ist ein Ordner mit einer `door.json`. Neuen Inhalt nachliefern
heißt: Datei ablegen, fertig (Container muss nicht neu gebaut werden).

## Beispiel door.json

```json
{
  "day": 8,
  "type": "quiz",
  "title": "Wie gut kennst du uns?",
  "intro": "Fünf Fragen. Keine Panik.",
  "questions": [
    { "q": "Wo haben wir uns zum ersten Mal getroffen?", "options": ["...", "..."], "answer": 0 }
  ],
  "onComplete": { "message": "Volle Punktzahl, wie immer." }
}
```

## Docker / Deployment

- Ein Container, Port intern z. B. 3000.
- `docker-compose.yml` mit zwei Volumes: `./content:/app/content:ro` und `./data:/app/data`.
- Zeitzone setzen: `TZ=Europe/Berlin` (wichtig für Türchen-Freischaltung um 0:00).
- Zugriff im Heimnetz: `http://homeserver:PORT`. Optional per Reverse Proxy
  (Traefik/Nginx Proxy Manager/Caddy) mit Subdomain, z. B. `advent.<deine-domain>`.
- Von unterwegs: nur über VPN (WireGuard) **oder** Reverse Proxy mit HTTPS + einfachem Login.
  Keine ungeschützte Freigabe ins Internet (private Fotos!).
- Healthcheck-Endpoint + `restart: unless-stopped`.

## Spoiler-Schutz & Admin

- Server liefert `/api/door/:n` nur, wenn `heute >= 1.12.` + n bzw. Test-Modus aktiv.
- Medien-Dateien ebenfalls nur über geschützte Route (nicht direkt statisch ausliefern).
- Admin-Ansicht (`/admin`, Passwort): Vorschau aller Türchen, Zeit-Override
  ("tue so, als sei heute der 15.12."), Antworten ansehen.
- Wichtig für dich: Beim Testen sieht man alle Überraschungen. Dafür Zeit-Override nutzen,
  Inhalte aber nicht vorher durchklicken, wenn du es selbst spannend behalten willst.

## Komponenten (Frontend)

Eine Renderer-Funktion pro Typ aus IDEEN.md (Abschnitt B):
`text`, `photo`, `gallery`, `audio`, `video`, `coupon`, `quiz`, `riddle`, `memory`,
`puzzle`, `map`, `timeline`, `counter`, `scratch`, `input`, `hint`.
Gemeinsamer Rahmen: Öffnen-Animation, Konfetti/Schnee, Zurück-Button.
Neue Typen später einfach ergänzbar.

## Bauplan (Reihenfolge)

1. Gerüst: Container, Kalender-Übersicht mit 24 Türchen, Datumssperre, Test-Modus
2. Typen `text`, `photo`, `coupon`, `hint` (decken schon ~10 Türchen ab)
3. Typen `quiz`, `riddle`, `audio`, `counter`
4. Rückkanal (`input`, Gutschein einlösen)
5. Optik-Politur, Sound, PWA/Handy
6. Anspruchsvolle Typen (`memory`, `puzzle`, `map`, `scratch`, Mini-Spiel) nach Zeit
7. Deploy auf HomeServer, Test mit echtem Handy, Backup der `content/` und `data/`

## Risiken

- **Zeit:** Es sind nur wenige Tage bis zum 1.12. -> Reihenfolge oben einhalten, aufwendige Typen zuletzt.
- **Datenschutz:** Private Fotos, daher kein offener Internetzugang.
- **Spoiler:** Nicht mit ihrem Gerät/Browser testen; Test-Modus mit eigenem Browserprofil.
- **Server-Ausfall:** Kalender ist nur so zuverlässig wie der HomeServer. Backup der Inhalte
  als Notfall-Plan (z. B. lokale statische Version zum Anzeigen).
