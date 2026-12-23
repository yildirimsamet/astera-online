package space.asteraonline.app.invite;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * INVITE A FRIEND, the app's half (owner 2026-12-23).
 *
 * - {@code installCode}: the friend's code the Play Store was opened with, once per install. Nothing else of the
 *   referrer (campaign data) leaves this class.
 * - {@code share}: Android's own share sheet.
 */
@CapacitorPlugin(name = "AsteraInvite")
public final class AsteraInvitePlugin extends Plugin {
    private static final String PREFS = "astera_invite_prefs";
    private static final String KEY_READ = "referrer_read";

    @PluginMethod
    public void installCode(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_READ, false)) {
            answer(call, null);
            return;
        }
        InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
        // The service may answer and then disconnect: the call is answered once.
        AtomicBoolean answered = new AtomicBoolean(false);
        try {
            client.startConnection(new InstallReferrerStateListener() {
                @Override
                public void onInstallReferrerSetupFinished(int responseCode) {
                    if (!answered.compareAndSet(false, true)) return;
                    String code = null;
                    if (responseCode == InstallReferrerClient.InstallReferrerResponse.OK) {
                        try {
                            code = InviteRules.codeOf(client.getInstallReferrer().getInstallReferrer());
                            prefs.edit().putBoolean(KEY_READ, true).apply();
                        } catch (Exception unavailable) {
                            // The store went away: the next launch asks again.
                        }
                    }
                    client.endConnection();
                    answer(call, code);
                }

                @Override
                public void onInstallReferrerServiceDisconnected() {
                    if (answered.compareAndSet(false, true)) answer(call, null);
                }
            });
        } catch (Exception noStore) {
            // A phone without the Play Store refuses the connection itself.
            if (answered.compareAndSet(false, true)) answer(call, null);
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("EMPTY_TEXT");
            return;
        }
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        try {
            getActivity().startActivity(Intent.createChooser(send, null));
            call.resolve();
        } catch (RuntimeException refused) {
            // Left alone it would close the app; the game copies the link instead.
            call.reject("The phone has no share sheet", refused);
        }
    }

    private static void answer(PluginCall call, String code) {
        JSObject result = new JSObject();
        result.put("code", code == null ? JSObject.NULL : code);
        call.resolve(result);
    }
}
