import { beforeEach, describe, expect, it } from 'vitest';
import type { NotificationView } from '../src/api/schemas.js';
import i18n from '../src/i18n/index.js';
import { describeNotification, signalFamily } from '../src/lib/notifications.js';

const news = (payload: object): NotificationView => ({ id: 'n', kind: 'battle_share', payload, createdAt: new Date(), readAt: null }) as unknown as NotificationView;

describe('the notice of a shared battle', () => {
  beforeEach(async () => { await i18n.changeLanguage('en'); });
  it('says the gems are in, as a gain', () => {
    const paid = news({ paid: true, gems: 50 });
    expect(describeNotification(paid, Date.now())).toContain('+50 gems');
    expect(signalFamily(paid)).toBe('gain');
  });
  it('says why they are not, without alarm', () => {
    const lost = news({ paid: false, gems: 50 });
    expect(describeNotification(lost, Date.now())).toContain('could not find');
    expect(signalFamily(lost)).toBe('note');
  });
  it('says nothing of a notice it cannot read', () => { expect(describeNotification(news({}), Date.now())).toBeNull(); });
});
