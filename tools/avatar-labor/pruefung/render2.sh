cd "${AVATAR_DATEN:?Ordner mit video/ setzen}"
for i in $(seq 1 100); do [ -f video/stil_A_fertig.json ] && [ -f video/stil_B_fertig.json ] && break; sleep 1; done
for t in A_ B_; do [ -f video/stil_${t}fertig.json ] && ./venv/Scripts/python ichblatt.py $t && echo $t fertig nach $i s || echo $t NOCH NICHT; done
