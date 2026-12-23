package space.asteraonline.app.invite;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

public final class InviteRulesTest {
    @Test
    public void readsTheCodeOutOfTheStoreReferrer() {
        assertEquals("KH7PQ2XM", InviteRules.codeOf("utm_source=invite&invite=KH7PQ2XM"));
        assertEquals("KH7PQ2XM", InviteRules.codeOf("invite=KH7PQ2XM&utm_source=invite"));
    }

    @Test
    public void readsNothingElse() {
        assertNull(InviteRules.codeOf(null));
        assertNull(InviteRules.codeOf(""));
        assertNull(InviteRules.codeOf("utm_source=google-play&utm_medium=organic"));
        assertNull(InviteRules.codeOf("noinvite=KH7PQ2XM"));
        assertNull(InviteRules.codeOf("invite=short"));
        assertNull(InviteRules.codeOf("invite=KH7PQ2XM9"));
        assertNull(InviteRules.codeOf("invite=<script>"));
    }
}
