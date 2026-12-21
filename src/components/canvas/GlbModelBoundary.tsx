'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
export {
  disposeClonedGlbScene,
  prepareClonedGlbScene,
} from '@/lib/gltfLoaderConfig';

export interface GlbErrorBoundaryProps {
  fallback: ReactNode;
  onError?: (error: Error) => void;
  children: ReactNode;
}

interface GlbErrorBoundaryState {
  hasError: boolean;
}

export class GlbErrorBoundary extends Component<
  GlbErrorBoundaryProps,
  GlbErrorBoundaryState
> {
  state: GlbErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GlbErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn(
      '[GlbErrorBoundary] Falling back to procedural architecture:',
      error,
      info.componentStack
    );
    this.props.onError?.(error);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}
