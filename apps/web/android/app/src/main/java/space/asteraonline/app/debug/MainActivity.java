package space.asteraonline.app.debug;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import space.asteraonline.app.ads.AsteraAdsPlugin;
import space.asteraonline.app.display.AsteraDisplayPlugin;
import space.asteraonline.app.invite.AsteraInvitePlugin;
import space.asteraonline.app.share.AsteraSharePlugin;
import space.asteraonline.app.meta.AsteraMetaPlugin;
import space.asteraonline.app.session.AsteraSessionPlugin;
import space.asteraonline.app.settings.AsteraSettingsPlugin;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AsteraSessionPlugin.class);
        registerPlugin(AsteraDisplayPlugin.class);
        registerPlugin(AsteraAdsPlugin.class);
        registerPlugin(AsteraMetaPlugin.class);
        registerPlugin(AsteraSettingsPlugin.class);
        registerPlugin(AsteraInvitePlugin.class);
        registerPlugin(AsteraSharePlugin.class);
        super.onCreate(savedInstanceState);
        // SystemBars owns visibility/insets; retain temporary access to Android's UI.
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
}
