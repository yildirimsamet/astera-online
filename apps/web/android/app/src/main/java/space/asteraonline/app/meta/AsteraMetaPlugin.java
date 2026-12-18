package space.asteraonline.app.meta;

import android.app.Application;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import com.facebook.FacebookSdk;
import com.facebook.appevents.AppEventsLogger;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Iterator;

/**
 * META ANDROID APP EVENTS BRIDGE (owner 2026-12-18, K-6 & K-7).
 *
 * - Manifest keeps AutoInitEnabled=false and AdvertiserIDCollectionEnabled=false.
 * - On bridge load, if valid ASTERA_META_APP_ID & ASTERA_META_CLIENT_TOKEN placeholders are present,
 *   initializes facebook-core with AdvertiserIDCollection disabled by default and fires activateApp
 *   so Google Play Install Referrer attribution works with zero launch-screen popup.
 * - Personal GAID collection (`AdvertiserIDCollectionEnabled`) turns on only when consent/settings
 *   explicitly enables it via `setAdTrackingEnabled`.
 * - Purchase events are NEVER logged from the client (RevenueCat forwards them server-side).
 */
@CapacitorPlugin(name = "AsteraMeta")
public final class AsteraMetaPlugin extends Plugin {
    private static final String PREFS = "astera_meta_prefs";
    private static final String KEY_AD_TRACKING = "ad_tracking_enabled";
    private volatile boolean initialized = false;

    @Override
    public void load() {
        Context context = getContext();
        String appId = readMetaData(context, "com.facebook.sdk.ApplicationId");
        String clientToken = readMetaData(context, "com.facebook.sdk.ClientToken");
        if (!MetaRules.isConfigured(appId, clientToken)) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean adTracking = prefs.getBoolean(KEY_AD_TRACKING, false);
        FacebookSdk.setApplicationId(appId.trim());
        FacebookSdk.setClientToken(clientToken.trim());
        FacebookSdk.setAdvertiserIDCollectionEnabled(adTracking);
        FacebookSdk.setAutoLogAppEventsEnabled(true);
        FacebookSdk.sdkInitialize(context.getApplicationContext());
        if (context.getApplicationContext() instanceof Application app) {
            AppEventsLogger.activateApp(app);
        }
        initialized = true;
    }

    @PluginMethod
    public void getAttributionIds(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean adTracking = prefs.getBoolean(KEY_AD_TRACKING, false);
        JSObject result = new JSObject();
        result.put("adTrackingEnabled", adTracking);
        if (initialized) {
            result.put("fbAnonId", AppEventsLogger.getAnonymousAppDeviceGUID(context));
        } else {
            result.put("fbAnonId", JSObject.NULL);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void setAdTrackingEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        Context context = getContext();
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_AD_TRACKING, enabled).apply();
        if (initialized) {
            FacebookSdk.setAdvertiserIDCollectionEnabled(enabled);
        }
        call.resolve();
    }

    @PluginMethod
    public void logEvent(PluginCall call) {
        String name = call.getString("name");
        if (!MetaRules.isAllowedEvent(name)) {
            call.reject("Unsupported Meta event", "INVALID_EVENT");
            return;
        }
        if (!initialized) {
            call.resolve();
            return;
        }
        Bundle bundle = new Bundle();
        JSObject params = call.getObject("params");
        if (params != null) {
            Iterator<String> keys = params.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                String val = params.getString(key);
                if (val != null) bundle.putString(key, val);
            }
        }
        AppEventsLogger.newLogger(getContext()).logEvent(name, bundle);
        call.resolve();
    }

    private static String readMetaData(Context context, String key) {
        try {
            ApplicationInfo info = context.getPackageManager()
                .getApplicationInfo(context.getPackageName(), PackageManager.GET_META_DATA);
            return info.metaData != null ? info.metaData.getString(key) : null;
        } catch (PackageManager.NameNotFoundException ignored) {
            return null;
        }
    }
}
