import { Component, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import { observe } from '../lib/playerAnalytics/runtime.js';

/**
 * EVERY SCENE'S POST-PROCESSING SITS BEHIND THIS (Sentry WEB-3/WEB-8).
 *
 * `postprocessing` reads `getContextAttributes().alpha` when a composer takes the renderer or a pass,
 * and a lost context answers null. A phone can drop the context before its loss event arrives, so the
 * context itself is asked, not only the event (`gpuContext.ts`). A composer that throws anyway leaves
 * the scene drawing without its effects instead of taking the screen into the crash floor. A loss
 * unmounts the boundary, so the next live context starts with a fresh one.
 */
export function ComposerGuard({ children }: { readonly children: ReactNode }) {
  const gl = useThree(state => state.gl);
  const context = gl.getContext();
  if (context.isContextLost() || context.getContextAttributes() === null) return null;
  return <ComposerBoundary>{children}</ComposerBoundary>;
}

class ComposerBoundary extends Component<{ readonly children: ReactNode }, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    observe('client_error', { code: 'composer_failed' });
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
