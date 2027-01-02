package ch.vivosleep.bridge;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Nimmt die Befehle von Sleep as Android entgegen und reicht sie an den Dienst weiter. */
public class SleepReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null || !action.startsWith(BridgeService.WATCH)) return;
        boolean starts = action.equals(BridgeService.CHECK_CONNECTED) || action.equals(BridgeService.START_TRACKING);
        if (!starts && !BridgeService.running) return;
        if (action.equals(BridgeService.STOP_TRACKING)) {
            context.stopService(new Intent(context, BridgeService.class));
            return;
        }
        BridgeService.start(context, new Intent(action)
                .putExtra("SUSPENDED", intent.getBooleanExtra("SUSPENDED", false)));
    }
}
