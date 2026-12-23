#!/bin/bash
# Every regression suite, four at a time. From the project root:
#   GODOT=/path/to/Godot_v4.8-stable tools/run_tests.sh [output folder]
# A fresh copy must be imported once first:
#   "$GODOT" --headless --editor --import --path . --quit
cd "$(dirname "$0")/.." || exit 1
export GODOT="${GODOT:-godot}" OUT="${1:-/tmp/ef_tests}"; mkdir -p "$OUT"
one(){ timeout 900 "$GODOT" --headless --path . --fixed-fps 60 --script "res://${2:-tests}/$1.gd" -- --fresh > "$OUT/$1.txt" 2>&1
	c=$?; e=$(grep -c "SCRIPT ERROR\|Parse Error" "$OUT/$1.txt"); [ $c -eq 0 ] && [ "$e" -eq 0 ] && r=ok || r=FAILED; echo "$r $1 (exit $c, script errors $e)"; }
part(){ # one part of the bending probe: mode, element
	EF_ONLY=$1 EF_EL=$2 EF_REPORT="$OUT/bending_$1_$2.json" timeout 400 "$GODOT" --headless --path . --fixed-fps 60 --script res://tests/bending_probe.gd > "$OUT/bending_$1_$2.txt" 2>&1
	c=$?; f=$(grep -c "^FAIL" "$OUT/bending_$1_$2.txt"); n=$(grep -c "BENDING" "$OUT/bending_$1_$2.txt"); [ $c -eq 0 ] && [ "$f" -eq 0 ] && [ "$n" -gt 0 ] && r=ok || r=FAILED; echo "$r bending $1 $2 $(grep BENDING "$OUT/bending_$1_$2.txt")"; }
export -f one part
{ printf 'one %s\n' physical_combat_probe route_combat_probe war_camp_probe creature_combat_probe mythic_combat_probe cable_spear_probe \
	exploration_gait_probe cast_gait_probe refuge_review_05_probe opening_probe refuge_probe orbit_probe shared_catalogue_probe \
	creature_signature_probe creature_player_attack_probe stage07_probe tether_probe menu_navigation_probe voice_probe pack_store_probe
  printf 'one %s qa\n' lookdev_probe director_probe map_asset_probe
  printf 'part tech %s\n' earth fire water air unbent
  printf 'part %s\n' "route route" "guard guard" "bout bout"
} | xargs -P 4 -I{} bash -c '{}' | tee "$OUT/summary.txt"
! grep -q FAILED "$OUT/summary.txt"
