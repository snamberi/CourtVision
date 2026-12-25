/*
 * Opens gzip data without the browser's DecompressionStream, which phones older than iOS 16.4 don't have. Slower than
 * the built-in one, and loaded only where that is missing (packSnapshot.ts), so an old phone can still read a
 * compressed cloud save. Follows RFC 1951 and 1952.
 */
type Huffman = { counts: Uint16Array; symbols: Uint16Array };

function huffman(lengths: ArrayLike<number>): Huffman {
  const counts = new Uint16Array(16), offsets = new Uint16Array(16), symbols = new Uint16Array(lengths.length);
  for (let i = 0; i < lengths.length; i++) counts[lengths[i]]++;
  counts[0] = 0;
  for (let i = 1; i < 16; i++) offsets[i] = offsets[i - 1] + counts[i - 1];
  for (let i = 0; i < lengths.length; i++) if (lengths[i]) symbols[offsets[lengths[i]]++] = i;
  return { counts, symbols };
}

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const FIXED_LENGTHS = huffman(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
const FIXED_DISTANCES = huffman(new Array<number>(30).fill(5));

export function gunzip(src: Uint8Array): Uint8Array {
  const bad = (): never => { throw new Error('Compressed data is damaged.'); };
  if (src.length < 18 || src[0] !== 0x1f || src[1] !== 0x8b || src[2] !== 8) bad();
  const flags = src[3];
  let pos = 10;
  if (flags & 4) pos += 2 + src[pos] + (src[pos + 1] << 8);
  if (flags & 8) while (src[pos++]) { /* file name */ }
  if (flags & 16) while (src[pos++]) { /* comment */ }
  if (flags & 2) pos += 2;
  // The last four bytes hold the unpacked size.
  const end = src.length - 8, size = (src[end + 4] | (src[end + 5] << 8) | (src[end + 6] << 16) | (src[end + 7] << 24)) >>> 0;
  if (size > 256 * 1024 * 1024) bad();
  const out = new Uint8Array(size);
  let at = 0, held = 0, count = 0;
  const bits = (n: number): number => {
    while (count < n) { if (pos >= end) bad(); held |= src[pos++] << count; count += 8; }
    const v = held & ((1 << n) - 1);
    held >>>= n; count -= n;
    return v;
  };
  const symbol = (h: Huffman): number => {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len < 16; len++) {
      code |= bits(1);
      const n = h.counts[len];
      if (code - n < first) return h.symbols[index + (code - first)];
      index += n; first = (first + n) << 1; code <<= 1;
    }
    return bad();
  };
  for (let last = 0; !last;) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      held = 0; count = 0;
      const n = src[pos] | (src[pos + 1] << 8);
      pos += 4;
      if (pos + n > end || at + n > size) bad();
      out.set(src.subarray(pos, pos + n), at);
      pos += n; at += n;
      continue;
    }
    if (type === 3) bad();
    let lengths = FIXED_LENGTHS, distances = FIXED_DISTANCES;
    if (type === 2) {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, codes = new Uint8Array(19), all = new Uint8Array(nl + nd);
      for (let i = 0; i < nc; i++) codes[CODE_ORDER[i]] = bits(3);
      const h = huffman(codes);
      for (let i = 0; i < nl + nd;) {
        const s = symbol(h);
        if (s < 16) { all[i++] = s; continue; }
        const value = s === 16 ? all[i - 1] : 0;
        let repeat = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
        if (i + repeat > nl + nd) bad();
        while (repeat--) all[i++] = value;
      }
      lengths = huffman(all.subarray(0, nl)); distances = huffman(all.subarray(nl));
    }
    for (;;) {
      const s = symbol(lengths);
      if (s === 256) break;
      if (s < 256) { if (at >= size) bad(); out[at++] = s; continue; }
      if (s > 285) bad();
      const n = LENGTH_BASE[s - 257] + bits(LENGTH_BITS[s - 257]), d = symbol(distances);
      const back = DIST_BASE[d] + bits(DIST_BITS[d]);
      if (back > at || at + n > size) bad();
      for (let i = 0; i < n; i++, at++) out[at] = out[at - back];
    }
  }
  if (at !== size) bad();
  return out;
}
