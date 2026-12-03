import { useTranslation } from 'react-i18next';
import { RoundButton, artIconSrc } from '../game-ui/index.js';
import { V2_ART } from '../ui/assets.js';

/**
 * THE WAY INTO THE UNIVERSE VIEW, AND OUT. Zooming out a little more opens it too; this says it is
 * there the moment the limit is reached, and is what a thumb reaches for.
 */
export function UniverseChip({ open, atLimit, available, onOpen, onClose }: {
  open: boolean;
  atLimit: boolean;
  available: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  if (!open && !(atLimit && available)) return null;
  return (
    // Among the galaxy's round keys, in their painted hand (K5); on the way back it wears the galaxy.
    <span data-universe-chip="" className="pointer-events-auto">
      <RoundButton art={open ? artIconSrc('nav-galaxy') : V2_ART.universe} label={t(open ? 'universe.back' : 'universe.open')} onPress={open ? onClose : onOpen} />
    </span>
  );
}
