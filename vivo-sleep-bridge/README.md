# Vivo Sleep Bridge

Bringt Puls und Bewegung einer **vivo WATCH GT 2** (BlueOS) live zu **Sleep as Android**.

```
Uhr-App ──Bluetooth LE──▶ Handy-App ──Broadcasts──▶ Sleep as Android
```

**Stand:** gebaut und gegen Attrappen getestet, aber noch auf keiner echten Uhr gelaufen.

## Einrichten (einmalig)

| Datei | Wohin |
|---|---|
| `dist/sleep-bridge-uhr.rpk` | auf die Uhr |
| `dist/sleep-bridge-handy.apk` | aufs Android-Handy |

1. **Uhr:** `sleep-bridge-uhr.rpk` mit [OrbitV](https://orbitv.top/) installieren („本地安装“ = lokale Datei).
   OrbitV ist ein inoffizielles Werkzeug von Dritten; einen offiziellen Weg für eigene Apps ohne
   Entwicklerkonto habe ich nicht gefunden. Falls es die Uhr nicht findet: der vivo-Health-App kurz die
   Berechtigung „Geräte in der Nähe“ entziehen und danach wieder geben.
2. **Handy:** APK installieren, „Vivo Sleep Bridge“ öffnen und die Knöpfe 1 und 2 antippen.
   Schritt 2 ist Pflicht, sonst verbietet Android nachts den Start.
   Gibt es am Handy eine Einstellung „Autostart“, dort ebenfalls erlauben.
3. **Uhr:** „Sleep Bridge“ öffnen und die Berechtigungen erlauben.
4. **Handy:** Knopf 3 „Verbindung testen“. Nach etwa 10–20 Sekunden sollte dort so etwas stehen:
   `Test: Puls 62, Bewegung 9,81`. Ruhig liegend muss die Bewegung **etwa 9,8** sein (Erdbeschleunigung).
5. **Sleep as Android:** Einstellungen → Schlaftracking → Wearables:
   - Wearable **„DIY“** wählen und `ch.vivosleep.bridge` eintragen
   - **Herzfrequenz-Überwachung** einschalten
   - mit „Sensor testen“ prüfen

## Jeden Abend

1. „Sleep Bridge“ auf der Uhr öffnen.
2. Tracking in Sleep as Android starten.
3. Warten, bis auf der Uhr „Verbunden“ steht. Danach darf das Display ausgehen.

Den **Weckton am Handy anlassen**: Die Uhr vibriert beim Wecker nicht mit.
Vor der ersten ernsten Nacht 20–30 Minuten mit ausgeschaltetem Uhr-Display testen.

## Wenn etwas klemmt

| Problem | Lösung |
|---|---|
| Uhr verweigert die Installation oder die App öffnet nicht | `dist/sleep-bridge-uhr-debug.rpk` nehmen (vorher die alte App auf der Uhr löschen) |
| Uhr zeigt „Fehler … blueos.bluetooth.ble“ | Diese Firmware gibt Apps kein BLE frei → Plan B mit der Pulsübertragung der Uhr |
| Handy bleibt bei „Suche Uhr“ | App auf der Uhr offen? Bluetooth am Handy aus und wieder an |
| „keine Bewegungsdaten“ oder „kein Puls“ | Berechtigungen auf der Uhr prüfen, Uhr enger tragen, Uhr-App neu öffnen |
| Werte hören auf, sobald das Display ausgeht | In der Uhr-App auf „Display bleibt an“ stellen (kostet viel Akku) |
| „Start verweigert“ | Schritt 2 (Akku-Optimierung) nachholen |

**Plan B, ohne die Handy-App:** In Sleep as Android als Wearable **„Bluetooth Smart“** wählen. Das liest
jeden normalen Bluetooth-Pulsgurt: die Uhr-App hier, oder die Herzfrequenz-Übertragung der Uhr selbst,
falls sie eine hat. Die Bewegung kommt dann vom Handy (Sonar oder Beschleunigungssensor).

## Für Entwickler

Protokoll: Puls als Standard-Dienst `180D`/`2A37`. Bewegung als eigener Dienst (UUIDs in
`watch/src/bridge.js`), uint16 little-endian, m/s² × 100, jeweils das Maximum aus 10 Sekunden.
Zum Handy gehört die [Wearable-API von Sleep as Android](https://sleep.urbandroid.org/docs/devs/wearable_api.html).

```sh
cd watch && node --test
cd phone && ANDROID_HOME=… gradle testDebugUnitTest assembleRelease   # Gradle 8.14, JDK 17+; danach mit apksigner signieren
```

Die `.rpk` baut `blueos-toolkit` aus dem BlueOS SDK 1.1.0 (`bot release`, Node mit
`--openssl-legacy-provider`, eigenes Zertifikat in `sign/`). Dabei `webpack` auf 5.89.0, `terser` auf 5.24.0
und `terser-webpack-plugin` auf 5.3.9 festnageln, mit neueren Versionen scheitert der Release-Build.
