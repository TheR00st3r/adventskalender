# Skisprung (Skihang, östlich außerhalb von Ostkamm und Umfahrung)

Stand: umgesetzt (Gelände, Schanze, Spiel). Abgesprochen mit Michael. Code: `public/js/skisprung.js` (Gelände, Schanze, Spiel), `public/js/schanzenanlage.js` (Turm, Aufzüge, Arena, Zuschauer), Einhängen in `skihang.js`. Test: `node tests/skisprung.mjs`.

## Lage
Parallel zur Piste, östlich hinter Ostkamm und Umfahrung (Mitte w = +175, x ≈ 203, als Rinne in einem eigenen Berg, siehe `jumpShape`; der Westen gehört dem Gletscherpfad, lokale Koordinaten des Skihangs: s = Meter hangaufwärts, w = quer).
Zugang zu Fuß vom Dorfrand im Osten (zweites Gebiet in `WELT`, `plaetze.js`). Anlaufturm oben (s 164), Tisch bei s ≈ 128, Aufsprunghang
nach unten, Auslauf (s 5–30) fast eben, davor fällt der Boden ins Tal ab. Fernberge halten Abstand (`nearJump`).

## Anlage
- **Schrägaufzug** östlich neben der Bahn (s 25–156, w +17 und +19,4): zwei Kabinen, gegenläufig, 15 s; unten in der Arena und oben am Turm einsteigen.
- **Turm** hinter dem Startbalken (s 172): gläserner Aufzug, 7 s, danach geht es durch das Starthaus direkt an den Start. „Nochmal“ nach dem Sprung startet ohne Aufzug.
- **Arena**: Bande mit Lücke zum Aufzug (s 20,5–26), Zieltor bei s 34, Anzeigetafel, zwei Tribünen (rund 150 einfache Figuren in 4 Zeichenaufrufen), drei ansprechbare Fans, Kampfrichterturm am K-Punkt (nur Kulisse, keine Haltungsnoten).
- **Publikum** (`react`): `spannung` im Flug, `jubel` nach der Landung (länger ab K 70), `oh` beim Sturz; Klänge in `audio.crowd()`.
- Präparierter Schnee und Flutlicht kommen aus denselben Funktionen wie auf der Piste (`strip`, `masts` in `skihang.js`).

## Ablauf (vier Phasen, je eine eigene Steuerung)
| Phase | Steuerung | Wertung |
|---|---|---|
| 1. Anlauf | Hoch/Runter (Handy: Stick) | Hocke im optimalen Bereich halten; Abweichung kostet Tempo. Tempo (km/h) wird angezeigt. |
| 2. Absprung | Leertaste / Knopf | Je näher an der Kante, desto besser. Zu früh: kurzer Sprung bis Fall. Zu spät: Sturz, 0 Punkte. |
| 3. Flug | Links/Rechts, Handy: Stick | Balance in der Mitte halten; die Ski wackeln seitlich, wenn sie nicht stimmt. Jede Abweichung kostet fließend Weite. |
| 4. Landung | Leertaste / Knopf | In der letzten Sekunde vor dem Boden fällt die Balance weg, ein Kreis schrumpft und erreicht beim Bodenkontakt 0 („LANDEN“). Je später der Druck, desto weiter. Zu früh: kürzerer Flug. Zu spät (mehr als 0,12 s nach dem Kontakt): Sturz, 0 Punkte. |
| Auslauf | automatisch | Kein Bremsen. |

Punkte = Weite in Metern ab der Kante. Keine Haltungsnoten. Bestweite und die fünf weitesten Sprünge mit Datum und Uhrzeit werden gespeichert (localStorage `skisprung`: `best`, `jumps`, `top: [{ d, t }]`) und stehen auf der Rekordtafel zwischen Tribüne und Talstation. Eine Bestweite aus der Zeit vor der Tafel erscheint dort „ohne Datum“.

## Technik
- Ein Höhenprofil `JP.yAt(s)` (aus `makeJumpProfile`) für Gelände, Schanze und Spiel (deterministisch, nicht `heightAt`).
- Der Sprung ist ein eigener Zustand (`R.state = 'jump'`) mit skripteter Bewegung, nicht die freie Fahrphysik.
- Eingabe über das vorhandene `input()` (`f`, `s`) und `hop()` (Leertaste).

## Wettkampf
Zwei Durchgänge gegen Moni, Korbi und Monis Opa, die Weiten zählen zusammen; ein Sturz zählt 0 m. 1,2 s nach dem Ausgleiten wechselt die Anzeigetafel von der eigenen Weite zum Stand (`showCup`, `anlage.table`). Stufen 1–5 wie im Rennen ([wettkampf.md](wettkampf.md)): je Stufe springen die drei 5,5 m weiter. Verlassen bricht den Wettkampf ab.

## Eckwerte (Einstellwerte in `TUNE`, `skisprung.js`)
- Bahn: Tisch bei s 128, Turm oben s 164, Bahnmitte w +175, Aufsprunghang ca. 90 m lang, K-Punkt rot bei 70 m.
- Gemessen im Test mit einem Bot: perfekt ca. 87 m, ohne Balance ca. 49 m, schlechte Hocke ca. 73 m, Absprung 6 m zu früh ca. 78 m, 0,9 s zu früh Landen ca. 79 m (`tests/skisprung.mjs`).
- Testhaken (Konsole): `__advent.world.skiJump()` (info, setAuto, hold), `skiJumpStart()` (gleich am Start, ohne Aufzug), `skiSim(sek)`.
