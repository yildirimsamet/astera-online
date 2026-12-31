/**
 * REWARDED ADS: the offer card, its phases and the privacy row in Settings.
 *
 * The control says "Watch an ad" in plain words (a store policy and an honesty
 * rule): the player always knows a press opens an advert, and what it pays is
 * written before the ad, never after. Limits roll over the last hour and the last
 * 24 hours, so a closed offer always says when the next ad is free, not "tomorrow".
 */
export const ads = {
  watchFor: 'Watch an ad: {{reward}} ({{left}} left today)',
  speedupShort: '−{{minutes}} min',
  freeGems: 'Free gems',
  /** The shelf of the rewards an ad pays and its key on the HUD (owner 2026-12-31): the word "ad" stays in it. */
  shelf: 'Watch an ad, earn',
  watch: 'Watch',
  openNow: '{{count}} ready',
  /** The day's rights left, said whole and in one word after "2/3". */
  leftToday: 'Ads left today',
  leftShort: 'left',
  free: 'Free',
  collectorShort: '1 hour of output',
  /** Under the amounts on the key at a raid's end; `Robbed`: they are the larger comeback bonus (owner 2026-12-31). */
  moreLoot: 'Watch a video ad for extra loot',
  moreLootRobbed: 'Comeback bonus: watch a video ad',
  /** After the amounts, once paid: "+18,7K +12,9K deponda". */
  moreLootTaken: 'in your stores',
  /** The one window of every ad: loading, being confirmed, and what it paid (owner 2026-12-22). */
  window: {
    opening: 'Getting the ad',
    openingNote: 'This can take a few seconds.',
    cancel: 'Cancel',
    verifying: 'Confirming your reward',
    verifyingNote: 'It usually takes a few seconds. Your reward comes even if you go on playing.',
    later: 'Back to the game',
    won: 'Your reward is here',
    take: 'OK',
    shorter: 'The job now takes less time.',
    finished: 'The job is done.',
    instead: 'The first reward could no longer be paid. You got Gems instead.',
  },
  pending: 'Still being confirmed. The reward arrives once the watch is confirmed.',
  skipped: 'The ad closed before the end. No reward this time.',
  void: 'This watch did not count: {{reason}}',
  voidReason: {
    HOURLY_CAP: 'the hourly limit was already used.',
    DAILY_CAP: 'the 24-hour limit was already used.',
    PLACEMENT_DAILY_CAP: 'this reward was already used up.',
    PLACEMENT_COOLDOWN: 'this reward was still recharging.',
    MIN_GAP: 'it came too soon after the last ad.',
    CONTEXT_INVALID: 'what it was for no longer exists.',
    RETIRED: 'this reward is no longer offered.',
    UNDELIVERABLE: 'the reward could not be delivered.',
    other: 'it could not be confirmed.',
  },
  failed: {
    NO_FILL: 'No ad to show right now. Try again in a few minutes.',
    CONSENT: 'Ads need your consent. Change it in Settings, under Ad privacy.',
    UNAVAILABLE: 'This device cannot show ads.',
    NOT_READY: 'The ad was not ready. Try again.',
    FAILED: 'The ad could not open. Try again.',
  },
  privacyRow: 'Ad privacy',
  privacyOpen: 'Review your ad privacy choices',
  privacyHint: 'Google’s consent choices',
  testReward: 'A test signal (no game reward)',
  shopGemsReward: '+{{gems}} Gems',
  metaTrackingRow: 'Campaign ad ID',
  metaTrackingOn: 'On',
  metaTrackingOff: 'Off',
  notice: {
    title: "Notice",
    body: "To keep playing, accept the Terms of Service and the Privacy Policy.",
    adId: "Your device's advertising ID is used to measure the ad that brought you to the game. Turn it off with Campaign ad ID in Settings.",
    terms: "Terms of Service",
    privacy: "Privacy Policy",
    agree: "Agree",
  },
};
