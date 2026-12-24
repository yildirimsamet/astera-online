import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CAPSULE_TYPES, RAID_CAPSULE_KINDS, type BaseDoc, type CapsuleCounts, type CapsuleType } from '@astera/rules/base2d';
import { SectionTag, SkillPick } from '../game-ui/index.js';
import { capsuleEffect } from './armyModel.js';
import { CAPSULE_ART } from './art.js';

/** What goes along: the capsules chosen, no more than stand ready, and no empty entry. */
export function capsulesGoing(ready: CapsuleCounts, chosen: CapsuleCounts): CapsuleCounts {
  const going: CapsuleCounts = {};
  for (const c of CAPSULE_TYPES) {
    const n = Math.min(ready[c] ?? 0, chosen[c] ?? 0);
    if (n > 0) going[c] = n;
  }
  return going;
}

/** The capsules a fleet takes along: on a raid, and as copies in a friendly battle (C3). Nothing without one ready. */
export function CapsulePicks({ ready, chosen, tree, note, onChange }: {
  ready: CapsuleCounts;
  chosen: CapsuleCounts;
  tree: BaseDoc['tree'];
  note?: ReactNode;
  onChange: (capsule: CapsuleType, count: number) => void;
}) {
  const { t } = useTranslation();
  const types = CAPSULE_TYPES.filter((c) => (ready[c] ?? 0) > 0);
  const going = (c: CapsuleType) => (chosen[c] ?? 0) > 0;
  const kindsGoing = types.filter(going).length;
  if (types.length === 0) return null;
  return (
    <div className="grid gap-2">
      <SectionTag {...(types.length > RAID_CAPSULE_KINDS ? { aside: <span className="gk-num">{`${String(kindsGoing)}/${String(RAID_CAPSULE_KINDS)}`}</span> } : {})}>{t('base2.army.tabs.CAPSULES')}</SectionTag>
      {note}
      {/* Said only to who has more kinds than may go, and from the start: the rows never move under the finger. */}
      {types.length > RAID_CAPSULE_KINDS && <p className="gk-sub">{t('base2.launch.capsuleKinds', { max: RAID_CAPSULE_KINDS })}</p>}
      {/* A capsule is a power to throw in the battle, not a ship (owner 2026-12-18): its orb, what it does, how many. */}
      <div className="grid gap-1.5">
        {types.map((c) => (
          <SkillPick key={c} data-capsule={c} name={t(`base2.capsules.items.${c}.name`)} effect={capsuleEffect(t, c, tree)}
            art={CAPSULE_ART[c].art} accent={CAPSULE_ART[c].color}
            have={ready[c] ?? 0} most={kindsGoing >= RAID_CAPSULE_KINDS && !going(c) ? 0 : ready[c] ?? 0} chosen={Math.min(ready[c] ?? 0, chosen[c] ?? 0)}
            onChange={(n) => { onChange(c, n); }} />
        ))}
      </div>
    </div>
  );
}
