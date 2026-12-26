# Skisprung (Skihang, östlich außerhalb von Ostkamm und Umfahrung)

Stand: umgesetzt (Gelände, Schanze, Spiel). Abgesprochen mit Michael. Code: `public/js/skisprung.js` (Gelände, Schanze, Spiel), Einhängen in `skihang.js`.

## Lage
Parallel zur Piste, östlich hinter Ostkamm und Umfahrung (Mitte w = +175, x ≈ 203, als Rinne in einem eigenen Berg, siehe `jumpShape`; der Westen gehört dem Gletscherpfad, lokale Koordinaten des Skihangs: s = Meter hangaufwärts, w = quer).
Zwei Zugänge, beide immer offen (Gebiete in `WELT`, Maße in `PLAETZE`, `plaetze.js`):
- **Oben zum Turmfuß:** Schanzenbahn vom Gipfel (`gondel.js`, 129 m, zwei Pendelkabinen). Vom Deck der Talstation sind es ein paar Schritte zum Startknopf.
- **Vom Auslauf zum Turmfuß:** Springerlift (`springerlift.js`, Einsitzer, 145 m, östlich neben dem Sprunghang), Einstieg am Osttor des Auslaufs, Ausstieg auf einem Deck mit Rampe am Geländer des Turmfußes. Mit `E` auch für Spieler, unterwegs frei umsehen; ab der zweiten Fahrt überspringt `X` den Rest.
- **Vom Turmfuß zum Auslauf, ohne zu springen:** derselbe Lift talwärts. Einstieg mit `E` am hinteren Ende des Decks, 1,5 m hinter der Ausstiegslinie der Springer; der Sessel fährt um das Bergrad herum auf den Talstrang, der Blick dreht mit. Ausstieg östlich neben der Talstation, außerhalb der Bande. Schilder am Gondelausstieg, am Durchgang im Geländer und auf dem Deck.
- **Unten zum Auslauf:** Laternenweg vom Dorf (`schanzenweg.js`, 195 m ab dem Ringweg, höchstens 27 % steil, quer eben), auch für das Schneemobil, mit Abstellplatz und Tribüne am westlichen Rand des Auslaufs.

Anlaufturm oben (s 164), Tisch bei s ≈ 128, Aufsprunghang
nach unten, Auslauf unten ins Flache.

## Ablauf (vier Phasen, je eine eigene Steuerung)
| Phase | Steuerung | Wertung |
|---|---|---|
| 1. Anlauf | Hoch/Runter (Handy: Stick) | Hocke im optimalen Bereich halten; Abweichung kostet Tempo. Tempo (km/h) wird angezeigt. |
| 2. Absprung | Leertaste / Knopf | Je näher an der Kante, desto besser. Zu früh: kurzer Sprung bis Fall. Zu spät: Sturz, 0 Punkte. |
| 3. Flug | Links/Rechts, Handy: Stick | Balance in der Mitte halten; die Ski wackeln seitlich, wenn sie nicht stimmt. Jede Abweichung kostet fließend Weite. |
| 4. Landung | Leertaste / Knopf | In der letzten Sekunde vor dem Boden fällt die Balance weg, ein Kreis schrumpft und erreicht beim Bodenkontakt 0 („LANDEN“). Je später der Druck, desto weiter. Zu früh: kürzerer Flug. Zu spät (mehr als 0,12 s nach dem Kontakt): Sturz, 0 Punkte. |
| Auslauf | automatisch | Gleitet aus dem Hang bis vor die Zuschauer und hält immer an derselben Stelle (`STOPP`, s −12) auf der ebenen Fläche. |

Unten in der Anzeige steht in jeder Phase, was gerade zu drücken ist (`#sj-hint`: Tasten, auf dem Handy Stick und Knopf; die nötige Richtung leuchtet) und was als Nächstes kommt. Andere Meldungen warten so lange (`holdToasts` in `ui.js`) und erscheinen nach dem Verlassen.

Verlassen: `X` oder ✕ (`#sj-exit`), jederzeit. Ebenso in Schanzenbahn, Springerlift und Sessellift (Warten abbrechen, Fahrt überspringen). `Esc` beendet nichts davon, bewusst: Der Browser gibt damit die Maus frei, Sprung und Fahrt laufen weiter.

Punkte = Weite in Metern ab der Kante. Keine Haltungsnoten. Bestweite wird gespeichert (localStorage).

## Aufbau und Zuschauer
- Treppe hinter der Startstube (acht Läufe zwischen zwei Podesten, Einstieg im Osten am Turmfuß): begehbar bis in die Stube, dort gibt es denselben Startknopf wie unten. Mechanik: `treppe` in `skisprung.js`, eine Liste begehbarer Flächen mit Höhe; wer auf ihr steht, für den zählen nur diese Flächen (`collidePlayer`). Fahrzeuge und Skifahrer kommen nicht hinauf.
- Geländer um Turmfuß und Gondelstation (`JUMP.gelaender`, 0,45 m außerhalb der Weltgrenze in `PLAETZE.WELT`), zum Hang hin mit je einem Durchgang westlich und östlich des Turms (`JUMP.querzaun`).
- Holzturm mit Fachwerkjochen, verbrettertem Tisch und Laternen: nur Anblick, aus Grundkörpern in `skisprung.js`, weil die Beine dem Gelände folgen. Spur, Kante, Höhenprofil und Flug sind davon unabhängig. Beim Sprung ist der Lichtschein der Stube ausgeblendet, damit die Sicht im Anlauf frei bleibt.
- Zu Fuß sperren Kreise längs der Bahn (1,6 m, an den Jochen und am Tisch breiter) den Weg durch das Holz.
- 35 Leute stehen in acht Gruppen hinter der Bande rund um den Auslauf, auf einem flachen Schneewall (`zuschauer.js`, instanzierte Netze: acht Zeichenaufrufe). Glocken, Ratschen und Jubel kommen von diesen Gruppen und von der Tribüne: Richtung und Lautstärke je nach Standort (`fanAus` in `audio.js`).
- Fünf Dorfleute auf der Tribüne folgen dem Springer mit dem Blick. Sie lesen nur `jump.phase`: `outrun` = Jubel (ab 70 m länger), `crashed` = Mitgefühl. Während des Sprungs feuern sie mit Kuhglocken und Ratschen an (im Anlauf leise, im Flug am lautesten, danach ausklingend, beim Sturz still); der Ton entsteht in `audio.js` (`anfeuern`, `kuhglocke`, `ratsche`) und folgt der Tonregelung. Oben am Turm klingt es gedämpft.
- Rund um Auslauf und Tribüne (20 bis 44 m) weicht der Nebel zurück, damit man den Tisch sieht, während des Sprungs ebenso (Blick vom Tisch bis in den Auslauf); sonst bleibt er unverändert.

- Auslauf (`PLAETZE.schanzenweg.auslauf`): ebene, gewalzte Fläche hinter dem Hangfuß, am Ende rund (`kreis`: Mitte und Halbmesser), mit rot-weißen Banden, Lichterketten, Laternen, Zielbogen, einem Tor zur Tribüne und einem im Osten zum Springerlift (`torOst`). Oberhalb von s 40 ist das Profil der Schanze unverändert.

## Sprungbetrieb (`springer.js`)
- Fünf Springer (Sven, Jörgen, Eetu, Karli, Noriko) in einem festen Kreislauf: Startstube, Balken, Anlauf, Flug, Auslauf, Abschnallen, Springerlift, Turmtreppe, wieder in die Stube. Gut alle halbe Minute ein Sprung, Weiten etwa 58 bis 84 m, mit derselben Sprungphysik wie beim Spieler.
- Es ist immer höchstens einer auf der Bahn. Der Spieler hat Vorrang: Solange er springt oder oben in der Stube steht, startet niemand, und wer am Balken sitzt, tritt zurück. Auch wer zu Fuß in der Bahn steht, hält den Betrieb an. Springer sind kein Hindernis.
- Die Zuschauer schauen auch ihnen nach, jubeln aber verhaltener und lärmen nicht bei jedem Sprung.
- Weit weg ruht alles (`wach`).

## Technik
- Schanze, Turm und Aufsprungmarken hängen direkt an der Szene und werden nach ihrem eigenen Abstand gezeichnet. In der Gruppe des Skihangs verschwanden sie bei Schneesturm, weil deren Sichtkasten 71 m weiter westlich endet.
- Ein Höhenprofil `JP.yAt(s)` (aus `makeJumpProfile`) für Gelände, Schanze und Spiel (deterministisch, nicht `heightAt`).
- Der Sprung ist ein eigener Zustand (`R.state = 'jump'`) mit skripteter Bewegung, nicht die freie Fahrphysik.
- Eingabe über das vorhandene `input()` (`f`, `s`) und `hop()` (Leertaste).

## Eckwerte (Einstellwerte in `TUNE`, `skisprung.js`)
- Bahn: Tisch bei s 128, Turm oben s 164, Bahnmitte w +175, Aufsprunghang ca. 90 m lang, K-Punkt rot bei 70 m.
- Gemessen im Node-Test mit einem Bot: perfekt ca. 78–83 m, ohne Balance ca. 50 m, schlechte Hocke ca. 62 m, Absprung 6 m zu früh ca. 65 m, zu früh Landen ca. 43 m.
- Testhaken (Konsole): `__advent.world.skiJump()` (info, setAuto, hold), `skiJumpStart()`, `skiSim(sek)`.
