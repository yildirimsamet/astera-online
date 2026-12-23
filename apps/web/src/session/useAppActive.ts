import { useSyncExternalStore } from 'react';
import { isAppActive, watchAppActivity } from '../platform/activity.js';

/** Whether the player is looking: the app is in the foreground and its page is visible. */
export const useAppActive = (): boolean => useSyncExternalStore(watchAppActivity, isAppActive);
