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
