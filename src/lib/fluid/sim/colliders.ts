export interface RectInput {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  isNavbar?: boolean;
  lip?: 'top' | 'left' | 'right';
}

export interface SolidBoxCollider {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface BasinCollider {
  id: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  isNavbar: boolean;
  lip: 'top' | 'left' | 'right';
  wallThickness: number;
  floorBox: SolidBoxCollider;
  leftWallBox: SolidBoxCollider;
  rightWallBox: SolidBoxCollider;
  fillLevel: number;
}

export interface ColliderWorld {
  width: number;
  height: number;
  basins: BasinCollider[];
  obstacles: SolidBoxCollider[];
}

export function buildCollidersFromRects(
  basinRects: RectInput[],
  obstacleRects: RectInput[],
  width: number,
  height: number,
): ColliderWorld {
  const wallThickness = 6;
  const basins: BasinCollider[] = basinRects
    .filter((r) => r.width >= 20 && r.height >= 16)
    .map((r, idx) => {
      const top = Math.max(0, r.top);
      const bottom = Math.min(height, r.bottom);
      const left = Math.max(0, r.left);
      const right = Math.min(width, r.right);
      const lip = r.lip ?? 'top';
      return {
        id: idx + 1,
        left,
        top,
        right,
        bottom,
        width: Math.max(20, right - left),
        height: Math.max(16, bottom - top),
        isNavbar: Boolean(r.isNavbar),
        lip,
        wallThickness,
        floorBox: {
          left,
          top: bottom - wallThickness,
          right,
          bottom,
        },
        leftWallBox: {
          left,
          top: lip === 'left' ? top + 12 : top,
          right: left + wallThickness,
          bottom,
        },
        rightWallBox: {
          left: right - wallThickness,
          top: lip === 'right' ? top + 12 : top,
          right,
          bottom,
        },
        fillLevel: 0,
      };
    })
    .sort((a, b) => b.bottom - a.bottom);

  const obstacles: SolidBoxCollider[] = obstacleRects
    .filter((r) => r.width >= 8 && r.height >= 8)
    .map((r) => ({
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
    }));

  return { width, height, basins, obstacles };
}

export function buildCollidersFromDOM(vw: number, vh: number): ColliderWorld {
  if (typeof document === 'undefined') {
    return { width: vw, height: vh, basins: [], obstacles: [] };
  }

  const basinEls = Array.from(document.querySelectorAll<HTMLElement>('[data-basin]'));
  const obstacleEls = Array.from(document.querySelectorAll<HTMLElement>('[data-obstacle]'));

  const basinRects: RectInput[] = basinEls.map((el) => {
    const r = el.getBoundingClientRect();
    const lipAttr = el.getAttribute('data-basin-lip');
    const lip =
      lipAttr === 'left' || lipAttr === 'right' || lipAttr === 'top' ? lipAttr : 'top';
    const isNavbar = el.hasAttribute('data-hero-header') || el.hasAttribute('data-fluid-navbar');
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      isNavbar,
      lip,
    };
  });

  const obstacleRects: RectInput[] = obstacleEls.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  });

  return buildCollidersFromRects(basinRects, obstacleRects, vw, vh);
}
