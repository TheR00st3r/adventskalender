# Skisprung (Skihang, westlich vom Funpark)

Stand: umgesetzt (Gelände, Schanze, Spiel). Abgesprochen mit Michael. Code: `public/js/skisprung.js` (Gelände, Schanze, Spiel), Einhängen in `skihang.js`.

## Lage
Parallel zum Funpark, westlich davon (Mitte w = −80, lokale Koordinaten des Skihangs: s = Meter hangaufwärts, w = quer).
Der Westkamm rückt dafür nach außen. Anlaufturm oben (hinter dem Gipfelplateau), Tisch bei s ≈ 128, Aufsprunghang
nach unten, Auslauf bis in den Funpark-Auslauf.

## Ablauf (vier Phasen, je eine eigene Steuerung)
| Phase | Steuerung | Wertung |
|---|---|---|
| 1. Anlauf | Hoch/Runter (Handy: Stick) | Hocke im optimalen Bereich halten; Abweichung kostet Tempo. Tempo (km/h) wird angezeigt. |
| 2. Absprung | Leertaste / Knopf | Je näher an der Kante, desto besser. Zu früh: kurzer Sprung bis Fall. Zu spät: Sturz, 0 Punkte. |
| 3. Flug | Links/Rechts, Handy: Stick | Balance in der Mitte halten; die Ski wackeln seitlich, wenn sie nicht stimmt. Jede Abweichung kostet fließend Weite. |
| 4. Landung | Leertaste / Knopf | In der letzten Sekunde vor dem Boden fällt die Balance weg, ein Kreis schrumpft und erreicht beim Bodenkontakt 0 („LANDEN“). Je später der Druck, desto weiter. Zu früh: kürzerer Flug. Zu spät (mehr als 0,12 s nach dem Kontakt): Sturz, 0 Punkte. |
| Auslauf | automatisch | Kein Bremsen. |

Punkte = Weite in Metern ab der Kante. Keine Haltungsnoten. Bestweite wird gespeichert (localStorage).

## Technik
- Ein Höhenprofil `JP.yAt(s)` (aus `makeJumpProfile`) für Gelände, Schanze und Spiel (deterministisch, nicht `heightAt`).
- Der Sprung ist ein eigener Zustand (`R.state = 'jump'`) mit skripteter Bewegung, nicht die freie Fahrphysik.
- Eingabe über das vorhandene `input()` (`f`, `s`) und `hop()` (Leertaste).

## Eckwerte (Einstellwerte in `TUNE`, `skisprung.js`)
- Bahn: Tisch bei s 128, Turm oben s 164, Bahnmitte w −80, Aufsprunghang ca. 90 m lang, K-Punkt rot bei 70 m.
- Gemessen im Node-Test mit einem Bot: perfekt ca. 78–83 m, ohne Balance ca. 50 m, schlechte Hocke ca. 62 m, Absprung 6 m zu früh ca. 65 m, zu früh Landen ca. 43 m.
- Testhaken (Konsole): `__advent.world.skiJump()` (info, setAuto, hold), `skiJumpStart()`, `skiSim(sek)`.
