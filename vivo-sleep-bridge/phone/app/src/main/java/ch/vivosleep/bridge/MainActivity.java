package ch.vivosleep.bridge;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** Einrichtung und Verbindungstest; im Alltag steuert Sleep as Android alles. */
public class MainActivity extends Activity {
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextView status;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        box.setFitsSystemWindows(true);

        status = new TextView(this);
        status.setTextSize(22);
        status.setPadding(0, 0, 0, pad);
        box.addView(status);
        addButton(box, "1. Berechtigungen erlauben", this::requestPermissions);
        addButton(box, "2. Akku-Optimierung ausschalten", this::requestBatteryExemption);
        addButton(box, "3. Verbindung testen", () ->
                BridgeService.start(this, new Intent(BridgeService.TEST)));
        addButton(box, "Trennen", () -> stopService(new Intent(this, BridgeService.class)));

        TextView help = new TextView(this);
        help.setTextSize(16);
        help.setPadding(0, pad, 0, 0);
        help.setTextIsSelectable(true);
        help.setText("In Sleep as Android: Einstellungen → Schlaftracking → Wearables → „DIY“ wählen und "
                + "diesen Paketnamen eintragen:\n\n" + getPackageName()
                + "\n\nAbends zuerst „Sleep Bridge“ auf der Uhr öffnen, dann das Tracking starten.");
        box.addView(help);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);
    }

    private void addButton(LinearLayout box, String text, Runnable action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setOnClickListener(v -> action.run());
        box.addView(b);
    }

    private void requestPermissions() {
        List<String> wanted = new ArrayList<>(List.of(BridgeService.bluetoothPermissions()));
        if (Build.VERSION.SDK_INT >= 33) wanted.add(Manifest.permission.POST_NOTIFICATIONS);
        requestPermissions(wanted.toArray(new String[0]), 1);
    }

    @SuppressLint("BatteryLife") // Ohne Ausnahme darf Sleep as Android den Dienst nachts nicht starten.
    private void requestBatteryExemption() {
        if (getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) {
            BridgeService.status = "Akku-Optimierung ist schon aus";
        } else {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getPackageName())));
        }
    }

    private void refresh() {
        status.setText(BridgeService.status);
        main.postDelayed(this::refresh, 1000);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
    }

    @Override
    protected void onPause() {
        super.onPause();
        main.removeCallbacksAndMessages(null);
    }
}
