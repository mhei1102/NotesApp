#!/bin/sh
# Renders tools/icon/icon.svg to the PNG icons in public/ with macOS built-ins (qlmanage + sips).
# Run from the project folder: sh tools/make-icons.sh
set -e
out="$(mktemp -d)"
qlmanage -t -s 1024 -o "$out" tools/icon/icon.svg >/dev/null
src="$out/icon.svg.png"
mkdir -p public
for spec in "icon-512.png 512" "icon-192.png 192" "icon-maskable-512.png 512" "apple-touch-icon.png 180" "favicon-32.png 32"; do
  set -- $spec
  sips -s format png -z "$2" "$2" "$src" --out "public/$1" >/dev/null
done
rm -rf "$out"
echo "icons written to public/"
