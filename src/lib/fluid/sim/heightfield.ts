export class ShallowHeightfield {
  readonly columns: number;
  readonly height: Float32Array;
  readonly vel: Float32Array;
  readonly foam: Float32Array;
  readonly leftDeltas: Float32Array;
  readonly rightDeltas: Float32Array;
  damping: number;
  spread: number;
  meanHeight = 0;

  constructor(columns = 256, damping = 0.986, spread = 0.24) {
    this.columns = Math.max(16, columns);
    this.height = new Float32Array(this.columns);
    this.vel = new Float32Array(this.columns);
    this.foam = new Float32Array(this.columns);
    this.leftDeltas = new Float32Array(this.columns);
    this.rightDeltas = new Float32Array(this.columns);
    this.damping = damping;
    this.spread = spread;
  }

  reset(): void {
    this.height.fill(0);
    this.vel.fill(0);
    this.foam.fill(0);
    this.meanHeight = 0;
  }

  addVolume(normX: number, volumePx: number, impactVel = 0): void {
    const col = Math.max(0, Math.min(this.columns - 1, Math.round(normX * (this.columns - 1))));
    const spreadRadius = 3;
    for (let i = -spreadRadius; i <= spreadRadius; i += 1) {
      const idx = col + i;
      if (idx < 0 || idx >= this.columns) continue;
      const w = Math.exp(-(i * i) / 4.2);
      this.height[idx] += volumePx * w * 0.34;
      this.vel[idx] += impactVel * w * 0.14;
      this.foam[idx] = Math.min(1, this.foam[idx] + Math.abs(impactVel) * 0.0022 * w);
    }
  }

  raiseUniform(deltaPx: number): void {
    for (let i = 0; i < this.columns; i += 1) {
      this.height[i] += deltaPx;
    }
  }

  step(dt: number, maxHeight: number): void {
    const n = this.columns;
    const k = 120 * dt;
    let sum = 0;

    for (let i = 0; i < n; i += 1) {
      this.foam[i] *= 0.965;
      sum += this.height[i];
    }
    const target = sum / n;
    this.meanHeight = Math.max(0, Math.min(maxHeight, target));

    for (let i = 0; i < n; i += 1) {
      const disp = this.height[i] - target;
      this.vel[i] += -k * disp;
      this.vel[i] *= this.damping;
      this.height[i] = Math.max(0, Math.min(maxHeight, this.height[i] + this.vel[i] * dt));
    }

    // Neighbor wave propagation (2 passes)
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < n; i += 1) {
        if (i > 0) {
          this.leftDeltas[i] = this.spread * (this.height[i] - this.height[i - 1]);
          this.vel[i - 1] += this.leftDeltas[i];
        }
        if (i < n - 1) {
          this.rightDeltas[i] = this.spread * (this.height[i] - this.height[i + 1]);
          this.vel[i + 1] += this.rightDeltas[i];
        }
      }
      for (let i = 0; i < n; i += 1) {
        if (i > 0) this.height[i - 1] += this.leftDeltas[i];
        if (i < n - 1) this.height[i + 1] += this.rightDeltas[i];
      }
    }
  }

  getSurfaceY(normX: number, viewportHeight: number): number {
    const col = Math.max(0, Math.min(this.columns - 1, Math.round(normX * (this.columns - 1))));
    return viewportHeight - this.height[col];
  }
}
