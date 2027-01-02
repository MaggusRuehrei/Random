# Claude Code direkt auf dem Android-Handy

Claude Code läuft auf dem Handy selbst, ohne PC und ohne Root. Es nutzt Prozessor und Speicher des Handys, sieht die Ordner, die du freigibst, und kann auf Wunsch Apps bedienen.

Nur das KI-Modell rechnet weiter bei Anthropic. Du brauchst also Internet und dein Claude-Abo.

## Installieren

1. **Termux** von [F-Droid](https://f-droid.org/packages/com.termux/) installieren, nicht aus dem Play Store.
2. **Termux:API** ebenfalls von [F-Droid](https://f-droid.org/packages/com.termux.api/) installieren. Beide müssen aus derselben Quelle kommen.
3. Android-Einstellungen → Apps → Termux → Akku: Hintergrundaktivität erlauben.
4. In Termux:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/MaggusRuehrei/Random/HEAD/handy/setup.sh -o setup.sh && bash setup.sh
   ```

   Dateizugriff erlauben und die Ordner nennen, die Claude sehen darf.
5. `claude` eingeben und mit deinem Claude-Account anmelden.

## Benutzen

| Befehl in Termux | Wirkung |
|---|---|
| `claude` | startet Claude im aktuellen Ordner (im Home-Verzeichnis: in `~/projekte`) |
| `claude --continue` | macht beim letzten Gespräch weiter |
| `nano ~/.claude-handy/ordner` | freigegebene Ordner ändern, einer pro Zeile, `.` = alles |
| `handy-adb` | App-Steuerung einschalten |
| `bash setup.sh` | reparieren oder aktualisieren, Anmeldung und Einstellungen bleiben |

Claude fragt standardmässig, bevor es Befehle ausführt oder Dateien ändert.

Handy-Funktionen wie Kamera, Standort, SMS oder Kontakte laufen über Termux:API. Android fragt bei jeder einzeln nach der Berechtigung.

## Apps bedienen (optional)

1. Einstellungen → Über das Telefon → mehrmals auf die Build- bzw. Softwareversion tippen, bis die Entwickleroptionen frei sind.
2. Im WLAN: Entwickleroptionen → **WLAN-Debugging** einschalten.
3. Einstellungen und Termux im geteilten Bildschirm öffnen und `handy-adb` starten.

Nach einem Neustart des Handys WLAN-Debugging wieder einschalten und `handy-adb` erneut ausführen. Koppeln ist nur beim ersten Mal nötig.

**Was das bedeutet:** Claude kann dann den Bildschirm sehen, in jeder App tippen und den ganzen gemeinsamen Speicher lesen. Die Ordner-Freigabe schützt in diesem Modus nicht mehr. Gib `adb` nicht dauerhaft frei, und schalte WLAN-Debugging aus, wenn du es nicht brauchst. Manche Banking-Apps starten nicht, solange die Entwickleroptionen an sind.

## Wenn etwas klemmt

| Problem | Lösung |
|---|---|
| `[Process completed (signal 9)]` | Android hat Termux beendet. Entwickleroptionen → „Einschränkungen für untergeordnete Prozesse deaktivieren“ einschalten, falls vorhanden. `handy-adb` macht dasselbe. |
| Ein `termux-…`-Befehl hängt | Termux:API fehlt, stammt aus einer anderen Quelle, oder die Berechtigung fehlt. |
| `pkg` lädt nicht | `termux-change-repo` ausführen und einen anderen Server wählen. |
| Ordner nicht gefunden | `termux-setup-storage` ausführen und den Zugriff erlauben. |

## Entfernen

`proot-distro remove claude && rm "$PREFIX/bin/claude" "$PREFIX/bin/handy-adb"`. Deine Projekte in `~/projekte` bleiben erhalten.

---

# Linux-Desktop auf dem Handy

Ein richtiger Desktop mit Fenstern, Startmenü, Firefox und Dateimanager, als eigenes System neben Claude Code.

| Befehl in Termux | Was startet | Prozessor | Tempo |
|---|---|---|---|
| `linux` | Debian 13 mit der Oberfläche von Linux Mint | der echte vom Handy (ARM) | flott |
| `linux cachyos` | echtes CachyOS für PCs | nachgebildeter PC-Prozessor (x86_64) | deutlich langsamer |
| `linux stop` | beendet den Desktop | | |

Mint und CachyOS gibt es nur für PC-Prozessoren. Deshalb ist „Mint“ hier das originale Mint-Aussehen auf Debian (wie bei der Mint-Ausgabe LMDE), und CachyOS läuft über eine Emulation (QEMU).

## Installieren

1. Termux von F-Droid muss schon da sein (siehe oben). Kein App-Klon: Termux funktioniert nur unter seinem festen Pfad, und mehrere Linux-Systeme passen in ein einziges Termux.
2. Die App **Termux:X11** installieren: [termux-x11-default-release.apk](https://github.com/termux/termux-x11/releases/download/nightly/termux-x11-default-release.apk). Sie zeigt den Desktop an.
3. **Wichtig:** Entwickleroptionen → „Einschränkungen für untergeordnete Prozesse deaktivieren“ einschalten (oder einmal `handy-adb` ausführen). Android beendet Termux sonst ab 32 Prozessen, und ein Desktop kommt schnell darüber.
4. In Termux, am besten im WLAN und mit etwa 6 GB freiem Speicher:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/MaggusRuehrei/Random/HEAD/handy/linux.sh -o linux.sh && bash linux.sh
   ```
5. `linux` eingeben. CachyOS richtet sich beim ersten `linux cachyos` selbst ein. Das dauert.

## Gut zu wissen

- Der Finger bewegt den Mauszeiger wie ein Touchpad, Tippen klickt. Die Zurück-Taste blendet die Tastatur ein. Mit Maus und Tastatur über Bluetooth oder USB ist es am angenehmsten.
- Zu gross oder zu klein? In der App Termux:X11 unter Preferences → Output → „Display scale“.
- Der Download-Ordner des Handys ist im Desktop unter `~/Downloads`. Andere Handy-Ordner sind nicht sichtbar.
- Programme installieren: in Mint über „Synaptic“ oder `sudo apt install …`, in CachyOS mit `sudo pacman -S …`.
- Einzelne PC-Programme (x86_64) laufen im Mint-Desktop mit `box64 ./programm` viel schneller als in CachyOS, aber nicht jedes.
- Gerechnet wird ohne Grafikchip. Browser und Office gehen, 3D-Spiele nicht.
- Der Desktop ist von Claude Code getrennt. Entfernen: `proot-distro remove mint`, `proot-distro remove cachyos` und `rm "$PREFIX/bin/linux"`.
