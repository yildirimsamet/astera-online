import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readAndroid = (path: string): string => readFileSync(resolve('android', path), 'utf8');

describe('the local Android host', () => {
  it('resizes the web viewport for the soft keyboard and uses GPU rendering', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    const activity = manifest.querySelector('activity');
    expect(activity?.getAttribute('android:windowSoftInputMode')).toBe('adjustResize');
    expect(manifest.querySelector('application')?.getAttribute('android:hardwareAccelerated')).toBe('true');
  });

  it('allows temporary OS bars by edge swipe while preserving Capacitor inset handling', () => {
    const host = readAndroid('app/src/main/java/space/asteraonline/app/debug/MainActivity.java');
    expect(host).toContain('WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE');
    expect(host).not.toContain('setOnApplyWindowInsetsListener');
    expect(host).not.toContain('setDecorFitsSystemWindows');
  });

  it('may vibrate: without the permission the WebView drops every navigator.vibrate in silence (owner 2026-12-22)', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    const asked = [...manifest.querySelectorAll('uses-permission')].map((p) => p.getAttribute('android:name'));
    expect(asked).toContain('android.permission.VIBRATE');
  });

  it('stays upright on phones: the 350px layout has no landscape form', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    expect(manifest.querySelector('activity')?.getAttribute('android:screenOrientation')).toBe('portrait');
  });

  it('does not make portrait a required feature, so Play keeps tablets, PCs and XR (Play pre-review, 2026-11-24)', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    const portrait = [...manifest.querySelectorAll('uses-feature')]
      .find((feature) => feature.getAttribute('android:name') === 'android.hardware.screen.portrait');
    expect(portrait?.getAttribute('android:required')).toBe('false');
  });

  it('shares only the camera capture and battle film folders through its file provider', () => {
    const paths = new DOMParser().parseFromString(readAndroid('app/src/main/res/xml/file_paths.xml'), 'text/xml');
    expect([...paths.documentElement.children].map(node => `${node.tagName}:${node.getAttribute('path') ?? ''}`))
      .toEqual(['external-files-path:Pictures/', 'cache-path:share/']);
  });

  it('lets X read the film after its composer has closed: it sends the post in the background (seen on the S22)', () => {
    const plugin = readAndroid('app/src/main/java/space/asteraonline/app/share/AsteraSharePlugin.java');
    const granted = plugin.indexOf('grantUriPermission(X, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)');
    expect(granted).toBeGreaterThan(-1);
    expect(granted).toBeLessThan(plugin.indexOf('openX(send)'));
  });

  it('marks raid alerts in the status bar with a white-on-transparent emblem, not the full-colour icon', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    const meta = (name: string) => [...manifest.querySelectorAll('application > meta-data')]
      .find(node => node.getAttribute('android:name') === name)?.getAttribute('android:resource');
    expect(meta('com.google.firebase.messaging.default_notification_icon')).toBe('@drawable/ic_stat_astera');
    expect(meta('com.google.firebase.messaging.default_notification_color')).toBe('@color/astera_alert');
    const icon = readAndroid('app/src/main/res/drawable/ic_stat_astera.xml');
    expect(icon.match(/android:(?:fill|stroke)Color="([^"]+)"/g)?.every(colour => colour.includes('#FFFFFFFF'))).toBe(true);
    expect(readAndroid('app/src/main/res/values/colors.xml')).toContain('<color name="astera_alert">#2EE6C8</color>');
    // Android's resource compiler refuses malformed XML (a `--` inside a comment, for one) that a browser would shrug off.
    for (const resource of ['res/values/colors.xml', 'res/drawable/ic_stat_astera.xml']) {
      expect(readAndroid(`app/src/main/${resource}`).match(/<!--([\s\S]*?)-->/g)?.every(comment => !comment.slice(4, -3).includes('--')) ?? true, resource).toBe(true);
    }
  });

  it('fills launcher and splash masks with the artwork instead of shrinking an inset tile', () => {
    for (const icon of ['ic_launcher', 'ic_launcher_round']) {
      expect(readAndroid(`app/src/main/res/mipmap-anydpi-v26/${icon}.xml`)).toContain('android:drawable="@drawable/astera_icon_adaptive"');
    }
    const artwork = new DOMParser().parseFromString(readAndroid('app/src/main/res/drawable/astera_icon_adaptive.xml'), 'text/xml').documentElement;
    expect(artwork.getAttribute('android:drawable')).toBe('@drawable/astera_icon');
    const inset = artwork.getAttribute('android:inset');
    expect(inset).toMatch(/^\d+%$/);
    // The OS masks the central 72dp of a 108dp layer. The opaque, edge-filled
    // artwork must cover that viewport; its lettering is composed inside the safe area.
    const side = 108 * (1 - 2 * Number(inset?.replace('%', '')) / 100);
    expect(side).toBeGreaterThanOrEqual(72);
    expect(side).toBeLessThanOrEqual(76);
    expect(readAndroid('app/src/main/res/values/styles.xml')).toContain('<item name="windowSplashScreenAnimatedIcon">@drawable/astera_icon_adaptive</item>');
  });

  it('ships the store name and none of the Capacitor template art', () => {
    expect(readAndroid('app/src/main/res/values/strings.xml')).toContain('<string name="app_name">Astera Online</string>');
    for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      for (const orientation of ['port', 'land']) expect(existsSync(resolve('android', `app/src/main/res/drawable-${orientation}-${density}/splash.png`))).toBe(false);
      expect(existsSync(resolve('android', `app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`))).toBe(false);
    }
    expect(existsSync(resolve('android', 'app/src/main/res/drawable/splash.png'))).toBe(false);
    expect(existsSync(resolve('android', 'app/src/main/res/drawable-v24/ic_launcher_foreground.xml'))).toBe(false);
  });

  it('carries the AdMob App ID as a build placeholder and keeps Google\'s SDK from starting at launch', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    const meta = (name: string) => Array.from(manifest.getElementsByTagName('meta-data'))
      .find((node) => node.getAttribute('android:name') === name)?.getAttribute('android:value');
    expect(meta('com.google.android.gms.ads.APPLICATION_ID')).toBe('${admobAppId}');
    expect(meta('com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT')).toBe('true');
    const gradle = readAndroid('app/build.gradle');
    // Debug, local and staging builds serve Google's test ads; only a store build reads the real ID.
    expect(gradle).toContain("ca-app-pub-3940256099942544~3347511713");
    expect(gradle).toMatch(/required\('ASTERA_ADMOB_APP_ID'\)/);
  });

  it('registers the rewarded-ad bridge the web layer calls AsteraAds', () => {
    const host = readAndroid('app/src/main/java/space/asteraonline/app/debug/MainActivity.java');
    expect(host).toContain('registerPlugin(AsteraAdsPlugin.class)');
    expect(readAndroid('app/src/main/java/space/asteraonline/app/ads/AsteraAdsPlugin.java')).toContain('@CapacitorPlugin(name = "AsteraAds")');
  });

  /**
   * Meta App Events (owner 2026-12-18, K-7 revised). RevenueCat sends every Google Play purchase
   * to Meta from the server; the SDK's own purchase logging would count each one twice, so
   * automatic logging stays off and the app logs installs and launches itself. Nothing starts
   * before the Important notice is accepted.
   */
  it('keeps Meta automatic event logging off and starts the SDK only when the notice is accepted', () => {
    const manifest = new DOMParser().parseFromString(readAndroid('app/src/main/AndroidManifest.xml'), 'text/xml');
    const meta = (name: string) => [...manifest.querySelectorAll('meta-data')]
      .find((node) => node.getAttribute('android:name') === name)?.getAttribute('android:value');
    expect(meta('com.facebook.sdk.AutoLogAppEventsEnabled')).toBe('false');
    expect(meta('com.facebook.sdk.AutoInitEnabled')).toBe('false');
    expect(meta('com.facebook.sdk.AdvertiserIDCollectionEnabled')).toBe('false');
    const plugin = readAndroid('app/src/main/java/space/asteraonline/app/meta/AsteraMetaPlugin.java');
    expect(plugin).not.toContain('setAutoLogAppEventsEnabled(true)');
    expect(plugin).not.toMatch(/public void load\(\)/);
    expect(plugin).toMatch(/@PluginMethod\s+public void start\(PluginCall call\)/);
    expect(plugin).toContain('FacebookSdk.fullyInitialize()');
    expect(plugin).toContain('AppEventsLogger.activateApp(');
  });

  it('opens this app\'s own alert settings (owner 2026-12-23)', () => {
    expect(readAndroid('app/src/main/java/space/asteraonline/app/debug/MainActivity.java')).toContain('registerPlugin(AsteraSettingsPlugin.class)');
    const plugin = readAndroid('app/src/main/java/space/asteraonline/app/settings/AsteraSettingsPlugin.java');
    expect(plugin).toContain('@CapacitorPlugin(name = "AsteraSettings")');
    expect(plugin).toContain('public void openAlerts(PluginCall call)');
    expect(plugin).toContain('Settings.ACTION_APP_NOTIFICATION_SETTINGS');
    // Android 7 has no such page; the app's own page holds the switch there.
    expect(plugin).toContain('Settings.ACTION_APPLICATION_DETAILS_SETTINGS');
    // Capacitor closes the app on an error a plugin lets through; any refusal becomes the written way.
    expect(plugin).toContain('catch (RuntimeException error)');
  });

  it('takes an invite link and the code Play was opened with (owner 2026-12-23)', () => {
    const host = readAndroid('app/src/main/java/space/asteraonline/app/debug/MainActivity.java');
    expect(host).toContain('registerPlugin(AsteraInvitePlugin.class)');
    const plugin = readAndroid('app/src/main/java/space/asteraonline/app/invite/AsteraInvitePlugin.java');
    expect(plugin).toContain('@CapacitorPlugin(name = "AsteraInvite")');
    for (const method of ['installCode', 'share']) expect(plugin).toContain(`public void ${method}(PluginCall call)`);
    // Capacitor rethrows what a plugin lets out, and the app closes: a phone that refuses the share sheet is answered instead.
    expect(plugin).toMatch(/try \{\s+getActivity\(\)\.startActivity\([\s\S]*?\} catch \(RuntimeException \w+\) \{[^}]*call\.reject\(/);
    // The rest of the referrer (campaign data) never leaves the native side.
    expect(plugin).not.toMatch(/put\("(?!code")/);
    expect(readAndroid('app/build.gradle')).toContain('com.android.installreferrer:installreferrer:2.2');
    const manifest = readAndroid('app/src/main/AndroidManifest.xml');
    const link = /<intent-filter android:autoVerify="true">([\s\S]*?)<\/intent-filter>/.exec(manifest)?.[1] ?? '';
    expect(link).toContain('android.intent.action.VIEW');
    expect(link).toContain('android.intent.category.BROWSABLE');
    expect(link).toMatch(/android:scheme="https"\s+android:host="asteraonline.space"\s+android:pathPrefix="\/i\/"/);
    // Only the invite links: every other page of the site stays in the browser.
    expect(manifest.match(/<data\s/g)).toHaveLength(1);
  });

  it('asks Google\'s consent check for the notice without starting the ad SDK', () => {
    const plugin = readAndroid('app/src/main/java/space/asteraonline/app/ads/AsteraAdsPlugin.java');
    const consent = /@PluginMethod public void consent\(PluginCall call\) \{([\s\S]*?)\n {4}\}/.exec(plugin)?.[1] ?? '';
    expect(consent).not.toContain('MobileAds.initialize');
    expect(consent).not.toContain('prepared(');
    const ask = /private void askConsent\([\s\S]*?\n {4}\}/.exec(plugin)?.[0] ?? '';
    expect(ask).toContain('requestConsentInfoUpdate');
    expect(ask).not.toContain('MobileAds.initialize');
  });
});

