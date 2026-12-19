package space.asteraonline.app.meta;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public final class MetaRulesTest {
    @Test
    public void validatesMetaAppCredentials() {
        assertTrue(MetaRules.isConfigured("123456789012345", "abcdef1234567890abcdef1234567890"));
        assertFalse(MetaRules.isConfigured(null, "abcdef1234567890"));
        assertFalse(MetaRules.isConfigured("", "abcdef1234567890"));
        assertFalse(MetaRules.isConfigured("not-digits", "abcdef1234567890"));
        assertFalse(MetaRules.isConfigured("123456789012345", ""));
        assertFalse(MetaRules.isConfigured("123456789012345", "short"));
    }

    @Test
    public void allowsOnlyStandardNonPurchaseEventsToPreventDoubleCountingWithRevenueCat() {
        assertTrue(MetaRules.isAllowedEvent("fb_mobile_complete_registration"));
        assertTrue(MetaRules.isAllowedEvent("fb_mobile_tutorial_completion"));
        assertTrue(MetaRules.isAllowedEvent("fb_mobile_initiated_checkout"));
        // Purchase events are forwarded server-side by RevenueCat -> Meta Ads; never from the client.
        assertFalse(MetaRules.isAllowedEvent("fb_mobile_purchase"));
        assertFalse(MetaRules.isAllowedEvent("Purchase"));
        assertFalse(MetaRules.isAllowedEvent(""));
        assertFalse(MetaRules.isAllowedEvent(null));
    }
}
