import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { timedRefusal } from '../i18n/errors.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { useToast } from '../ui/Toast.js';
import { refusalKey } from './names.js';
import type { Refusal } from './useBaseCommand.js';

/** A refused order, said as a notice over whatever screen is open. */
export function useSayRefusal(): (r: Refusal) => void {
  const say = useToast();
  const { t } = useTranslation();
  return useCallback((r: Refusal) => {
    playSound('refuse');
    haptic('warn');
    say(timedRefusal(r.code, r.params) ?? t(`base2.refuse.${refusalKey(r.code)}`, { km: r.params?.km ?? '' }), 'warn');
  }, [say, t]);
}
