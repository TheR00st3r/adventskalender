# Skisprung (Skihang, östlich außerhalb von Ostkamm und Umfahrung)

Stand: umgesetzt (Gelände, Schanze, Spiel). Abgesprochen mit Michael. Code: `public/js/skisprung.js` (Gelände, Schanze, Spiel), `public/js/schanzenanlage.js` (Turm, Aufzüge, Arena, Zuschauer), Einhängen in `skihang.js`. Test: `node tests/skisprung.mjs`.

## Lage
Parallel zur Piste, östlich hinter Ostkamm und Umfahrung (Mitte w = +175, x ≈ 203, als Rinne in einem eigenen Berg, siehe `jumpShape`; der Westen gehört dem Gletscherpfad, lokale Koordinaten des Skihangs: s = Meter hangaufwärts, w = quer).
Zwei Zugänge, beide immer offen (Gebiete in `WELT`, Maße in `PLAETZE`, `plaetze.js`):
- **Oben zum Turmfuß:** Schanzenbahn vom Gipfel (`gondel.js`, 129 m, zwei Pendelkabinen). Vom Deck der Talstation sind es ein paar Schritte zum gläsernen Aufzug.
- **Unten zur Arena:** Laternenweg vom Dorf (`schanzenweg.js`, knapp 200 m ab dem Ringweg, höchstens 27 % steil, quer eben), auch für das Schneemobil, mit Abstellplatz westlich der Arena und einem Abzweig vor ihr herum zum Schrägaufzug.

Anlaufturm oben (s 164), Tisch bei s ≈ 128, Aufsprunghang
nach unten, Auslauf (s −14 bis 30) fast eben und lang genug zum Ausrollen, davor fällt der Boden ins Tal ab. Fernberge halten Abstand (`nearJump`).

## Anlage
- **Schrägaufzug** östlich neben der Bahn (s 25–156, w +17 und +19,4): zwei Kabinen, gegenläufig, 15 s; unten in der Arena und oben am Turm einsteigen. Die Strecke liegt auf einer quer ebenen Stufe des Hangs (`jumpShape`, `STUFE`). Beide Stationen haben einen Bahnsteig in Höhe des Kabinenbodens mit Stufen und Geländer (Laufhöhe: `anlage.floor`); unter dem waagerechten Kabinenboden sitzt ein Fahrgestell, das der Neigung folgt. Er fährt in beide Richtungen, auch zurück ins Tal.
- **Turm** hinter dem Startbalken (s 172): gläserner Aufzug, 7 s, danach geht es durch das Starthaus direkt an den Start. „Nochmal“ nach dem Sprung startet ohne Aufzug.
- **Arena**: Bande mit Lücke zum Aufzug (s 20,5–26), Zieltor bei s 34, Anzeigetafel hinter der Bande (wie die Rekordtafel im Dunst, von oben also nicht zu sehen), zwei Tribünen (rund 100 Dorfleute aus wenigen Instanz-Netzen, `public/js/zuschauer.js`); in der Westbande das Eingangstor vom Laternenweg her (s 1,75–6,25), drei ansprechbare Fans, Kampfrichterturm am K-Punkt (nur Kulisse, keine Haltungsnoten).
- **Publikum** (`react`): `spannung` im Flug, `jubel` nach der Landung (länger ab K 70), `oh` beim Sturz; Klänge in `audio.crowd()`.
- Präparierter Schnee und Flutlicht kommen aus denselben Funktionen wie auf der Piste (`strip`, `masts` in `skihang.js`).

## Ablauf (vier Phasen, je eine eigene Steuerung)
| Phase | Steuerung | Wertung |
|---|---|---|
| 1. Anlauf | Hoch/Runter (Handy: Stick) | Hocke im optimalen Bereich halten; Abweichung kostet Tempo. Tempo (km/h) wird angezeigt. Rund 1 s vor der Kante (`TUNE.crouchEnd`, 16 m) steht die Hocke fest und die Anzeige verschwindet, dann zählt nur noch der Absprung. |
| 2. Absprung | Leertaste / Knopf | Je näher an der Kante, desto besser. Zu früh: kurzer Sprung bis Fall. Zu spät: Sturz, 0 Punkte. |
| 3. Flug | Links/Rechts, Handy: Stick | Balance in der Mitte halten; die Ski wackeln seitlich, wenn sie nicht stimmt. Der Flug beginnt genau in der Mitte, nach 0,3 bis 0,7 s kommen zufällige Böen, die erste mal von links, mal von rechts. Jede Abweichung kostet fließend Weite. |
| 4. Landung | Leertaste / Knopf | In der letzten Sekunde vor dem Boden fällt die Balance weg, ein Kreis schrumpft und erreicht beim Bodenkontakt 0 („LANDEN“). Je später der Druck, desto weiter. Zu früh: kürzerer Flug. Zu spät (mehr als 0,12 s nach dem Kontakt): Sturz, 0 Punkte. |
| Auslauf | automatisch | Gleitet aus dem Hang und rollt etwa 6 s lang bis kurz vor die Bande aus; der Blick hebt sich dabei zur Anzeigetafel. |

Unten in der Anzeige steht in jeder Phase, was gerade zu drücken ist (`#sj-hint`: Tasten, auf dem Handy Stick und Knopf; die nötige Richtung leuchtet) und was als Nächstes kommt. Andere Meldungen warten so lange (`holdToasts` in `ui.js`) und erscheinen nach dem Verlassen.

Verlassen: `X` oder ✕ (`#sj-exit`), jederzeit. Ebenso in den Aufzügen, der Schanzenbahn und dem Sessellift (Warten abbrechen, Fahrt überspringen). `Esc` beendet nichts davon, bewusst: Der Browser gibt damit die Maus frei, Sprung und Fahrt laufen weiter.

Punkte = Weite in Metern ab der Kante. Keine Haltungsnoten. Bestweite und die fünf weitesten Sprünge mit Datum und Uhrzeit werden gespeichert (localStorage `skisprung`: `best`, `jumps`, `top: [{ d, t }]`) und stehen auf der Rekordtafel zwischen Tribüne und Talstation. Eine Bestweite aus der Zeit vor der Tafel erscheint dort „ohne Datum“.

## Zaun
Oben umgibt ein Holzzaun Turm, Gondelstation und Bergstation des Schrägaufzugs (`PLAETZE.schanzenzaun`, deckungsgleich mit der Weltgrenze). Zum Hang hin gibt es je einen Durchgang westlich und östlich der Bahn.

## Anfeuern
- Während des Sprungs läuten auf den Tribünen Kuhglocken und Holzratschen (im Anlauf leise, im Flug am lautesten, danach ausklingend, beim Sturz still). Der Ton entsteht in `audio.js` (`anfeuern`, `kuhglocke`, `ratsche`), kommt von den beiden Tribünen (Richtung und Lautstärke je nach Standort) und folgt der Tonregelung; gesteuert wird er in `schanzenweg.js`.
- Rund um die Arena (30 bis 52 m) weicht der Nebel zurück, damit man den Tisch sieht, während des Sprungs ebenso; sonst bleibt er unverändert.

## Sprungbetrieb (`springer.js`)
- Fünf Springer (Sven, Jörgen, Eetu, Karli, Noriko) in einem festen Kreislauf: Starthaus, Balken, Anlauf, Flug, Auslauf, Abschnallen, durch die Lücke in der Bande zum Schrägaufzug, oben zu Fuß zum Turm und mit dem Glasaufzug zurück ins Starthaus. Sie benutzen dieselben Kabinen wie der Spieler (`anlage.inclineStart/Step`, `anlage.tower`) und rechnen mit derselben Sprungphysik.
- Es ist immer höchstens einer auf der Bahn. Der Spieler hat Vorrang: Fährt er im Turm hinauf oder springt er, startet niemand, und wer am Balken sitzt, tritt zurück. Auch wer zu Fuß auf Hang oder Auslauf steht, hält den Betrieb an. Vor den Aufzügen lassen sie dem Spieler eine Weile den Vortritt. Springer sind kein Hindernis.
- Das Publikum geht auch bei ihnen mit, aber leiser und nicht bei jedem Sprung; Weite und Name stehen auf der Anzeigetafel, solange dort nicht gerade der Spieler dran ist.
- Weit weg ruht alles (`wach`).

## Ansicht von hinten (`thirdperson.js`, Haltung `skijump`)
- Der Wichtel hat eigene Sprungski mit Bindung (`mkJumpSki`, ohne Stöcke). Sie liegen immer in der Ebene von Hang bzw. Flugbahn, der Fußballen steht in der Bindung, die Ferse darf sich heben; `jumpSki()` richtet den Fuß danach aus. Nur im Sturz folgen die Ski den Füßen.
- Die Ski der Ich-Ansicht (`tp.mesh`) sind von hinten ausgeblendet und nach `V` wieder da, auch mitten im Flug.
- Haltungen je Phase: tiefe Hocke mit flachem Rücken (Tiefe folgt der gesteuerten Hocke), im Flug gestreckt über die Ski gelegt mit V-Stellung, Telemark mit einem Ski vorn, danach aufrecht; Jubel oder Enttäuschung. Alle Werte laufen weich ineinander.
- Spur im Anlauf: `SPUR` in `skisprung.js` (Abstand, Breite, Tiefe der Rillen) gilt für alle: Rillen in Bahn, Startplattform und Kante, Beinstellung der Figur, Ski der Ich-Ansicht und Dorfspringer. Führend ist die Figur; wer die Spur ändert, ändert nur `SPUR`. Im Anlauf sinken alle um `spurTief()` in die Rillen und heben nach der Kante weich heraus.
- Test: `node tests/hinten.mjs` (Abschnitt Skispringen).

## Technik
- Schanze, Turm und Aufsprungmarken hängen direkt an der Szene und werden nach ihrem eigenen Abstand gezeichnet. In der Gruppe des Skihangs verschwanden sie bei Schneesturm, weil deren Sichtkasten 71 m weiter westlich endet.
- Ein Höhenprofil `JP.yAt(s)` (aus `makeJumpProfile`) für Gelände, Schanze und Spiel (deterministisch, nicht `heightAt`).
- Der Sprung ist ein eigener Zustand (`R.state = 'jump'`) mit skripteter Bewegung, nicht die freie Fahrphysik.
- Eingabe über das vorhandene `input()` (`f`, `s`) und `hop()` (Leertaste).

## Wettkampf
Zwei Durchgänge gegen Moni, Korbi und Monis Opa, die Weiten zählen zusammen; ein Sturz zählt 0 m. 1,2 s nach dem Ausgleiten wechselt die Anzeigetafel von der eigenen Weite zum Stand (`showCup`, `anlage.table`). Stufen 1–5 wie im Rennen ([wettkampf.md](wettkampf.md)): je Stufe springen die drei 5,5 m weiter. Verlassen bricht den Wettkampf ab.

## Eckwerte (Einstellwerte in `TUNE`, `skisprung.js`)
- Bahn: Tisch bei s 128, Turm oben s 164, Bahnmitte w +175, Aufsprunghang ca. 90 m lang, K-Punkt rot bei 70 m.
- Gemessen im Test mit einem Bot: perfekt ca. 88 m, ohne Balance ca. 60–69 m (je nach Böen), schlechte Hocke ca. 75 m, Absprung 6 m zu früh ca. 82 m, 0,9 s zu früh Landen ca. 80 m (`tests/skisprung.mjs`).
- Böen: `neueBoen` würfelt sie für jeden Sprung neu, Stärke `TUNE.boenKraft`.
- Sprung-Protokoll (Browser-Konsole, F12): Nach jedem Sprung steht dort unter `[Skisprung]`, wie viele Meter Hocke, Absprung, Balance und Landung gekostet haben, mit Einzelheiten. `sprungBilanz` rechnet den Sprung dafür nach, erst fehlerfrei (möglich: gut 90 m), dann Phase für Phase mit dem, was wirklich war; die vier Verluste ergeben genau die Lücke. „Möglich“ gilt für die Böen dieses Sprungs.
- Testhaken (Konsole): `__advent.world.skiJump()` (info, setAuto, hold), `skiJumpStart()` (gleich am Start, ohne Aufzug), `skiSim(sek)`.
