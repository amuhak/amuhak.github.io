#!/bin/bash
# still.sh VIEW WxH SPP SEEDS BLEND OUT : render seeds, clean, keep OUT.npz
set -e; cd "$(dirname "$0")/.."; mkdir -p .work/out; F=()
pwsh -NoProfile scene/run.ps1 scene/shot.py --blend $5 --cam $1 --res $2 --data 1 --out $6_data.exr | grep -E "rror|shot"
for i in $(seq 1 $4); do pwsh -NoProfile scene/run.ps1 scene/shot.py --blend $5 --cam $1 --res $2 --spp $3 --thr .01 --min 64 --raw 1 --seed $i --out $6_s$i.exr | grep -E "rror|shot"; F+=($6_s$i.exr); done
.work/blender/5.3/python/bin/python.exe scene/clean.py $6.npz "${F[@]}"; rm -f $6_s*.exr
