import { constants, gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gunzip } from '../storage/inflate';
import { packJson, unpackJson } from '../storage/packSnapshot';

const bytes = (b: Uint8Array) => new Uint8Array(b);
let seed = 7;
const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2 ** 32; };

afterEach(() => vi.unstubAllGlobals());

describe('opening gzip data on an old phone', () => {
  it('gives back exactly what was packed, for every way gzip can pack it', () => {
    const inputs = [new Uint8Array(0), new Uint8Array([7]), Uint8Array.from({ length: 70_000 }, () => random() * 256), new Uint8Array(200_000).fill(65),
      new TextEncoder().encode(JSON.stringify(Array.from({ length: 4_000 }, (_, i) => ({ id: `p${i}`, name: `Žan Šarić ${i % 37}`, ovr: Math.floor(random() * 99) }))))];
    for (const input of inputs) for (const level of [0, 1, 6, 9]) for (const strategy of [constants.Z_DEFAULT_STRATEGY, constants.Z_FIXED, constants.Z_HUFFMAN_ONLY]) {
      const out = gunzip(bytes(gzipSync(input, { level, strategy })));
      expect(out.length).toBe(input.length);
      expect(Buffer.compare(out, input)).toBe(0);
    }
  });
  it('refuses damaged data instead of returning part of it', () => {
    const packed = bytes(gzipSync('x'.repeat(5_000) + JSON.stringify([...Array(500).keys()])));
    expect(() => gunzip(packed.subarray(0, packed.length - 40))).toThrow();
    expect(() => gunzip(new Uint8Array([0x1f, 0x8b, 9]))).toThrow();
  });
  it('is what unpacking falls back to without DecompressionStream', async () => {
    const save = { careers: Array.from({ length: 200 }, (_, n) => ({ id: `c${n}`, note: 'é'.repeat(n) })) };
    const packed = await packJson(save);
    expect(packed[0]).toBe(0x1f);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await unpackJson(packed)).toEqual(save);
  });
});
