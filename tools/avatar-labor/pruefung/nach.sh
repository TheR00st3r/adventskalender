cd "${AVATAR_DATEN:?Ordner mit video/ setzen}"
bash render2.sh; cd "${AVATAR_DATEN:?Ordner mit video/ setzen}"
./venv/Scripts/python nasenprofil.py video/stil_B_ICH_seite.png; ./venv/Scripts/python drei.py; ./venv/Scripts/python zoom.py; node delle.mjs B_ | sed 's/.*|/|/'
./venv/Scripts/python -c "
import json;E=json.load(open('video/ich_reglerB_.json'));V=json.load(open('video/regler_v13.json'))
print('Brille gleich',E['brille']==V['brille'],E['kopf'],E['haarH'],E['nase'],E['chin'])"
