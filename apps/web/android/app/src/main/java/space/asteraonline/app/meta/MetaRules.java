package space.asteraonline.app.meta;

import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure validation rules for the Android Meta App Events bridge (owner 2026-12-18).
 * Purchase events are explicitly excluded from the client allowlist because RevenueCat forwards
 * verified Google Play purchases server-side to Meta Ads (prevents 2x revenue double counting).
 */
public final class MetaRules {
    private static final Pattern APP_ID = Pattern.compile("^[0-9]{15,20}$");
    private static final Pattern CLIENT_TOKEN = Pattern.compile("^[a-zA-Z0-9_-]{16,128}$");
    private static final Set<String> ALLOWED_EVENTS = Set.of(
        "fb_mobile_complete_registration",
        "fb_mobile_tutorial_completion",
        "fb_mobile_initiated_checkout"
    );

    private MetaRules() {}

    public static boolean isConfigured(String appId, String clientToken) {
        return appId != null
            && clientToken != null
            && APP_ID.matcher(appId.trim()).matches()
            && CLIENT_TOKEN.matcher(clientToken.trim()).matches();
    }

    public static boolean isAllowedEvent(String name) {
        return name != null && ALLOWED_EVENTS.contains(name);
    }
}
