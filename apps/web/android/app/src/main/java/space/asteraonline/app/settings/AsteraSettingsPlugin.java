package space.asteraonline.app.settings;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * THE WAY TO THE PHONE'S OWN SWITCH FOR OUR ALERTS (owner 2026-12-23). Android stops asking after a
 * refusal, and only its settings can allow the alerts again; players did not find that page.
 */
@CapacitorPlugin(name = "AsteraSettings")
public final class AsteraSettingsPlugin extends Plugin {
    @PluginMethod public void openAlerts(PluginCall call) {
        String app = getContext().getPackageName();
        // Android 7 has no page for one app's alerts; the app's own page holds the switch there.
        Intent page = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, app)
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", app, null));
        try {
            getActivity().startActivity(page);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("The phone has no such settings page", error);
        }
    }
}
