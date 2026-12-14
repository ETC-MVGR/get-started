export interface FluidConfig {
  dt: number;
  substeps: number;
  iterations: number;
  maxVelocity: number;
  smoothingRadius: number;
  restDensity: number;
  epsilon: number;
  sCorrK: number;
  sCorrN: number;
  sCorrQRatio: number;
  xsphViscosity: number;
  vorticityEps: number;
  gravity: number;
  desktopParticles: number;
  mobileParticles: number;
  adaptiveFrameMs: number;
  adaptiveWindow: number;
  heightfieldColumns: number;
  heightfieldDamping: number;
  heightfieldSpread: number;
  defaultDurationMs: number;
  navigateAtProgress: number;
  colors: {
    thin: string;
    mid: string;
    deep: string;
    foam: string;
  };
}

export const FLUID_CONFIG: FluidConfig = {
  dt: 1 / 60,
  substeps: 3,
  iterations: 2,
  maxVelocity: 980,
  smoothingRadius: 22,
  restDensity: 0.0042,
  epsilon: 140,
  sCorrK: 0.0008,
  sCorrN: 4,
  sCorrQRatio: 0.25,
  xsphViscosity: 0.014,
  vorticityEps: 0.16,
  gravity: 1420,
  desktopParticles: 4500,
  mobileParticles: 1500,
  adaptiveFrameMs: 20,
  adaptiveWindow: 30,
  heightfieldColumns: 256,
  heightfieldDamping: 0.986,
  heightfieldSpread: 0.24,
  defaultDurationMs: 6000,
  navigateAtProgress: 0.7,
  colors: {
    thin: '#B388FF',
    mid: '#4A148C',
    deep: '#1A0B3D',
    foam: '#F3E8FF',
  },
};

export const LAYER_FRONT = 0;
export const LAYER_BACK = 1;
