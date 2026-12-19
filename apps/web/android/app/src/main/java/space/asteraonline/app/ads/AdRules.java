package space.asteraonline.app.ads;

import com.google.android.gms.ads.AdRequest;
import java.util.regex.Pattern;

/** The plugin's pure decisions, kept apart from the SDK so a JVM test can pin them. */
final class AdRules {
    /** Google expires a loaded rewarded ad after an hour; ours is dropped a little before. */
    static final long FRESH_MS = 55 * 60_000L;
    private static final Pattern AD_UNIT = Pattern.compile("ca-app-pub-[0-9]{16}/[0-9]{10}");
    /** The server's opaque user id (base64url) and ticket id (UUID); both end up in Google's callback URL. */
    private static final Pattern VERIFICATION_ID = Pattern.compile("[A-Za-z0-9_-]{1,128}");

    private AdRules() {}

    /** An empty shelf is not a fault: the player is told to try again later, not that something broke. */
    static String forLoadError(int code) {
        return code == AdRequest.ERROR_CODE_NO_FILL || code == AdRequest.ERROR_CODE_MEDIATION_NO_FILL ? "NO_FILL" : "FAILED";
    }

    static boolean isAdUnit(String value) {
        return value != null && AD_UNIT.matcher(value).matches();
    }

    static boolean isVerificationId(String value) {
        return value != null && VERIFICATION_ID.matcher(value).matches();
    }

    static boolean isFresh(long loadedAt, long now) {
        return now >= loadedAt && now - loadedAt < FRESH_MS;
    }
}
