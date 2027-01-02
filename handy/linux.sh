#!/data/data/com.termux/files/usr/bin/bash
# Linux-Desktop auf dem Android-Handy. In Termux ausführen; mehrfaches Ausführen ist ok.
# `linux`         = Debian mit Mint-Oberfläche, läuft nativ auf dem Handy-Prozessor (schnell)
# `linux cachyos` = echtes CachyOS für PCs (x86_64), PC-Prozessor wird per QEMU nachgebildet (langsam)
set -euo pipefail

main() {
  [ "${PREFIX:-}" = /data/data/com.termux/files/usr ] || { echo "Bitte in der Termux-App ausführen." >&2; exit 1; }
  case "$(uname -m)" in aarch64|x86_64) ;; *) echo "Braucht ein 64-Bit-Gerät." >&2; exit 1 ;; esac

  echo "==> 1/3 Termux-Pakete"
  export DEBIAN_FRONTEND=noninteractive
  # Ohne Auswahl nimmt pkg einen zufälligen Server weltweit, auch halb synchronisierte.
  [ -e "$PREFIX/etc/termux/chosen_mirrors" ] || ln -sfn "$PREFIX/etc/termux/mirrors/europe" "$PREFIX/etc/termux/chosen_mirrors"
  pkg update -y
  pkg upgrade -y -o Dpkg::Options::=--force-confold
  pkg install -y x11-repo
  pkg update -y
  pkg install -y proot-distro termux-x11-nightly pulseaudio qemu-user-x86-64

  echo "==> 2/3 Mint-Desktop (etwa 10 Minuten)"
  proot-distro login mint -- true 2>/dev/null || proot-distro install --name mint debian:13
  mint | proot-distro login mint -- bash -c 'cat > /root/einrichten.sh && bash /root/einrichten.sh </dev/null'

  echo "==> 3/3 Befehl"
  { starter; echo 'exit'; echo '#CACHYOS'; cachyos; } > "$PREFIX/bin/linux"
  chmod +x "$PREFIX/bin/linux"

  echo
  echo "Fertig. Desktop starten:        linux"
  echo "Echtes PC-Linux (langsam):      linux cachyos"
  echo "Beenden:                        linux stop"
}

mint() { cat <<'EOF'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update
# libglib2.0-bin: mint-artwork braucht es beim Installieren, nennt es aber nicht als Abhängigkeit.
apt-get install -y --no-install-recommends ca-certificates curl libglib2.0-bin
# Themes und Hintergründe aus dem Mint-Repo (LMDE 7 = Mint auf Debian 13). Es gibt sie nur über HTTP,
# deshalb ist der Schlüssel per Prüfsumme festgelegt; apt prüft damit alle Pakete.
if [ ! -s /usr/share/keyrings/linuxmint-keyring.gpg ]; then
  t=$(mktemp -d)
  curl -fsSL http://packages.linuxmint.com/pool/main/l/linuxmint-keyring/linuxmint-keyring_2022.06.21_all.deb -o "$t/k.deb"
  echo "b71be690c543112ea7b65f43e9bbce9a3f17dd5cc784074858f0824154942a99  $t/k.deb" | sha256sum -c
  dpkg-deb -x "$t/k.deb" "$t/k"
  install -m 644 "$(find "$t/k" -name linuxmint-keyring.gpg | head -1)" /usr/share/keyrings/linuxmint-keyring.gpg
fi
# Mint baut nur für PCs. Die Themes sind aber prozessorunabhängig, darum reicht der amd64-Index.
echo 'deb [arch=amd64 signed-by=/usr/share/keyrings/linuxmint-keyring.gpg] http://packages.linuxmint.com gigi main' > /etc/apt/sources.list.d/mint.list
printf 'Package: *\nPin: release o=linuxmint\nPin-Priority: 100\n' > /etc/apt/preferences.d/mint
apt-get update
pakete=(xfce4 xfce4-terminal xfce4-whiskermenu-plugin xfce4-notifyd xfce4-pulseaudio-plugin pavucontrol
  dbus-x11 at-spi2-core libgl1-mesa-dri librsvg2-common x11-xserver-utils firefox-esr firefox-esr-l10n-de mousepad ristretto engrampa synaptic
  mint-themes mint-y-icons mint-artwork fonts-dejavu fonts-noto-color-emoji fastfetch sudo locales)
# box64 führt PC-Programme viel schneller aus als QEMU; gibt es nur für ARM.
if [ "$(dpkg --print-architecture)" = arm64 ]; then pakete+=(box64); fi
apt-get install -y --no-install-recommends "${pakete[@]}"
sed -i 's/^# *\(de_CH.UTF-8\)/\1/' /etc/locale.gen && locale-gen
id linux >/dev/null 2>&1 || useradd -m -s /bin/bash linux
echo 'linux ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/linux

# Mint-Aussehen vorgeben; was schon eingestellt wurde, bleibt.
k=/home/linux/.config/xfce4/xfconf/xfce-perchannel-xml
mkdir -p "$k"
[ -e "$k/xsettings.xml" ] || cat > "$k/xsettings.xml" <<'X'
<?xml version="1.0" encoding="UTF-8"?>
<channel name="xsettings" version="1.0">
  <property name="Net" type="empty">
    <property name="ThemeName" type="string" value="Mint-Y-Dark"/>
    <property name="IconThemeName" type="string" value="Mint-Y"/>
  </property>
</channel>
X
[ -e "$k/xfwm4.xml" ] || cat > "$k/xfwm4.xml" <<'X'
<?xml version="1.0" encoding="UTF-8"?>
<channel name="xfwm4" version="1.0">
  <property name="general" type="empty">
    <property name="theme" type="string" value="Mint-Y-Dark"/>
    <property name="use_compositing" type="bool" value="false"/>
  </property>
</channel>
X
[ -e "$k/xfce4-panel.xml" ] || cat > "$k/xfce4-panel.xml" <<'X'
<?xml version="1.0" encoding="UTF-8"?>
<channel name="xfce4-panel" version="1.0">
  <property name="configver" type="int" value="2"/>
  <property name="panels" type="array">
    <value type="int" value="1"/>
    <property name="panel-1" type="empty">
      <property name="position" type="string" value="p=8;x=0;y=0"/>
      <property name="length" type="uint" value="100"/>
      <property name="position-locked" type="bool" value="true"/>
      <property name="size" type="uint" value="40"/>
      <property name="plugin-ids" type="array">
        <value type="int" value="1"/><value type="int" value="2"/><value type="int" value="3"/>
        <value type="int" value="4"/><value type="int" value="5"/><value type="int" value="6"/>
        <value type="int" value="7"/><value type="int" value="8"/>
      </property>
    </property>
  </property>
  <property name="plugins" type="empty">
    <property name="plugin-1" type="string" value="whiskermenu">
      <property name="button-icon" type="string" value="linuxmint-logo-badge"/>
    </property>
    <property name="plugin-2" type="string" value="launcher">
      <property name="items" type="array"><value type="string" value="thunar.desktop"/></property>
    </property>
    <property name="plugin-3" type="string" value="launcher">
      <property name="items" type="array"><value type="string" value="firefox-esr.desktop"/></property>
    </property>
    <property name="plugin-4" type="string" value="launcher">
      <property name="items" type="array"><value type="string" value="xfce4-terminal.desktop"/></property>
    </property>
    <property name="plugin-5" type="string" value="tasklist"/>
    <property name="plugin-6" type="string" value="separator">
      <property name="expand" type="bool" value="true"/>
      <property name="style" type="uint" value="0"/>
    </property>
    <property name="plugin-7" type="string" value="pulseaudio"/>
    <property name="plugin-8" type="string" value="clock"/>
  </property>
</channel>
X
# Xfce speichert das Hintergrundbild pro Bildschirmname, und der steht erst beim Start fest.
cat > /usr/local/bin/mint-hintergrund <<'X'
#!/bin/sh
n=$(xrandr | awk '/ connected/{print $1; exit}')
for w in 0 1 2 3; do
  p="/backdrop/screen0/monitor$n/workspace$w/last-image"
  xfconf-query -c xfce4-desktop -p "$p" >/dev/null 2>&1 \
    || xfconf-query -c xfce4-desktop -p "$p" -n -t string -s /usr/share/backgrounds/linuxmint/default_background.jpg
done
X
chmod +x /usr/local/bin/mint-hintergrund
printf '[Desktop Entry]\nType=Application\nName=Mint-Hintergrund\nExec=mint-hintergrund\n' > /etc/xdg/autostart/mint-hintergrund.desktop
chown -R linux:linux /home/linux/.config
EOF
}

starter() { cat <<'EOF'
#!/data/data/com.termux/files/usr/bin/bash
# Startet den Linux-Desktop in der App Termux:X11. Aufruf: linux [mint|cachyos|stop]
set -euo pipefail
system=${1:-mint}
beenden() {
  pkill -f termux-x11 2>/dev/null || true
  rm -f "$PREFIX/tmp/.X11-unix/X0" "$PREFIX/tmp/.X0-lock"
  pulseaudio --kill 2>/dev/null || true
  termux-wake-unlock 2>/dev/null || true
}
case "$system" in
  mint) ;;
  cachyos)
    if ! proot-distro login cachyos -- test -e /root/fertig 2>/dev/null; then
      echo "CachyOS wird eingerichtet. Mit nachgebildetem PC-Prozessor dauert das lange."
      proot-distro login cachyos -- true 2>/dev/null || proot-distro install --name cachyos -a x86_64 cachyos/cachyos:latest
      sed '1,/^#CACHYOS$/d' "$0" | proot-distro login cachyos -- bash -c 'cat > /root/einrichten.sh && bash /root/einrichten.sh </dev/null'
    fi ;;
  stop) beenden; exit ;;
  *) echo "Aufruf: linux [mint|cachyos|stop]" >&2; exit 1 ;;
esac

beenden
trap beenden EXIT
termux-wake-lock 2>/dev/null || true
termux-x11 :0 >/dev/null 2>&1 &
for _ in {1..40}; do [ -S "$PREFIX/tmp/.X11-unix/X0" ] && break; sleep 0.25; done
[ -S "$PREFIX/tmp/.X11-unix/X0" ] || { echo "Termux:X11 startet nicht. Ist die App installiert?" >&2; exit 1; }
# Ton nur für Programme auf dem Handy selbst.
pulseaudio --start --exit-idle-time=-1 --load="module-native-protocol-tcp auth-ip-acl=127.0.0.1 auth-anonymous=1" 2>/dev/null || true
am start --user 0 -n com.termux.x11/com.termux.x11.MainActivity >/dev/null 2>&1 || echo "Bitte die App Termux:X11 öffnen."
# Beim ersten Start alles doppelt so gross, sonst ist es auf dem Handy-Display unlesbar klein.
if [ ! -e "$HOME/.linux-skaliert" ]; then
  sleep 2
  termux-x11-preference "displayResolutionMode:scaled" "displayScale:200" "fullscreen:true" >/dev/null 2>&1 && touch "$HOME/.linux-skaliert" || true
fi

args=(--isolated --shared-x11 --user linux)
# Der Download-Ordner des Handys erscheint als ~/Downloads, sonst sieht der Desktop keine Handy-Dateien.
if [ -r /storage/emulated/0/Download ]; then args+=(-b /storage/emulated/0/Download:/home/linux/Downloads); fi
echo "Desktop läuft. Beenden: im Desktop abmelden oder hier Strg+C."
proot-distro login "$system" "${args[@]}" -e DISPLAY=:0 -e LANG=de_CH.UTF-8 -w /home/linux \
  -- dbus-run-session -- startxfce4 >"$HOME/.linux-$system.log" 2>&1 \
  || echo "Desktop beendet. Protokoll: ~/.linux-$system.log"
EOF
}

cachyos() { cat <<'EOF'
set -euo pipefail
# Die Sandbox von pacman braucht Kernel-Funktionen, die es in proot nicht gibt.
grep -q '^DisableSandbox' /etc/pacman.conf || sed -i 's/^\[options\]/&\nDisableSandbox/' /etc/pacman.conf
pacman -Syu --noconfirm --needed xfce4-session xfce4-panel xfce4-settings xfdesktop xfwm4 thunar xfce4-terminal \
  xfce4-whiskermenu-plugin xorg-xrandr librsvg ttf-dejavu fastfetch sudo
# Ohne Rechner-ID startet D-Bus nicht; sonst legt systemd sie an.
dbus-uuidgen --ensure=/etc/machine-id
# Im Container-Image fehlen die Sprachdateien von glibc.
pacman -S --noconfirm glibc
sed -i 's/^# *\(de_CH.UTF-8\)/\1/; s/^#\(de_CH.UTF-8\)/\1/' /etc/locale.gen && locale-gen
id linux >/dev/null 2>&1 || useradd -m -s /bin/bash linux
echo 'linux ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/linux
touch /root/fertig
EOF
}

main "$@"
