/**
 * REWARDED ADS: the offer card, its phases and the privacy row in Settings.
 *
 * The control says "Watch an ad" in plain words (a store policy and an honesty
 * rule): the player always knows a press opens an advert, and what it pays is
 * written before the ad, never after. Limits roll over the last hour and the last
 * 24 hours, so a closed offer always says when the next ad is free, not "tomorrow".
 */
export const ads = {
  watch: 'Watch an ad',
  watchFor: 'Watch an ad: {{reward}} ({{left}} left today)',
  speedupShort: '−{{minutes}} min',
  freeGems: 'Free gems',
  free: 'Free',
  collectorShort: '1 hour of output',
  comebackWhy: 'Comeback bonus: in the last 24 h you lost more than you won.',
  comebackShort: '+25% loot',
  rewardLabel: 'Reward',
  rightsHour: 'This hour {{hour}}/{{perHour}}',
  rightsDay: 'Today {{day}}/{{perDay}}',
  rightsLabel: 'Ads left: {{hour}} of {{perHour}} this hour, {{day}} of {{perDay}} in 24 hours',
  blocked: {
    HOURLY_CAP: 'Hourly ads used · next in {{time}}',
    DAILY_CAP: '24-hour ads used · next in {{time}}',
    PLACEMENT_DAILY_CAP: 'Reward used up · next in {{time}}',
    PLACEMENT_COOLDOWN: 'Recharging · ready in {{time}}',
    MIN_GAP: 'Next ad in {{time}}',
  },
  phase: {
    opening: 'Getting the ad ready…',
    showing: 'Ad playing…',
    verifying: 'Confirming the watch…',
  },
  granted: 'Reward received: {{reward}}',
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
  testTitle: 'Test broadcast',
  testReward: 'A test signal (no game reward)',
  shopGemsTitle: 'Free daily gems',
  shopGemsReward: '+5 Gems',
  queueSpeedupTitle: 'Speed up work',
  queueSpeedupReward: '-30 min (or +5 Gems if finished)',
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
