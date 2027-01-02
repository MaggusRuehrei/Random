#!/usr/bin/env bash
# Prüft die Ordner-Freigabe des Starters mit einem nachgebauten proot-distro. Läuft auf jedem Linux.
set -euo pipefail
hier=$(cd "$(dirname "$0")" && pwd)
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir -p "$t"/{bin,home/.claude-handy,home/projekte,sd/Download/sub,sd/Downloads2,sd/Geheim,"sd/Mein Ordner"}
printf '#!/usr/bin/env bash\nprintf "%%s\\n" "$@"\n' > "$t/bin/proot-distro"; chmod +x "$t/bin/proot-distro"
sed 's/^main "\$@"$/starter/' "$hier/setup.sh" | bash | sed "s#^speicher=.*#speicher=$t/sd#" > "$t/claude"
start() { (cd "$1" && HOME="$t/home" PREFIX="$t" PATH="$t/bin:$PATH" bash "$t/claude" 2>/dev/null); }
fehler() { echo "FEHLER: $1" >&2; exit 1; }

printf 'Download\nMein Ordner\n../Geheim\n/etc\nGeheim/..\n' > "$t/home/.claude-handy/ordner"
aus=$(start "$t/home")
grep -qxF "$t/sd/Download:/sdcard/Download" <<<"$aus" || fehler "Download fehlt"
grep -qxF "$t/sd/Mein Ordner:/sdcard/Mein Ordner" <<<"$aus" || fehler "Leerzeichen im Namen"
! grep -qE "Geheim|^/etc|^$t/sd(:|\$)" <<<"$aus" || fehler "nicht freigegebener Ordner sichtbar"
grep -qxF "$t/home/projekte" <<<"$aus" || fehler "Projektordner"
start "$t/sd/Download/sub" >/dev/null || fehler "Unterordner gesperrt"
! start "$t/sd/Geheim" >/dev/null || fehler "Geheim startet"
! start "$t/sd/Downloads2" >/dev/null || fehler "Namensanfang reicht aus"
echo . > "$t/home/.claude-handy/ordner"
start "$t/sd/Geheim" | grep -qxF "$t/sd:/sdcard" || fehler "'.' gibt nicht alles frei"
echo "ok"
