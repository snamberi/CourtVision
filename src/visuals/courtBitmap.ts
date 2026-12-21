import { paintPoseBitmap, SPRITE_H, SPRITE_W, type ActionLook, type CourtView, type Pose } from './actionSprites';
import { paintChibiBitmap, CHIBI_H, CHIBI_W } from './chibiSprite';
import { chibiView } from './courtPresentation';

// Write a whole opaque pixel in one store. The bytes in ImageData are
// always R,G,B,A, even on a machine whose native integers are big-endian.
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const palette = new Map<string, number>();
function pack(hex: string) {
  const found = palette.get(hex);
  if (found !== undefined) return found;
  const rgb = parseInt(hex.slice(1), 16);
  const word = littleEndian
    ? 0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16)
    : (rgb << 8) | 255;
  if (palette.size >= 1024) palette.clear();
  palette.set(hex, word);
  return word;
}

// Both styles together use at most 7.8 MiB of RGBA pixels plus one upload
// buffer per size. Recycle the least recently drawn surface on a miss.
function surfaces(width: number, height: number) {
  const frames = new Map<string, CanvasRenderingContext2D>();
  let image: ImageData, pixels: Uint32Array;
  return (key: string, paint: (pixels: Uint32Array) => void) => {
    let ctx = frames.get(key);
    if (ctx) {
      frames.delete(key);
    } else {
      if (frames.size >= 64) {
        const oldest = frames.keys().next().value!;
        ctx = frames.get(oldest)!;
        frames.delete(oldest);
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        ctx = canvas.getContext('2d')!;
        if (!image) {
          image = ctx.createImageData(width, height);
          pixels = new Uint32Array(image.data.buffer);
        }
      }
      paint(pixels);
      ctx.putImageData(image, 0, 0);
    }
    frames.set(key, ctx);
    return ctx.canvas;
  };
}

const nativeFrames = surfaces(SPRITE_W, SPRITE_H);
const chibiFrames = surfaces(CHIBI_W, CHIBI_H);

/** Draw this surface immediately. The padded origin is identical to the
 * existing SVG pose. A later frame may reuse it after cache eviction. */
export function athleteBitmap(frameId: string, pose: Pose, look: ActionLook, facing: number,
  view: CourtView, chibi: boolean, contact?: { x: number; y: number; both?: boolean }): HTMLCanvasElement {
  const key = `${frameId}|${facing < 0 ? 'L' : 'R'}|${view}|${JSON.stringify(look)}`;
  if (!chibi) {
    return nativeFrames(key, pixels => paintPoseBitmap(pose, look, facing, view, pixels, pack));
  }
  const target = contact && { x: contact.x, y: contact.y, both: !!contact.both };
  const reach = target ? `${target.x},${target.y},${target.both}` : '';
  return chibiFrames(key + '|' + reach, pixels =>
    paintChibiBitmap(pose, look, chibiView(view), facing, target, pixels, pack));
}
