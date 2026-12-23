package space.asteraonline.app.invite;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The invite code inside the Play Store referrer (owner 2026-12-23). The web layer checks the code itself. */
public final class InviteRules {
    private static final Pattern CODE = Pattern.compile("(?:^|&)invite=([0-9A-Za-z]{8})(?:&|$)");

    private InviteRules() {}

    public static String codeOf(String referrer) {
        if (referrer == null) return null;
        Matcher found = CODE.matcher(referrer);
        return found.find() ? found.group(1) : null;
    }
}
