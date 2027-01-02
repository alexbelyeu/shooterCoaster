# run.sh cfg "flags"x4
S=$(dirname $0); c=$1; shift; a=(); for f in "$@"; do a+=("--every 60 --tag -$c --inj $S/$c.json $f"); done
bash scripts/quiet.sh timeout 268 $S/lib.sh "${a[@]}" | grep exit | cut -c1-6
i=0; for f in "$@"; do i=$((i+1)); echo "$f: $(grep -hoE "0.4 s or more:.*|before the boss: [0-9]+%|combo lost: .*|score [0-9]+:|, beaten.*|got away.*|boss down in [0-9.]+|p90 [0-9]|[0-9] Long Shot|Blind! [0-9]+|worst [0-9]+ /|ride longest.*|same picture longest: [0-9.]+ s" $S/lib$i.txt | tr '\n' ';')"; done
