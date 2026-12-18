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
 * META ANDROID APP EVENTS BRIDGE (owner 2026-12-18, K-6 & K-7 revised).
 *
 * - Manifest keeps AutoInitEnabled, AutoLogAppEventsEnabled and AdvertiserIDCollectionEnabled false,
 *   so nothing reaches Meta before the app's Important notice is accepted.
 * - {@code start} (called by the web layer after the notice and Google's consent check) initializes
 *   facebook-core with the Advertising ID on or off as asked, then logs the install/launch itself
 *   through {@code activateApp}, so Meta can match the install to the campaign that brought it.
 * - Automatic event logging stays off: the SDK would otherwise log Google Play purchases too, and
 *   RevenueCat already forwards every verified purchase to Meta from the server (no double count).
 * - {@code setAdTrackingEnabled} is the Settings switch; client purchase events are never logged.
 */
@CapacitorPlugin(name = "AsteraMeta")
public final class AsteraMetaPlugin extends Plugin {
    private static final String PREFS = "astera_meta_prefs";
    private static final String KEY_AD_TRACKING = "ad_tracking_enabled";
    private volatile boolean initialized = false;

    @PluginMethod
    public void start(PluginCall call) {
        boolean adTracking = Boolean.TRUE.equals(call.getBoolean("adTracking", false));
        Context context = getContext();
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_AD_TRACKING, adTracking).apply();
        if (initialized) {
            FacebookSdk.setAdvertiserIDCollectionEnabled(adTracking);
            call.resolve();
            return;
        }
        String appId = readMetaData(context, "com.facebook.sdk.ApplicationId");
        String clientToken = readMetaData(context, "com.facebook.sdk.ClientToken");
        // Debug, local and staging builds carry no Meta app: they stay silent.
        if (!MetaRules.isConfigured(appId, clientToken)) {
            call.resolve();
            return;
        }
        FacebookSdk.setApplicationId(appId.trim());
        FacebookSdk.setClientToken(clientToken.trim());
        FacebookSdk.setAutoLogAppEventsEnabled(false);
        FacebookSdk.setAdvertiserIDCollectionEnabled(adTracking);
        if (!FacebookSdk.isInitialized()) FacebookSdk.sdkInitialize(context.getApplicationContext());
        FacebookSdk.setAutoInitEnabled(true);
        FacebookSdk.fullyInitialize();
        if (context.getApplicationContext() instanceof Application app) {
            AppEventsLogger.activateApp(app);
        }
        initialized = true;
        call.resolve();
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
