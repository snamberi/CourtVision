import { pixelShape } from './pixelShapes';
import type { WardrobeRect } from './wardrobeFit';

type Point = readonly [x: number, y: number];
const SIZE = 112, PAD = 8;

/** A silhouette gathered from several shapes and lit as one volume, so overlapping pieces never leave seams. */
export class PixelMask {
  private cells = new Uint8Array(SIZE * SIZE);
  private top = SIZE; private bottom = 0; private left = SIZE; private right = 0;
  private stamp(value: number): WardrobeRect {
    return (x, y, w, h) => {
      this.left = Math.min(this.left, Math.max(0, x + PAD)); this.right = Math.max(this.right, Math.min(SIZE, x + w + PAD));
      for (let yy = Math.max(-PAD, y); yy < Math.min(SIZE - PAD, y + h); yy++) {
        this.top = Math.min(this.top, yy + PAD); this.bottom = Math.max(this.bottom, yy + PAD + 1);
        for (let xx = Math.max(-PAD, x); xx < Math.min(SIZE - PAD, x + w); xx++) this.cells[(yy + PAD) * SIZE + xx + PAD] = value;
      }
    };
  }
  shape(points: readonly Point[], kind = 1): this { pixelShape(this.stamp(kind), '', points); return this; }
  rect(x: number, y: number, w: number, h: number, kind = 1): this { this.stamp(kind)(x, y, w, h, ''); return this; }
  cut(points: readonly Point[]): this { return this.shape(points, 0); }
  at(x: number, y: number): number {
    return x < -PAD || y < -PAD || x >= SIZE - PAD || y >= SIZE - PAD ? 0 : this.cells[(y + PAD) * SIZE + x + PAD];
  }
  /** How far the silhouette runs from a cell before it ends, up to a limit. */
  reach(x: number, y: number, dx: number, dy: number, limit: number): number {
    let n = 0;
    while (n < limit && this.at(x + dx * (n + 1), y + dy * (n + 1))) n++;
    return n;
  }
  /** Visit every filled cell in rows and paint it in horizontal runs. */
  paint(rect: WardrobeRect, color: (x: number, y: number, kind: number) => string | null): void {
    for (let row = this.top; row < this.bottom; row++) {
      let start = 0, run: string | null = null;
      for (let col = this.left; col <= this.right; col++) {
        const kind = col < this.right ? this.cells[row * SIZE + col] : 0;
        const fill = kind ? color(col - PAD, row - PAD, kind) : null;
        if (fill === run) continue;
        if (run) rect(start - PAD, row - PAD, col - start, 1, run);
        start = col; run = fill;
      }
    }
  }
  get rows(): readonly [number, number] { return [this.top - PAD, this.bottom - PAD]; }
}
