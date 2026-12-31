#!/bin/bash
# Renders every layer of every eye, then packs them for the site. About an hour on four cores.
#   pip install bpy OpenEXR pillow scipy        (bpy is Blender as a Python module)
#   scripts/eyes/render.sh [name ...]
set -e; cd "$(dirname "$0")"; mkdir -p exr; P=${PYTHON:-python3}; S=${S:-1600}
animal() { # name script options warm-lights
  $P $2 -- $3 out=exr/$1.exr size=$S spp=24 curves=exr/$1.json
  $P $2 -- $3 out=exr/$1_b.exr size=$((S / 2)) spp=16 mode=b "only=$4"
  $P $2 -- $3 out=exr/$1_shade.exr size=$((S * 5 / 8)) spp=16 mode=shade crop=.3
}
thing() { $P objects.py -- kind=$1 out=exr/$1.exr size=$S spp=32; $P objects.py -- kind=$1 out=exr/$1_b.exr size=$((S / 2)) spp=24 mode=b "only=$2"; }
for n in ${@:-falcon cat horse camel dog lens headlight siren button}; do
  case $n in
    falcon) animal falcon falcon.py "" "[1]"; $P falcon.py -- out=exr/falcon_shut.exr size=$S spp=20 open=0 crop=.3 ;; # the others shut by moving their own skin
    cat | camel | dog) animal $n eye3d.py "kind=$n" "[1]" ;;
    horse) animal horse eye3d.py "kind=horse" "[0,2]" ;;
    lens) $P lens.py -- out=exr/lens.exr size=$S spp=48; $P lens.py -- out=exr/lens_b.exr size=$((S / 2)) spp=24 mode=b "only=[2]"; $P lens.py -- out=exr/lens_shut.exr size=$S spp=32 ri=.02 crop=.3 ;;
    button) thing button "[1]" ;;
    *) thing $n "[9]" ;;
  esac
  $P pack.py ../../public/eyes $n '' '[[900,72],[1500,74],[2400,70]]'
done
mv ../../public/eyes/curves.json ../../src/data/lids.json
