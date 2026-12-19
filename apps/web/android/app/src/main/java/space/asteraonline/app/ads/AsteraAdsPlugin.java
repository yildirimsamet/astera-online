package space.asteraonline.app.ads;

import android.app.Activity;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.gms.ads.rewarded.ServerSideVerificationOptions;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * REWARDED ADS, AND NOTHING ELSE (apps/web/src/platform/ads.ts).
 *
 * The ad SDK does not start at launch: the first offer calls {@code prepare}, which asks
 * Google's consent check and only then starts the SDK. {@code consent} asks the same check
 * for the app's Important notice without starting anything. One ad is held at a time and shown
 * once. The verification ids go to Google with the ad; Google calls the server, and
 * only that call grants. {@code earned} here only tells the screen to wait for it.
 */
@CapacitorPlugin(name = "AsteraAds")
public final class AsteraAdsPlugin extends Plugin {
    private final AtomicBoolean started = new AtomicBoolean(false);
    private RewardedAd held;
    private String heldUnit;
    private long heldAt;

    @PluginMethod public void prepare(PluginCall call) {
        askConsent(consent -> prepared(call, consent));
    }

    /** The app's Important notice (owner 2026-12-18): Google's consent check alone, the ad SDK stays off. */
    @PluginMethod public void consent(PluginCall call) {
        askConsent(consent -> call.resolve(answerFor(consent)));
    }

    /** Google's consent check, with its form only where the law needs one. */
    private void askConsent(java.util.function.Consumer<ConsentInformation> then) {
        Activity activity = getActivity();
        ConsentInformation consent = UserMessagingPlatform.getConsentInformation(activity);
        ConsentRequestParameters parameters = new ConsentRequestParameters.Builder().build();
        // A failed consent update still answers: canRequestAds keeps the last known choice.
        activity.runOnUiThread(() -> consent.requestConsentInfoUpdate(activity, parameters,
            () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, formError -> then.accept(consent)),
            updateError -> then.accept(consent)));
    }

    private static JSObject answerFor(ConsentInformation consent) {
        JSObject answer = new JSObject();
        answer.put("canRequestAds", consent.canRequestAds());
        answer.put("privacyOptionsRequired",
            consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED);
        return answer;
    }

    private void prepared(PluginCall call, ConsentInformation consent) {
        JSObject answer = answerFor(consent);
        if (!consent.canRequestAds() || !started.compareAndSet(false, true)) { call.resolve(answer); return; }
        // Google asks for initialisation off the main thread; the first load waits for it on its own.
        new Thread(() -> MobileAds.initialize(getContext(), status -> call.resolve(answer)), "astera-ads-init").start();
    }

    @PluginMethod public void load(PluginCall call) {
        String unit = call.getString("adUnitId");
        if (!AdRules.isAdUnit(unit)) { call.reject("Invalid ad unit", "FAILED"); return; }
        getActivity().runOnUiThread(() -> {
            if (held != null && unit.equals(heldUnit) && AdRules.isFresh(heldAt, SystemClock.elapsedRealtime())) { call.resolve(); return; }
            held = null;
            RewardedAd.load(getContext(), unit, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                @Override public void onAdLoaded(RewardedAd ad) {
                    held = ad; heldUnit = unit; heldAt = SystemClock.elapsedRealtime();
                    call.resolve();
                }

                @Override public void onAdFailedToLoad(LoadAdError error) {
                    call.reject("Rewarded ad did not load", AdRules.forLoadError(error.getCode()));
                }
            });
        });
    }

    @PluginMethod public void show(PluginCall call) {
        String unit = call.getString("adUnitId");
        String user = call.getString("userId");
        String ticket = call.getString("customData");
        if (!AdRules.isAdUnit(unit) || !AdRules.isVerificationId(user) || !AdRules.isVerificationId(ticket)) {
            call.reject("Invalid ad request", "FAILED"); return;
        }
        getActivity().runOnUiThread(() -> {
            RewardedAd ad = held;
            if (ad == null || !unit.equals(heldUnit) || !AdRules.isFresh(heldAt, SystemClock.elapsedRealtime())) {
                held = null;
                call.reject("No rewarded ad is loaded", "NOT_READY"); return;
            }
            held = null; // An ad is shown once.
            ad.setServerSideVerificationOptions(new ServerSideVerificationOptions.Builder().setUserId(user).setCustomData(ticket).build());
            AtomicBoolean earned = new AtomicBoolean(false);
            AtomicBoolean answered = new AtomicBoolean(false);
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() {
                    if (!answered.compareAndSet(false, true)) return;
                    JSObject result = new JSObject();
                    result.put("earned", earned.get());
                    call.resolve(result);
                }

                @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                    if (answered.compareAndSet(false, true)) call.reject("Rewarded ad did not show", "FAILED");
                }
            });
            ad.show(getActivity(), reward -> earned.set(true));
        });
    }

    @PluginMethod public void privacyOptions(PluginCall call) {
        Activity activity = getActivity();
        activity.runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> {
            if (error == null) call.resolve(); else call.reject("Privacy options did not open", "FAILED");
        }));
    }
}
