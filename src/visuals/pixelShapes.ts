import type { WardrobeRect } from './wardrobeFit';

type Point = readonly [x: number, y: number];

/** Fill an artist-defined contour by sampling cell centers on the sprite grid. */
export function pixelShape(rect: WardrobeRect, color: string, points: readonly Point[]) {
  const ys = points.map(point => point[1]);
  const bottom = Math.max(...ys);
  for (let y = Math.min(...ys); y < bottom; y++) {
    const crossings: number[] = [];
    const center = y + 0.5;
    let prev = points[points.length - 1];
    for (const next of points) {
      if ((prev[1] > center) !== (next[1] > center)) {
        crossings.push(prev[0] + (center - prev[1]) * (next[0] - prev[0]) / (next[1] - prev[1]));
      }
      prev = next;
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i < crossings.length; i += 2) {
      const left = Math.ceil(crossings[i] - 0.5);
      const width = Math.ceil(crossings[i + 1] - 0.5) - left;
      if (width > 0) rect(left, y, width, 1, color);
    }
  }
}
