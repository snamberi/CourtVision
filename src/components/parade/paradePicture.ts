import { PARADE_H, PARADE_W } from './ParadeScene';

/** The drawing as a PNG, twice its own size. Everything it needs is inside it, so nothing is fetched. */
export async function paradePicture(svg: SVGSVGElement): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Could not draw the parade.')); i.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = PARADE_W * 2; canvas.height = PARADE_H * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas here.');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, fail) => canvas.toBlob(b => (b ? ok(b) : fail(new Error('Could not make the picture.'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
