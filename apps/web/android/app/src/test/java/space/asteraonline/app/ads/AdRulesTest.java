package space.asteraonline.app.ads;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AdRulesTest {
    @Test public void anEmptyShelfIsNoFillAndEverythingElseIsAFault() {
        assertEquals("NO_FILL", AdRules.forLoadError(3)); // AdRequest.ERROR_CODE_NO_FILL
        assertEquals("NO_FILL", AdRules.forLoadError(9)); // AdRequest.ERROR_CODE_MEDIATION_NO_FILL
        assertEquals("FAILED", AdRules.forLoadError(0)); // internal error
        assertEquals("FAILED", AdRules.forLoadError(2)); // network error
        assertEquals("FAILED", AdRules.forLoadError(1)); // invalid request
    }

    @Test public void onlyARewardedAdUnitIdIsLoaded() {
        assertTrue(AdRules.isAdUnit("ca-app-pub-3940256099942544/5224354917"));
        assertFalse(AdRules.isAdUnit("ca-app-pub-3940256099942544~3347511713"));
        assertFalse(AdRules.isAdUnit("ca-app-pub-394025/5224354917"));
        assertFalse(AdRules.isAdUnit(""));
        assertFalse(AdRules.isAdUnit(null));
    }

    @Test public void verificationIdsAreTheServersOpaqueShapes() {
        assertTrue(AdRules.isVerificationId("Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFi"));
        assertTrue(AdRules.isVerificationId("7b0f6a52-1c1e-4b55-9a3e-2b2f3c4d5e6f"));
        assertFalse(AdRules.isVerificationId(""));
        assertFalse(AdRules.isVerificationId(null));
        assertFalse(AdRules.isVerificationId("a&b=c"));
        assertFalse(AdRules.isVerificationId("x".repeat(129)));
    }

    @Test public void aLoadedAdIsShownOnlyInsideItsHour() {
        long loaded = 1_000_000L;
        assertTrue(AdRules.isFresh(loaded, loaded + 54 * 60_000L));
        assertFalse(AdRules.isFresh(loaded, loaded + 55 * 60_000L));
        assertFalse(AdRules.isFresh(loaded, loaded - 1));
    }
}
