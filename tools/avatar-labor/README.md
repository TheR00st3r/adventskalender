# Avatar-Labor

Versuch: aus einem Foto (optional mit kurzem Video) eine Trickfilm-Figur für das Dorf erzeugen.
Das ist ein Laborstand. Das Spiel benutzt nichts davon.

## Ablauf
1. `lab/kit2.html?mode=measure` misst das Gesicht (`k2_measure.js`, `k2_profil.js`) und schreibt `kit2_*_profil.json`.
2. `lab/st_person.js` rechnet das Profil in Regler um (`regler`) und baut den Kopf im Stil B.
3. `lab/ich.html?w=1000&comic=1&t=B_&treue=.90` zeichnet Kopf und Figur und speichert die Bilder.

Start: `node tools/avatar-labor/labserver.mjs`, dann `http://127.0.0.1:8766/lab/ich.html?...`

`AVATAR_DATEN` zeigt auf den privaten Datenordner (`video/`, `mp/` mit den MediaPipe-Dateien, `avatar/foto.jpg`).
Fotos, Messprofile und Ergebnisbilder gehören nicht ins Repo.
Die Skripte in `pruefung/` laufen aus diesem Datenordner und erwarten dort dieselben Dateinamen; sie sind nicht aufgeräumt.

## Dateien
- `st_kern.js` Formen (SDF, Netz), `st_figur.js` Körper und Kleidung, `st_stile.js` Stile, `st_person.js` persönlicher Kopf
- `st_person_frueher.js` älterer Stand vom 23.12.; nach den Dateizeiten vermutlich der, den die Gesichtserkennung als ähnlicher bewertet hat (0,41), nicht nachgeprüft
- `k2_*.js` Vermessung und ältere Variante 2
- `pruefung/erkennung.py` Ähnlichkeit zum Foto mit OpenCV (YuNet, SFace), lokal

## Stand
Die Ähnlichkeit reicht noch nicht. Feinschliff an Einzelmaßen hat den Messwert verschlechtert (0,41 → 0,35 → 0,32).
Nächste Idee: Regler automatisch nach der Gesichtserkennung einstellen und Merkmale wie bei einer Karikatur betonen.
