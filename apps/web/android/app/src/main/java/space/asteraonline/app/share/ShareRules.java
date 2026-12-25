package space.asteraonline.app.share;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What the game may read off the clipboard (owner 2026-12-25): the link of a post on X. The server checks the post itself. */
public final class ShareRules {
    private static final Pattern POST = Pattern.compile("https?://(?:(?:www|mobile)\\.)?(?:x|twitter)\\.com/\\w{1,20}/status/\\d{1,20}");

    private ShareRules() {}

    public static String postLink(String clipboard) {
        if (clipboard == null) return null;
        Matcher found = POST.matcher(clipboard);
        return found.find() ? found.group() : null;
    }

    /** Without a button pressed for it ({@code since} given) the game reads only what was copied after X was opened. */
    public static boolean mayRead(long copiedAt, Long since) {
        return since == null || copiedAt > since;
    }
}
