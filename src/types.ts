export type QualityTier = "low" | "high";

export type CameraFocusSide = "front" | "left" | "right" | "back" | "top" | "hero";

export interface NameAreaInfo {
  exists: boolean;
  visible: boolean;
  opacity: number;
  width: number;
  height: number;
  depth: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  onWearerLeft: boolean;
  canvasWidth: number;
  canvasHeight: number;
}

export interface CapDebugAPI {
  ready: boolean;
  usingGLB: boolean;
  tier: QualityTier;
  triangles: number;
  drawCalls: number;
  pixelRatio: number;
  errors: string[];
  fps: number;
  hasSideName: boolean;
  currentName: string;
  nodeNames: string[];
  materialNames: string[];
  sanitize: (input: string) => string;
  setName: (value: string) => void;
  nameAlphaAt: (fx: number, fy: number) => number;
  nameAreaInfo: () => NameAreaInfo;
  brimDownward: () => boolean;
  focusSide: (side: CameraFocusSide) => void;
}

declare global {
  interface Window {
    __cap?: CapDebugAPI;
  }
}
