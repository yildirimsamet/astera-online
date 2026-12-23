import { useEffect } from 'react';

/** Tells whoever waits for it that the opening screen is gone; false again once the view itself goes (a sign-out). */
export function useTellUncovered(covered: boolean, tell: ((uncovered: boolean) => void) | undefined): void {
  useEffect(() => {
    tell?.(!covered);
    return () => { tell?.(false); };
  }, [covered, tell]);
}
