'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import * as THREE from 'three';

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

function isEmissiveMaterial(material: THREE.Material): boolean {
  return material.name === 'mat_cove_emissive';
}

export function prepareClonedGlbScene(source: THREE.Object3D): THREE.Object3D {
  const cloned = source.clone(true);

  cloned.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }

    node.geometry = node.geometry.clone();

    if (Array.isArray(node.material)) {
      node.material = node.material.map((mat) => mat.clone());
    } else if (node.material) {
      node.material = node.material.clone();
    }

    const materialList = Array.isArray(node.material)
      ? node.material
      : node.material
        ? [node.material]
        : [];
    const isEmissive =
      node.name.includes('Emissive') || materialList.some(isEmissiveMaterial);

    node.castShadow = !isEmissive;
    node.receiveShadow = !isEmissive;
  });

  return cloned;
}

export function disposeClonedGlbScene(cloned: THREE.Object3D): void {
  cloned.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }
    node.geometry?.dispose();
    if (Array.isArray(node.material)) {
      for (const mat of node.material) {
        mat.dispose();
      }
    } else {
      node.material?.dispose();
    }
  });
}
