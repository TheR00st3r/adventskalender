# SoundCraft-Quellen für die Aufnahmen in `public/sounds/`

Die Noten stehen in `public/js/songs.js`. Die Skripte machen daraus MIDI-Dateien (`midi/`), die in SoundCraft
(`file.import_midi`) geladen, mit den Instrumenten unten klanglich ausgearbeitet und als WAV ausgespielt (`bounce_mix`) werden.
Danach mit ffmpeg zu Mono-MP3 (32 kHz, 56 kbit/s) umgerechnet.

    node assets/soundcraft/midi-orchester.mjs <Zielordner>    # grammophon-1..4 als Orchester; Spuren: 1 Violinen, 3 Bratschen, 5 Flöte, 7 Celli, 9 Pauke, 11 Glocken (midi-grammophon.mjs = alte Synth-Fassung)
    # Fertige SoundCraft-Projekte (Instrumente, Effekte, Noten): projekte/grammophon-1..4.scraft – öffnen, bei Bedarf ändern, bis Liedende + 3 s ausspielen, dann ffmpeg unten
    node assets/soundcraft/midi-spieluhr.mjs <Zielordner>     # carol, spieluhr-1/2, spieluhr-laden (Melodie, Unterstimme)
    node assets/soundcraft/midi-hintergrund.mjs <Zielordner>  # hintergrund.mid → sounds/winter.mp3 (Stille Nacht als Spieluhr über Pad, Bass, Schellen)
    # (die Skripte schreiben song0..3.mid bzw. carol/cafe0/cafe1/laden.mid; die Dateien in midi/ sind schon umbenannt)

120 bpm, 1 s = 960 Ticks. Spuren nach dem Import: 1 Melodie, 3 Unterstimme, 5 Schlagzeug, 7 Glocken.

## Projekte

Jede Aufnahme hat ihr SoundCraft-Projekt in `projekte/` (`.scraft`: Noten, Instrumente, Effekte; mit `file.import_midi` aus `midi/` aufgebaut): `grammophon-1..4` (Orchester), `carol`, `spieluhr-1`, `spieluhr-2`, `spieluhr-laden`, `winter` (Hintergrund). Öffnen, ändern, ausspielen (Länge siehe unten), ffmpeg. Die Tabellen unten sind nur die Übersicht.

## Instrumente (`mix.instrument`, `subtractive_synth`; Werte in dB / ms / Halbtönen)

| Stück | Spur | Einstellungen |
|---|---|---|
| Grammophon (alte Synth-Fassung, ersetzt – Orchester siehe `projekte/`) | Melodie | osc1 Triangle, osc2 Sine +12 (detune 4, mix 35), cutoff 2600, res 18, amp A12 D700 S35 R450, level −8 |
| | Unterstimme | osc1 Sine, osc2 Triangle (detune 6, mix 40), cutoff 1400, A25 D800 S40 R500, level −13 |
| | Schlagzeug | `drum_synth`: level −3, kick_tune −3, kick_decay 260, snare_snappy 25, snare_decay 120, hat_decay 35. Noten 36 Kick, 38 Rimshot, 42 Hi-Hat |
| | Glocken | Sine + Sine +19 (detune 8, mix 30), cutoff 9000, A1 D1800 S0 R1500, level −10 |
| Carol | Melodie | Sine + Sine +12 (mix 28), cutoff 5200, A4 D2400 S0 R1800, level −7 |
| | Unterstimme | Sine + Triangle (mix 30), cutoff 1800, A60 D1800 S20 R1800, level −14 |
| Hintergrund (winter.mp3) | Pad (Spur 1) | Sine + Triangle (detune 8, mix 40), cutoff 1100, A2200 D1500 S85 R3500, level −15 |
| | Glocken (Spur 3, Melodie) | Sine + Sine +12 (detune 2, mix 22), cutoff 8000, A1 D1500 S0 R1200, level −9 |
| | Bass (Spur 5) | Sine + Triangle (mix 20), cutoff 380, A500 D1200 S70 R2000, level −20 |
| | Schellen (Spur 7) | Square + Square +7 (detune 60, mix 50), cutoff 14000, res 25, A.5 D110 S0 R160, level −19 |
| Spieluhren | Melodie | Sine + Sine +12 (mix 25), cutoff 9000, A1 D900 S0 R600, level −7 (Noten im Skript +12) |
| | Unterstimme | wie Melodie, cutoff 6000, mix 20, level −13 |

## Effekte (`mix.insert`)

- Grammophon Melodie: chorus (rate .6, depth 20, mix 25) → saturator (drive 9, tone 3500, mix 60) → mod_delay (190 ms, fb 28, mix 22, lpf 3000) → plate_reverb (mix 22, decay 1.6, damping 4500). Unterstimme: dasselbe ohne Delay.
- Grammophon Schlagzeug: eq_1band (Low Pass 3500 Hz) → plate_reverb (mix 18, decay 1). Glocken: plate_reverb (mix 35, decay 2.4, damping 7000) → mod_delay (380 ms, fb 30, mix 20, lpf 5000).
- Carol Melodie: chorus (rate .4, depth 18, mix 22) → mod_delay (420 ms, fb 30, mix 18) → plate_reverb (mix 38, decay 3.8, damping 6000). Unterstimme: plate_reverb (mix 38, decay 3.8, damping 5000).
- Spieluhren: plate_reverb (mix 20, decay 1.5, damping 8000) auf beiden Spuren.

- Hintergrund: Pad chorus (rate .25, depth 30, mix 40) → plate_reverb (mix 35, decay 4.5, damping 4500); Glocken mod_delay (640 ms, fb 30, mix 18, lpf 4500) → plate_reverb (mix 38, decay 3.5, damping 6000); Bass plate_reverb (mix 15, decay 2.5); Schellen plate_reverb (mix 28, decay 1.4, damping 9000).

Beim Ausspielen am Ende Platz für den Hall lassen (Carol 19 s, Spieluhr-1 34 s, Spieluhr-2 25 s, Laden 7 s, Hintergrund 66 s).

## ffmpeg

    # Grammophon (−24 LUFS)
    ffmpeg -i s.wav -af "highpass=f=110,lowpass=f=6500,loudnorm=I=-24:TP=-3,afade=t=out:st=<Länge−0,6>:d=0.6" -ac 1 -ar 32000 -c:a libmp3lame -b:a 64k grammophon-N.mp3
    # Carol (−28), Spieluhren (−26), Ausblendung der letzten 0,4 s
    ffmpeg -i s.wav -af "highpass=f=150,lowpass=f=8000,loudnorm=I=-28:TP=-3,afade=t=out:st=18.5:d=0.4" -ac 1 -ar 32000 -c:a libmp3lame -b:a 56k carol.mp3
    # Hintergrund (Stereo, −33 LUFS, 62,3 s: der Klang endet von selbst bei ca. 62 s, so schließt die Schleife ohne Knacken)
    ffmpeg -t 62.3 -i s.wav -af "highpass=f=60,lowpass=f=9500,loudnorm=I=-33:TP=-3,afade=t=in:st=0:d=1,afade=t=out:st=60.3:d=2" -ar 44100 -c:a libmp3lame -b:a 80k winter.mp3
    # Spieluhren: highpass 120, lowpass 9000, I=-26, st = Länge − 0,5

Zugeordnet im Spiel: `songs.js` (`GRAMMOPHON_SONGS[].file`), `cafe.js`, `weihnachtsladen.js`, `audio.js` (`recPlay`, `carol`), `ui.js` (`setupMusic`, `duckMusic`).

## Hintergrundmusik

`config.music`: leer/`null` = mitgelieferte `sounds/winter.mp3`, `'off'` = keine Musik, `shared/…` = eigene Datei. Läuft andere Musik (Grammophon, Spieluhr, Chor, Orgel, Glockenspiel …), meldet `audio.onForeground` das an `ui.duckMusic`; die Hintergrundmusik blendet in ca. 0,8 s aus und danach in ca. 2 s wieder ein.
