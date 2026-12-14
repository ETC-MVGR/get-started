import { FLUID_CONFIG, LAYER_BACK, LAYER_FRONT } from '../config';
import type { BasinCollider, ColliderWorld, SolidBoxCollider } from './colliders';
import { ShallowHeightfield } from './heightfield';
import { SpatialHashGrid } from './spatialHash';

export function shouldFlipFrontToBack(
  px: number,
  py: number,
  vx: number,
  basin: Pick<BasinCollider, 'left' | 'right' | 'top' | 'wallThickness' | 'lip'>,
): boolean {
  const overTopLip = py <= basin.top + 8;
  const nearLeftRim = px <= basin.left + basin.wallThickness + 10 && vx < 0;
  const nearRightRim = px >= basin.right - basin.wallThickness - 10 && vx > 0;
  const pastLeft = px < basin.left - 1;
  const pastRight = px > basin.right + 1;
  if (basin.lip === 'left' && px <= basin.left + basin.wallThickness + 12 && py <= basin.top + 18) {
    return true;
  }
  if (basin.lip === 'right' && px >= basin.right - basin.wallThickness - 12 && py <= basin.top + 18) {
    return true;
  }
  return (overTopLip && (nearLeftRim || nearRightRim)) || pastLeft || pastRight;
}

export class PBFSimulation {
  readonly maxParticles: number;
  count = 0;

  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly lambda: Float32Array;
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  readonly density: Float32Array;
  readonly curl: Float32Array;
  readonly layer: Uint8Array;
  readonly basinId: Uint16Array;

  readonly grid: SpatialHashGrid;
  readonly heightfield: ShallowHeightfield;

  private readonly h: number;
  private readonly h2: number;
  private readonly poly6Coeff: number;
  private readonly spikyGradCoeff: number;
  private readonly corrDenominator: number;

  substeps = FLUID_CONFIG.substeps;
  iterations = FLUID_CONFIG.iterations;
  viscosityScale = 1;
  gravityScale = 1;

  constructor(maxParticles = FLUID_CONFIG.desktopParticles, width = 1280, height = 800) {
    this.maxParticles = maxParticles;
    this.x = new Float32Array(maxParticles);
    this.y = new Float32Array(maxParticles);
    this.px = new Float32Array(maxParticles);
    this.py = new Float32Array(maxParticles);
    this.vx = new Float32Array(maxParticles);
    this.vy = new Float32Array(maxParticles);
    this.lambda = new Float32Array(maxParticles);
    this.dx = new Float32Array(maxParticles);
    this.dy = new Float32Array(maxParticles);
    this.density = new Float32Array(maxParticles);
    this.curl = new Float32Array(maxParticles);
    this.layer = new Uint8Array(maxParticles);
    this.basinId = new Uint16Array(maxParticles);

    this.h = FLUID_CONFIG.smoothingRadius;
    this.h2 = this.h * this.h;
    this.poly6Coeff = 4 / (Math.PI * Math.pow(this.h, 8));
    this.spikyGradCoeff = -10 / (Math.PI * Math.pow(this.h, 5));

    const q = FLUID_CONFIG.sCorrQRatio * this.h;
    const diffQ = this.h2 - q * q;
    this.corrDenominator = this.poly6Coeff * diffQ * diffQ * diffQ;

    this.grid = new SpatialHashGrid(maxParticles, width, height, this.h);
    this.heightfield = new ShallowHeightfield(
      FLUID_CONFIG.heightfieldColumns,
      FLUID_CONFIG.heightfieldDamping,
      FLUID_CONFIG.heightfieldSpread,
    );
  }

  reset(): void {
    this.count = 0;
    this.viscosityScale = 1;
    this.gravityScale = 1;
    this.heightfield.reset();
  }

  spawnParticle(
    px: number,
    py: number,
    vx: number,
    vy: number,
    layer: number,
    basinId = 0,
  ): boolean {
    if (this.count >= this.maxParticles) return false;
    const i = this.count++;
    this.x[i] = px;
    this.y[i] = py;
    this.px[i] = px;
    this.py[i] = py;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.lambda[i] = 0;
    this.dx[i] = 0;
    this.dy[i] = 0;
    this.density[i] = FLUID_CONFIG.restDensity;
    this.curl[i] = 0;
    this.layer[i] = layer;
    this.basinId[i] = basinId;
    return true;
  }

  private removeParticleAt(i: number): void {
    const last = this.count - 1;
    if (i !== last) {
      this.x[i] = this.x[last];
      this.y[i] = this.y[last];
      this.px[i] = this.px[last];
      this.py[i] = this.py[last];
      this.vx[i] = this.vx[last];
      this.vy[i] = this.vy[last];
      this.lambda[i] = this.lambda[last];
      this.density[i] = this.density[last];
      this.layer[i] = this.layer[last];
      this.basinId[i] = this.basinId[last];
    }
    this.count -= 1;
  }

  private projectSolidBox(i: number, box: SolidBoxCollider, radius: number): void {
    const x = this.px[i];
    const y = this.py[i];
    if (
      x + radius <= box.left ||
      x - radius >= box.right ||
      y + radius <= box.top ||
      y - radius >= box.bottom
    ) {
      return;
    }

    const penLeft = x + radius - box.left;
    const penRight = box.right - (x - radius);
    const penTop = y + radius - box.top;
    const penBottom = box.bottom - (y - radius);

    const minPen = Math.min(penLeft, penRight, penTop, penBottom);
    if (minPen === penTop) {
      this.py[i] = box.top - radius;
      this.vx[i] *= 0.94;
      if (this.vy[i] > 0) this.vy[i] *= -0.1;
    } else if (minPen === penBottom) {
      this.py[i] = box.bottom + radius;
      if (this.vy[i] < 0) this.vy[i] *= -0.1;
    } else if (minPen === penLeft) {
      this.px[i] = box.left - radius;
      if (this.vx[i] > 0) this.vx[i] *= -0.1;
    } else {
      this.px[i] = box.right + radius;
      if (this.vx[i] < 0) this.vx[i] *= -0.1;
    }
  }

  private resolveCollisions(world: ColliderWorld): void {
    const r = 3.5;
    const w = world.width;
    const h = world.height;

    for (let i = 0; i < this.count; i += 1) {
      const layer = this.layer[i];
      if (layer === LAYER_FRONT) {
        const bid = this.basinId[i];
        if (bid > 0) {
          for (let b = 0; b < world.basins.length; b += 1) {
            const basin = world.basins[b];
            if (basin.id === bid) {
              this.projectSolidBox(i, basin.floorBox, r);
              this.projectSolidBox(i, basin.leftWallBox, r);
              this.projectSolidBox(i, basin.rightWallBox, r);
              break;
            }
          }
        }
        for (let o = 0; o < world.obstacles.length; o += 1) {
          this.projectSolidBox(i, world.obstacles[o], r);
        }
      }

      // Viewport boundary walls
      if (this.px[i] < r) {
        this.px[i] = r;
        if (this.vx[i] < 0) this.vx[i] *= -0.1;
      } else if (this.px[i] > w - r) {
        this.px[i] = w - r;
        if (this.vx[i] > 0) this.vx[i] *= -0.1;
      }
      if (this.py[i] < r) {
        this.py[i] = r;
        if (this.vy[i] < 0) this.vy[i] *= -0.1;
      } else if (this.py[i] > h - r) {
        this.py[i] = h - r;
        if (this.vy[i] > 0) this.vy[i] *= -0.1;
      }
    }
  }

  step(world: ColliderWorld, dt = FLUID_CONFIG.dt): void {
    if (world.width <= 0 || world.height <= 0) return;

    this.grid.resize(world.width, world.height, this.h);
    const subDt = dt / Math.max(1, this.substeps);
    const maxV = FLUID_CONFIG.maxVelocity;
    const maxV2 = maxV * maxV;
    const invRest = 1 / FLUID_CONFIG.restDensity;
    const xsph = Math.min(0.18, FLUID_CONFIG.xsphViscosity * this.viscosityScale);

    for (let stepIdx = 0; stepIdx < this.substeps; stepIdx += 1) {
      // 1. Predict positions with gravity & velocity clamp
      for (let i = 0; i < this.count; i += 1) {
        this.vy[i] += FLUID_CONFIG.gravity * this.gravityScale * subDt;
        const v2 = this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i];
        if (v2 > maxV2) {
          const s = maxV / Math.sqrt(v2);
          this.vx[i] *= s;
          this.vy[i] *= s;
        }
        this.px[i] = this.x[i] + this.vx[i] * subDt;
        this.py[i] = this.y[i] + this.vy[i] * subDt;
      }

      // 2. Build spatial hash on predicted positions
      this.grid.build(this.px, this.py, this.count);

      const cols = this.grid.cols;
      const rows = this.grid.rows;
      const invCell = this.grid.invCellSize;

      // 3. Density & Lambda iterations
      for (let iter = 0; iter < this.iterations; iter += 1) {
        for (let i = 0; i < this.count; i += 1) {
          const xi = this.px[i];
          const yi = this.py[i];
          const li = this.layer[i];
          const cx = Math.max(0, Math.min(cols - 1, (xi * invCell) | 0));
          const cy = Math.max(0, Math.min(rows - 1, (yi * invCell) | 0));

          let rho = 0;
          let gradSum2 = 0;
          let gradIx = 0;
          let gradIy = 0;

          for (let oy = -1; oy <= 1; oy += 1) {
            const ny = cy + oy;
            if (ny < 0 || ny >= rows) continue;
            for (let ox = -1; ox <= 1; ox += 1) {
              const nx = cx + ox;
              if (nx < 0 || nx >= cols) continue;
              let j = this.grid.head[ny * cols + nx];
              while (j !== -1) {
                if (this.layer[j] === li) {
                  const rx = xi - this.px[j];
                  const ry = yi - this.py[j];
                  const r2 = rx * rx + ry * ry;
                  if (r2 < this.h2) {
                    const diff = this.h2 - r2;
                    rho += this.poly6Coeff * diff * diff * diff;
                    if (j !== i && r2 > 1e-6) {
                      const rLen = Math.sqrt(r2);
                      const hr = this.h - rLen;
                      const gMag = this.spikyGradCoeff * hr * hr * invRest;
                      const gx = gMag * (rx / rLen);
                      const gy = gMag * (ry / rLen);
                      gradSum2 += gx * gx + gy * gy;
                      gradIx += gx;
                      gradIy += gy;
                    }
                  }
                }
                j = this.grid.next[j];
              }
            }
          }

          this.density[i] = rho;
          const C = Math.max(0, rho * invRest - 1);
          gradSum2 += gradIx * gradIx + gradIy * gradIy;
          this.lambda[i] = -C / (gradSum2 + FLUID_CONFIG.epsilon);
        }

        // Compute deltaP with artificial pressure s_corr
        for (let i = 0; i < this.count; i += 1) {
          const xi = this.px[i];
          const yi = this.py[i];
          const li = this.layer[i];
          const lamI = this.lambda[i];
          const cx = Math.max(0, Math.min(cols - 1, (xi * invCell) | 0));
          const cy = Math.max(0, Math.min(rows - 1, (yi * invCell) | 0));

          let dpx = 0;
          let dpy = 0;

          for (let oy = -1; oy <= 1; oy += 1) {
            const ny = cy + oy;
            if (ny < 0 || ny >= rows) continue;
            for (let ox = -1; ox <= 1; ox += 1) {
              const nx = cx + ox;
              if (nx < 0 || nx >= cols) continue;
              let j = this.grid.head[ny * cols + nx];
              while (j !== -1) {
                if (j !== i && this.layer[j] === li) {
                  const rx = xi - this.px[j];
                  const ry = yi - this.py[j];
                  const r2 = rx * rx + ry * ry;
                  if (r2 < this.h2 && r2 > 1e-6) {
                    const rLen = Math.sqrt(r2);
                    const hr = this.h - rLen;
                    const diff = this.h2 - r2;
                    const w = this.poly6Coeff * diff * diff * diff;
                    const ratio = w / this.corrDenominator;
                    const sCorr = -FLUID_CONFIG.sCorrK * ratio * ratio * ratio * ratio;
                    const gMag = this.spikyGradCoeff * hr * hr;
                    const factor = (lamI + this.lambda[j] + sCorr) * invRest * gMag;
                    dpx += factor * (rx / rLen);
                    dpy += factor * (ry / rLen);
                  }
                }
                j = this.grid.next[j];
              }
            }
          }

          this.dx[i] = dpx;
          this.dy[i] = dpy;
        }

        for (let i = 0; i < this.count; i += 1) {
          this.px[i] += this.dx[i];
          this.py[i] += this.dy[i];
        }

        this.resolveCollisions(world);
      }

      // 4. Update velocities, apply XSPH viscosity & commit positions
      for (let i = 0; i < this.count; i += 1) {
        let nvx = (this.px[i] - this.x[i]) / subDt;
        let nvy = (this.py[i] - this.y[i]) / subDt;

        const v2 = nvx * nvx + nvy * nvy;
        if (v2 > maxV2) {
          const s = maxV / Math.sqrt(v2);
          nvx *= s;
          nvy *= s;
        }
        this.vx[i] = nvx;
        this.vy[i] = nvy;
      }

      // XSPH viscosity pass
      for (let i = 0; i < this.count; i += 1) {
        const xi = this.px[i];
        const yi = this.py[i];
        const li = this.layer[i];
        const cx = Math.max(0, Math.min(cols - 1, (xi * invCell) | 0));
        const cy = Math.max(0, Math.min(rows - 1, (yi * invCell) | 0));

        let dvx = 0;
        let dvy = 0;

        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = cy + oy;
          if (ny < 0 || ny >= rows) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = cx + ox;
            if (nx < 0 || nx >= cols) continue;
            let j = this.grid.head[ny * cols + nx];
            while (j !== -1) {
              if (j !== i && this.layer[j] === li) {
                const rx = xi - this.px[j];
                const ry = yi - this.py[j];
                const r2 = rx * rx + ry * ry;
                if (r2 < this.h2) {
                  const diff = this.h2 - r2;
                  const w = this.poly6Coeff * diff * diff * diff;
                  dvx += (this.vx[j] - this.vx[i]) * w;
                  dvy += (this.vy[j] - this.vy[i]) * w;
                }
              }
              j = this.grid.next[j];
            }
          }
        }

        this.vx[i] += xsph * dvx * 1600;
        this.vy[i] += xsph * dvy * 1600;
        this.x[i] = this.px[i];
        this.y[i] = this.py[i];
      }

      // 5. Z-axis layer flip (FRONT -> BACK over rim) + BACK -> Heightfield absorption
      for (let i = this.count - 1; i >= 0; i -= 1) {
        if (this.layer[i] === LAYER_FRONT) {
          const bid = this.basinId[i];
          if (bid > 0) {
            for (let b = 0; b < world.basins.length; b += 1) {
              const basin = world.basins[b];
              if (basin.id === bid && basin.isNavbar) {
                if (shouldFlipFrontToBack(this.x[i], this.y[i], this.vx[i], basin)) {
                  this.layer[i] = LAYER_BACK;
                  this.basinId[i] = 0;
                  this.vy[i] = Math.max(this.vy[i], 90);
                }
                break;
              }
            }
          }
        } else {
          // BACK particle hitting the ground heightfield converts into shallow water volume
          const normX = this.x[i] / Math.max(1, world.width);
          const surfY = this.heightfield.getSurfaceY(normX, world.height);
          if (this.y[i] >= surfY - 4) {
            this.heightfield.addVolume(normX, 1.35, this.vy[i]);
            this.removeParticleAt(i);
          }
        }
      }
    }

    // Step 1D Shallow Water Heightfield
    this.heightfield.step(dt, world.height + 40);
  }
}
