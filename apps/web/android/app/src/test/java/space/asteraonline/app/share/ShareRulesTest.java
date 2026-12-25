package space.asteraonline.app.share;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public final class ShareRulesTest {
    @Test
    public void findsThePostsLinkOnTheClipboard() {
        assertEquals("https://x.com/SpaceX/status/1845442658397049011", ShareRules.postLink("https://x.com/SpaceX/status/1845442658397049011?s=20&t=abc"));
        assertEquals("https://twitter.com/SpaceX/status/1845442658397049011", ShareRules.postLink("Look: https://twitter.com/SpaceX/status/1845442658397049011"));
        assertEquals("https://mobile.twitter.com/a/status/12", ShareRules.postLink("https://mobile.twitter.com/a/status/12"));
    }

    @Test
    public void nothingElseOfTheClipboardLeaves() {
        assertNull(ShareRules.postLink(null));
        assertNull(ShareRules.postLink(""));
        assertNull(ShareRules.postLink("my password 1234"));
        assertNull(ShareRules.postLink("https://x.com/SpaceX"));
        assertNull(ShareRules.postLink("https://notx.com/a/status/12"));
        assertNull(ShareRules.postLink("https://x.com.evil.io/a/status/12"));
    }

    @Test
    public void readsByItselfOnlyWhatWasCopiedSinceXWasOpened() {
        assertTrue(ShareRules.mayRead(2_000L, 1_000L));
        assertFalse(ShareRules.mayRead(1_000L, 1_000L));
        assertFalse(ShareRules.mayRead(500L, 1_000L));
        // The button was pressed for it.
        assertTrue(ShareRules.mayRead(500L, null));
    }
}
