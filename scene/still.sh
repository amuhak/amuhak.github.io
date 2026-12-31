#!/bin/bash
# still.sh VIEW WxH SPP SEEDS BLEND OUT [OVER=1] : render seeds, clean, keep OUT.npz and OUT_data.exr. OVER: so many times larger while rendering and cleaning. KEEP=1: what is already there stays, so it can be stopped and started again
set -e; cd "$(dirname "$0")/.."; mkdir -p .work/out; F=(); W=${2%x*}; H=${2#*x}; O=${7:-1}; [ -n "$KEEP" ] || rm -f $6_data.exr $6_s*.exr
[ -f $6_data.exr ] || pwsh -NoProfile scene/run.ps1 scene/shot.py --blend $5 --cam $1 --res $2 --data 1 --out $6_data.exr | grep -E "rror|shot"
for i in $(seq 1 $4); do [ -f $6_s$i.exr ] || { pwsh -NoProfile scene/run.ps1 scene/shot.py --blend $5 --cam $1 --res $((W * O))x$((H * O)) --spp $3 --thr .01 --min 64 --raw 1 --seed $i --out $6_part.exr | grep -E "rror|shot"; mv $6_part.exr $6_s$i.exr; }; F+=($6_s$i.exr); done
.work/blender/5.3/python/bin/python.exe scene/clean.py $6.npz "${F[@]}" w=$W; rm -f $6_s*.exr
