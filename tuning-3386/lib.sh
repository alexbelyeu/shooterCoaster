#!/bin/bash
# rides.sh "flags" "flags" ... : run in parallel
export SC_CHROME=/opt/pw-browsers/chromium
cd @REPO@
i=0
for f in "$@"; do i=$((i+1))
 ( node scripts/rideReviewLib.mjs --level level7 $f > $(dirname $0)/lib$i.txt 2>&1; echo "== $f"; grep -iE "nothing shootable|one target or none|share|chain|score|champion|beaten|same picture|held|error|Wrote|→" $(dirname $0)/lib$i.txt | cut -c1-330 ) &
done; wait
