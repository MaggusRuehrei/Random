package ch.vivosleep.bridge;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.content.Intent;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.Config;

import java.util.List;
import java.util.stream.Collectors;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class BridgeServiceTest {
    private static final byte[] MOTION_9_81 = {(byte) 0xd5, 0x03}; // gleicher Vektor wie im Uhr-Test
    private final Application app = RuntimeEnvironment.getApplication();
    private ServiceController<BridgeService> controller;
    private BridgeService service;

    @Before
    public void setUp() {
        controller = Robolectric.buildService(BridgeService.class).create();
        service = controller.get();
    }

    @After
    public void tearDown() {
        if (BridgeService.running) controller.destroy();
    }

    private void command(String action) {
        service.onStartCommand(new Intent(action), 0, 1);
    }

    private List<Intent> sent() {
        return shadowOf(app).getBroadcastIntents().stream()
                .filter(i -> "com.urbandroid.sleep".equals(i.getPackage())).collect(Collectors.toList());
    }

    @Test
    public void leitetDatenWaehrendDesTrackingsWeiter() {
        command(BridgeService.START_TRACKING);
        service.onReady();
        service.onData(BridgeService.MOTION_CHAR, MOTION_9_81);
        service.onData(BridgeService.HR_CHAR, new byte[]{0, (byte) 200});
        assertEquals("com.urbandroid.sleep.watch.DATA_UPDATE", sent().get(0).getAction());
        assertArrayEquals(new float[]{9.81f}, sent().get(0).getFloatArrayExtra("MAX_RAW_DATA"), 0.001f);
        assertEquals("com.urbandroid.sleep.watch.HR_DATA_UPDATE", sent().get(1).getAction());
        assertArrayEquals(new float[]{200f}, sent().get(1).getFloatArrayExtra("DATA"), 0f);
    }

    @Test
    public void testModusStartetKeinTrackingInSleep() {
        command(BridgeService.TEST);
        service.onReady();
        service.onData(BridgeService.MOTION_CHAR, MOTION_9_81);
        assertTrue(sent().isEmpty());
        assertTrue(BridgeService.status, BridgeService.status.contains("Bewegung 9,81"));
    }

    @Test
    public void bestaetigtErstWennDieUhrVerbundenIst() {
        command(BridgeService.CHECK_CONNECTED);
        assertTrue(sent().isEmpty());
        service.onReady();
        assertEquals("com.urbandroid.sleep.watch.CONFIRM_CONNECTED", sent().get(0).getAction());
    }

    @Test
    public void sendetInDerPauseNull() {
        command(BridgeService.START_TRACKING);
        service.onStartCommand(new Intent(BridgeService.SET_SUSPENDED).putExtra("SUSPENDED", true), 0, 2);
        service.onData(BridgeService.MOTION_CHAR, MOTION_9_81);
        assertArrayEquals(new float[]{0f}, sent().get(0).getFloatArrayExtra("MAX_RAW_DATA"), 0f);
    }

    @Test
    public void receiverStartetUndStopptDenDienst() {
        SleepReceiver receiver = new SleepReceiver();
        receiver.onReceive(app, new Intent(BridgeService.SET_SUSPENDED));
        assertEquals("läuft nicht, also nichts starten", null, shadowOf(app).getNextStartedService());
        receiver.onReceive(app, new Intent(BridgeService.START_TRACKING));
        assertEquals("ohne Berechtigung nicht starten", null, shadowOf(app).getNextStartedService());
        shadowOf(app).grantPermissions(BridgeService.bluetoothPermissions());
        receiver.onReceive(app, new Intent(BridgeService.START_TRACKING));
        assertEquals(BridgeService.START_TRACKING, shadowOf(app).getNextStartedService().getAction());
        command(BridgeService.START_TRACKING);
        receiver.onReceive(app, new Intent(BridgeService.STOP_TRACKING));
        assertNotNull(shadowOf(app).getNextStoppedService());
        controller.destroy();
        assertFalse(BridgeService.running);
    }

    @Test
    public void oberflaecheStartet() {
        Robolectric.buildActivity(MainActivity.class).setup().pause().destroy();
    }
}
