# Sicherheit

Der Adventskalender ist für den privaten Gebrauch im Heimnetz gedacht (ein Docker-Container, kleine Zielgruppe).

- Setze in `.env` ein langes, zufälliges `ADMIN_TOKEN`; der Beispielwert ist nur ein Platzhalter.
- Stelle den Dienst nicht ungeschützt ins Internet (Fotos und Antworten sind privat). Von unterwegs: VPN oder Reverse Proxy mit HTTPS.
- Die Datumssperre wird serverseitig durchgesetzt; Medien eines Türchens werden vorher nicht ausgeliefert.

Sicherheitslücken bitte nicht als öffentliches Issue melden, sondern über *Security → Report a vulnerability* im GitHub-Repository.
