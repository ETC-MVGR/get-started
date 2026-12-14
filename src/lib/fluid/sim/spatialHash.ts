export function computeGridCell(
  px: number,
  py: number,
  invCellSize: number,
  cols: number,
  rows: number,
): number {
  const cx = Math.max(0, Math.min(cols - 1, (px * invCellSize) | 0));
  const cy = Math.max(0, Math.min(rows - 1, (py * invCellSize) | 0));
  return cy * cols + cx;
}

export class SpatialHashGrid {
  cols = 1;
  rows = 1;
  invCellSize = 1 / 22;
  head: Int32Array;
  next: Int32Array;

  constructor(maxParticles: number, initialWidth = 1280, initialHeight = 800, cellSize = 22) {
    this.invCellSize = 1 / Math.max(4, cellSize);
    this.cols = Math.max(1, Math.ceil(initialWidth * this.invCellSize));
    this.rows = Math.max(1, Math.ceil(initialHeight * this.invCellSize));
    this.head = new Int32Array(this.cols * this.rows);
    this.head.fill(-1);
    this.next = new Int32Array(maxParticles);
    this.next.fill(-1);
  }

  resize(width: number, height: number, cellSize: number): void {
    this.invCellSize = 1 / Math.max(4, cellSize);
    const nextCols = Math.max(1, Math.ceil(Math.max(1, width) * this.invCellSize));
    const nextRows = Math.max(1, Math.ceil(Math.max(1, height) * this.invCellSize));
    const needed = nextCols * nextRows;
    this.cols = nextCols;
    this.rows = nextRows;
    if (this.head.length < needed) {
      this.head = new Int32Array(needed);
    }
    this.head.fill(-1, 0, needed);
  }

  build(x: Float32Array, y: Float32Array, count: number): void {
    const totalCells = this.cols * this.rows;
    this.head.fill(-1, 0, totalCells);
    for (let i = 0; i < count; i += 1) {
      const cell = computeGridCell(x[i], y[i], this.invCellSize, this.cols, this.rows);
      this.next[i] = this.head[cell];
      this.head[cell] = i;
    }
  }
}
