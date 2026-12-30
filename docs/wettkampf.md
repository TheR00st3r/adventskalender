# Wettkampf: was die Spiele spannend hält

Stand: umgesetzt. Code: `public/js/wettkampf.js` (Gegnerstufen, Schattenfahrt), `public/js/rekorde.js` (Dorfmeisterschaft). Tests: `node tests/wettkampf.mjs`, `node tests/rekorde.mjs`.

## Ausgangslage
- Gegner blieben immer gleich stark; einmal geschlagen, war der Reiz weg (Schneemobil-Rennen, Wettrutschen).
- Viele Spiele hatten gar keinen Gegner, nur den eigenen Rekord (Torlauf, Routen, Huskys, Rutsche, Schanze, Packen).
- Während der Fahrt war nicht zu sehen, ob es gerade gut läuft.
- Noch ein Versuch dauerte (über 30 s Sessellift bis zum nächsten Torlauf).
- Können zahlte sich kaum aus (Huskys: Taste halten; Rutsche: Sterne ohne Wirkung; Packen: Fehler ohne Folgen).

## Sechs Bausteine
1. **Dorfmeisterschaft.** Je Wettkampf haben drei aus dem Dorf eine Marke gesetzt: 🥉 🥈 🥇 (1, 2, 3 Punkte). Die Punkte ergeben einen Platz in der Dorftabelle, oben im Sammelheft. Vor und nach jedem Lauf steht das nächste Ziel da („Ziel: 🥈 Korbi, 158,0 m“), eine neue Medaille bekommt ein Banner (beim Skispringen steht sie mit in der Meldung zum Dorfrekord). Medaillen für ältere Rekorde werden still nachgetragen.
2. **Gegner, die mitwachsen.** Rennen, Wettrutschen und Schanze haben fünf Stufen: Ein Sieg hebt, zwei Niederlagen in Folge senken (`rate`). Stufe 1 entspricht der bisherigen Stärke. Im Rennen bleibt das Feld zusammen (±4 % Tempo ab 25 m Abstand).
3. **Schattenfahrt.** Der eigene schnellste Lauf fährt durchscheinend mit; an den Toren steht der Abstand („🟢 −0,4 s“). Mit Schatten: Torlauf (Ski und Brett getrennt), beide Routen, Rennen, Huskys, Rutsche. Mit Zwischenzeiten: Torlauf, Rennen, Huskys.
4. **Skispringen als Wettbewerb.** Zwei Durchgänge gegen Moni, Korbi und Monis Opa; Zwischen- und Endstand auf der Anzeigetafel, nach dem Endstand im Wechsel mit den Dorfrekorden (Summe beider Sprünge, [skisprung.md](skisprung.md)).
5. **Können zählt.** Schneeballschlacht: Treffer in Folge zählen doppelt (ab 3) und dreifach (ab 6). Dosenwerfen: alle Dosen mit einem Wurf verdoppeln den Bonus. Huskys: mitten durchs Tor gibt 1,6 s Schwung. Rutsche: Sterne geben Tempo. Packen: jeder Fehlgriff kostet 3 s.
6. **Sofort nochmal.** Torlauf und Routen: 12 s lang Knopf zurück an den Start. Huskys und Wettrutschen: „Nochmal“ im Ziel (X bzw. zweiter Knopf beendet).

Eisstock hatte schon drei Gegner (jetzt die drei Medaillen), das Glockenspiel wird von selbst schwerer; beide haben nur Marken bekommen.

## Marken
Zahlen in `MARKS` (`rekorde.js`). Grundlage sind Bots, die fast fehlerfrei fahren; Gold liegt meist knapp darunter und ist mit Übung erreichbar.

| Wettkampf | 🥉 | 🥈 | 🥇 | Bot |
|---|---|---|---|---|
| Skisprung (beide Sprünge zusammen) | 148 m | 158 m | 165 m | 177 m |
| Torlauf Ski | 26 s | 20,5 s | 17 s | 16,5 s in der Hocke, mit 💨 schneller |
| Torlauf Brett | 27 s | 21 s | 17,5 s | 16,8 s in der Hocke |
| Um den Berg / Über den Kamm | 34 s | 26 s | 19 s | 23–24 s in der Hocke, 14 s mit 💨 |
| Schneemobil-Rennen | 72 s | 57 s | 51,5 s | 49 s |
| Eisstock | Lehrling | Herr | Meister Eisbein | – |
| Schneeballschlacht | 10 | 25 | 45 Punkte | geschätzt |
| Dosenwerfen | 200 | 500 | 1000 Punkte | geschätzt |
| Glockenspiel | 5 | 8 | 11 Töne | geschätzt |
| Huskyrennen | 45 s | 35 s | 29 s | 27 s |
| Wettrutschen | 22 s | 19,5 s | 18 s | 17,2 s |
| Geschenke packen | 75 s | 52 s | 38 s | geschätzt |
| Rutsche | 11,5 s | 8,8 s | 7,8 s | 7,4 s mit 17 Sternen |

## Regeln für neue Spiele
- Bestwert selbst speichern, Eintrag in `LIST` und (mit drei Marken) in `MARKS`; `goal('schlüssel')` in Start- und Endmeldung.
- Fahrt auf Zeit: `createGhost(scene, camera)`, dann `begin(schlüssel)`, je Bild `step(t, x, y, z)`, an Toren `split(t)`, im Ziel `end(t)`, bei Abbruch `drop()`. Alles liegt in localStorage `geister`.

## Bewusst noch nicht gebaut
- **Duell zu zweit** (Rekorde von Schenkendem und Beschenktem nebeneinander): Dafür müssten Bestwerte auf den Server; Besuche mit Admin-Link hinterlassen dort bisher absichtlich keine Spuren.
- **Tagesaufgabe** („Heute: Torlauf ohne Fehler“) mit Serie über mehrere Tage.
