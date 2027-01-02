package ch.vivosleep.bridge;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.PowerManager;
import android.os.SystemClock;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Verbindet sich per BLE mit der Uhr-App und gibt deren Daten an Sleep as Android weiter. */
@SuppressLint("MissingPermission") // start() prüft die Berechtigungen.
public class BridgeService extends Service {
    static final String WATCH = "com.urbandroid.sleep.watch.";
    static final String CHECK_CONNECTED = WATCH + "CHECK_CONNECTED";
    static final String START_TRACKING = WATCH + "START_TRACKING";
    static final String STOP_TRACKING = WATCH + "STOP_TRACKING";
    static final String SET_SUSPENDED = WATCH + "SET_SUSPENDED";
    static final String TEST = "ch.vivosleep.bridge.TEST";

    static final UUID HR_SERVICE = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    static final UUID HR_CHAR = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    static final UUID MOTION_SERVICE = UUID.fromString("5a5e0001-7c1b-4d0a-9f5e-2b6f3c8d1e70");
    static final UUID MOTION_CHAR = UUID.fromString("5a5e0002-7c1b-4d0a-9f5e-2b6f3c8d1e70");
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private static final String CHANNEL = "bridge";
    private static final long SETUP_TIMEOUT_MS = 30_000;
    private static final long RETRY_MS = 5_000;
    // Android stuft Scans nach 30 Minuten herab, darum vorher neu starten.
    private static final long RESCAN_MS = 20 * 60_000;
    private static final long IDLE_STOP_MS = 5 * 60_000;
    private static final long NO_DATA_MS = 60_000;

    static volatile boolean running;
    static volatile String status = "Bereit";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable rescan = this::connect;
    private final Runnable idleStop = this::stopSelf;
    private final Runnable setupTimeout = this::dropAndRetry;
    private final Runnable watchdog = this::checkData;

    private PowerManager.WakeLock wakeLock;
    private BluetoothLeScanner scanner;
    private BluetoothGatt gatt;
    private boolean ready;
    private boolean checkPending;
    private boolean tracking;
    private boolean suspended;
    private int bpm;
    private float motion = -1;
    private long hrAt;
    private long motionAt;

    /** Startet den Dienst; Android kann das aus dem Hintergrund verweigern, dann sagt der Status warum. */
    static void start(Context context, Intent command) {
        for (String permission : bluetoothPermissions()) {
            if (context.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                status = "Berechtigung fehlt – bitte Schritt 1 ausführen";
                return;
            }
        }
        try {
            context.startForegroundService(command.setClass(context, BridgeService.class));
        } catch (IllegalStateException | SecurityException e) {
            status = "Start verweigert – Akku-Optimierung für diese App ausschalten";
        }
    }

    static String[] bluetoothPermissions() {
        return Build.VERSION.SDK_INT >= 31
                ? new String[]{Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT}
                : new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        NotificationChannel channel =
                new NotificationChannel(CHANNEL, "Verbindung zur Uhr", NotificationManager.IMPORTANCE_LOW);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        wakeLock = getSystemService(PowerManager.class)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vivosleep:bridge");
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(1, notification());
        String action = intent == null ? null : intent.getAction();
        if (START_TRACKING.equals(action)) {
            tracking = true;
            suspended = false;
            main.removeCallbacks(idleStop);
        } else if (SET_SUSPENDED.equals(action)) {
            suspended = intent.getBooleanExtra("SUSPENDED", false);
        } else if (CHECK_CONNECTED.equals(action)) {
            checkPending = true;
        }
        if (!tracking) {
            main.removeCallbacks(idleStop);
            main.postDelayed(idleStop, IDLE_STOP_MS);
        }
        if (!running) {
            running = true;
            // shortcut: 14 h Obergrenze gegen vergessenes Tracking, erhöhen falls je länger getrackt wird
            wakeLock.acquire(14 * 60 * 60_000L);
            connect();
        }
        confirmIfReady();
        // Nach einem Prozess-Kill soll das laufende Tracking von selbst weitergehen.
        return START_TRACKING.equals(action) ? START_REDELIVER_INTENT : START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        main.removeCallbacksAndMessages(null);
        stopScan();
        closeGatt();
        if (wakeLock.isHeld()) wakeLock.release();
        status = "Bereit";
    }

    private void confirmIfReady() {
        if (ready && checkPending) {
            checkPending = false;
            send(new Intent(WATCH + "CONFIRM_CONNECTED"));
        }
    }

    // ---- Verbindung ----

    private void connect() {
        stopScan();
        main.removeCallbacks(rescan);
        BluetoothAdapter adapter = getSystemService(BluetoothManager.class).getAdapter();
        scanner = adapter == null ? null : adapter.getBluetoothLeScanner();
        if (scanner == null) {
            setStatus("Bluetooth ist aus");
            main.postDelayed(rescan, RETRY_MS);
            return;
        }
        setStatus("Suche Uhr – „Sleep Bridge“ auf der Uhr öffnen");
        scanner.startScan(
                List.of(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(MOTION_SERVICE)).build()),
                new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build(),
                scanCallback);
        main.postDelayed(rescan, RESCAN_MS);
    }

    private void stopScan() {
        if (scanner == null) return;
        try {
            scanner.stopScan(scanCallback);
        } catch (IllegalStateException e) {
            // Bluetooth wurde inzwischen ausgeschaltet, dann läuft auch kein Scan mehr.
        }
        scanner = null;
    }

    private void closeGatt() {
        main.removeCallbacks(setupTimeout);
        main.removeCallbacks(watchdog);
        ready = false;
        if (gatt != null) {
            gatt.disconnect();
            gatt.close();
            gatt = null;
        }
    }

    private void dropAndRetry() {
        closeGatt();
        setStatus("Verbindung verloren, verbinde neu…");
        main.removeCallbacks(rescan);
        main.postDelayed(rescan, RETRY_MS);
    }

    private final ScanCallback scanCallback = new ScanCallback() {
        @Override
        public void onScanResult(int callbackType, ScanResult result) {
            if (scanner == null || gatt != null) return;
            stopScan();
            main.removeCallbacks(rescan);
            setStatus("Verbinde…");
            main.postDelayed(setupTimeout, SETUP_TIMEOUT_MS);
            gatt = result.getDevice().connectGatt(BridgeService.this, false, gattCallback,
                    BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, main);
        }

        @Override
        public void onScanFailed(int errorCode) {
            setStatus("Bluetooth-Suche fehlgeschlagen (" + errorCode + ")");
            main.removeCallbacks(rescan);
            main.postDelayed(rescan, SETUP_TIMEOUT_MS);
        }
    };

    private final BluetoothGattCallback gattCallback = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int result, int state) {
            if (g != gatt) return;
            if (state == BluetoothProfile.STATE_CONNECTED) g.discoverServices();
            else if (state == BluetoothProfile.STATE_DISCONNECTED) dropAndRetry();
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int result) {
            if (g == gatt && !subscribe(HR_SERVICE, HR_CHAR)) dropAndRetry();
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int result) {
            if (g != gatt) return;
            if (result != BluetoothGatt.GATT_SUCCESS) {
                dropAndRetry();
            } else if (HR_CHAR.equals(d.getCharacteristic().getUuid())) {
                if (!subscribe(MOTION_SERVICE, MOTION_CHAR)) dropAndRetry();
            } else {
                onReady();
            }
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            if (g == gatt) onData(c.getUuid(), c.getValue());
        }
    };

    private boolean subscribe(UUID service, UUID characteristic) {
        BluetoothGattService s = gatt.getService(service);
        BluetoothGattCharacteristic c = s == null ? null : s.getCharacteristic(characteristic);
        BluetoothGattDescriptor d = c == null ? null : c.getDescriptor(CCCD);
        return d != null && gatt.setCharacteristicNotification(c, true)
                && d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) && gatt.writeDescriptor(d);
    }

    // ---- Daten ----

    void onReady() {
        main.removeCallbacks(setupTimeout);
        ready = true;
        hrAt = motionAt = SystemClock.elapsedRealtime();
        setStatus("Verbunden, warte auf Daten…");
        main.postDelayed(watchdog, NO_DATA_MS);
        confirmIfReady();
    }

    void onData(UUID characteristic, byte[] v) {
        long now = SystemClock.elapsedRealtime();
        if (HR_CHAR.equals(characteristic) && v.length >= 2) {
            bpm = v[1] & 0xff;
            hrAt = now;
            // Sleep as Android startet beim ersten Datenpaket selbst ein Tracking, darum nur auf Wunsch senden.
            if (tracking) send(new Intent(WATCH + "HR_DATA_UPDATE").putExtra("DATA", new float[]{bpm}));
        } else if (MOTION_CHAR.equals(characteristic) && v.length >= 2) {
            motion = ((v[0] & 0xff) | (v[1] & 0xff) << 8) / 100f;
            motionAt = now;
            if (tracking) send(new Intent(WATCH + "DATA_UPDATE")
                    .putExtra("MAX_RAW_DATA", new float[]{suspended ? 0f : motion}));
        }
        showValues(now);
    }

    private void checkData() {
        showValues(SystemClock.elapsedRealtime());
        main.postDelayed(watchdog, NO_DATA_MS);
    }

    private void showValues(long now) {
        String hr = now - hrAt < NO_DATA_MS && bpm > 0 ? "Puls " + bpm : "kein Puls";
        String move = now - motionAt < NO_DATA_MS && motion >= 0
                ? String.format(Locale.GERMAN, "Bewegung %.2f", motion) : "keine Bewegungsdaten";
        setStatus((tracking ? "Tracking: " : "Test: ") + hr + ", " + move);
    }

    private void send(Intent intent) {
        sendBroadcast(intent.setPackage("com.urbandroid.sleep"));
    }

    private void setStatus(String text) {
        status = text;
        getSystemService(NotificationManager.class).notify(1, notification());
    }

    private Notification notification() {
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_moon)
                .setContentTitle("Vivo Sleep Bridge")
                .setContentText(status)
                .setOngoing(true)
                .setContentIntent(PendingIntent.getActivity(this, 0,
                        new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .build();
    }
}
