import { Component, type ReactNode } from 'react';
import { contextLost } from '../lib/webglResilience.js';

interface Props {
  /** The scene's canvas (`gl.domElement`). */
  readonly canvas: HTMLCanvasElement;
  /** Told when the context is back, before the scene is built again (drop what belonged to the dead context). */
  readonly onRestored?: () => void;
  readonly children: ReactNode;
}

interface State {
  readonly error: Error | null;
}

/**
 * A SCENE THAT THROWS WHILE THE GPU IS GONE WAITS FOR IT (Sentry WEB-N, iOS 18.7, 2026-12-21). A building
 * type mounted in the moment the phone had taken the context but before its loss event ran; its first
 * shader compile met the dead context and the throw took the app to the crash screen. Here such a throw
 * hides the scene until the context is back, then builds it again on the new one. A throw with the GPU
 * alive is a real bug and goes on to the crash floor as before.
 */
export class GpuLossBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(): void {
    if (contextLost(this.props.canvas)) this.props.canvas.addEventListener('webglcontextrestored', this.restored, { once: true });
  }

  override componentWillUnmount(): void {
    this.props.canvas.removeEventListener('webglcontextrestored', this.restored);
  }

  private readonly restored = (): void => {
    this.props.onRestored?.();
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (contextLost(this.props.canvas)) return null;
    throw error;
  }
}
