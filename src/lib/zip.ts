// ملف Word أرشيف zip. هنا نقرؤه ونعيد كتابته: ما لم نغيّره يُنقل كما هو، بايت ببايت.

export interface Part { name: string; /** 0 بلا ضغط، 8 مضغوط. */ method: number; crc: number; size: number; raw: Uint8Array }

const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = (b: Uint8Array): number => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export const plainPart = (name: string, data: Uint8Array): Part => ({ name, method: 0, crc: crc32(data), size: data.length, raw: data });

/** يضغط الجزء إن كان المتصفح يعرف ذلك، وإلا يكتبه بلا ضغط. النتيجة سليمة في الحالتين. */
export async function packedPart(name: string, data: Uint8Array): Promise<Part> {
  const part = plainPart(name, data);
  if (typeof CompressionStream === 'undefined') return part;
  try {
    const raw = new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    return raw.length < data.length ? { ...part, method: 8, raw } : part;
  } catch { return part; }
}

export function writeZip(parts: Part[], type: string, now = new Date()): Blob {
  const enc = new TextEncoder(), out: BlobPart[] = [], dir: Uint8Array[] = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const put = (v: DataView, list: [number, number, number][]) => list.forEach(([o, x, s]) => (s === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true)));
  let at = 0;
  for (const p of parts) {
    const n = enc.encode(p.name), h = new DataView(new ArrayBuffer(30));
    put(h, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, p.method, 2], [10, time, 2], [12, date, 2], [14, p.crc, 4], [18, p.raw.length, 4], [22, p.size, 4], [26, n.length, 2], [28, 0, 2]]);
    out.push(h.buffer, n, p.raw as BlobPart);
    const c = new DataView(new ArrayBuffer(46));
    put(c, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, p.method, 2], [12, time, 2], [14, date, 2], [16, p.crc, 4], [20, p.raw.length, 4], [24, p.size, 4], [28, n.length, 2], [38, p.name.endsWith('/') ? 0x10 : 0, 4], [42, at, 4]]);
    const e = new Uint8Array(46 + n.length); e.set(new Uint8Array(c.buffer)); e.set(n, 46); dir.push(e);
    at += 30 + n.length + p.raw.length;
  }
  const size = dir.reduce((s, d) => s + d.length, 0), end = new DataView(new ArrayBuffer(22));
  put(end, [[0, 0x06054b50, 4], [8, parts.length, 2], [10, parts.length, 2], [12, size, 4], [16, at, 4]]);
  return new Blob([...out, ...(dir as BlobPart[]), end.buffer], { type });
}

export function readZip(b: Uint8Array): Part[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u2 = (o: number) => v.getUint16(o, true), u4 = (o: number) => v.getUint32(o, true);
  let e = b.length - 22;
  while (e >= 0 && e > b.length - 65558 && u4(e) !== 0x06054b50) e--;
  if (e < 0 || u4(e) !== 0x06054b50) throw new Error('zip');
  const names = new TextDecoder(), out: Part[] = [];
  let p = u4(e + 16);
  for (let n = u2(e + 10); n > 0; n--) {
    if (u4(p) !== 0x02014b50 || u2(p + 8) & 1) throw new Error('zip');
    const name = names.decode(b.subarray(p + 46, p + 46 + u2(p + 28))), at = u4(p + 42), from = at + 30 + u2(at + 26) + u2(at + 28);
    if (!name.endsWith('/')) out.push({ name, method: u2(p + 10), crc: u4(p + 16), size: u4(p + 24), raw: b.subarray(from, from + u4(p + 20)) });
    p += 46 + u2(p + 28) + u2(p + 30) + u2(p + 32);
  }
  return out;
}

const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_X = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_X = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
interface Huff { count: Uint16Array; symbol: Uint16Array }
function huff(lengths: number[]): Huff {
  const count = new Uint16Array(16), symbol = new Uint16Array(lengths.length), at = new Uint16Array(16);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  for (let i = 1; i < 16; i++) at[i] = at[i - 1] + count[i - 1];
  lengths.forEach((l, s) => { if (l) symbol[at[l]++] = s; });
  return { count, symbol };
}
let fixed: [Huff, Huff] | null = null;

/** يفك الضغط دون الاعتماد على المتصفح، لأن هواتف كثيرة لا تعرف ذلك وحدها. */
export function unpack(p: Part): Uint8Array {
  if (p.method === 0) return p.raw;
  if (p.method !== 8 || p.size > 80e6) throw new Error('zip');
  const src = p.raw, out = new Uint8Array(p.size);
  let i = 0, hold = 0, have = 0, o = 0;
  const bits = (n: number): number => { while (have < n) { if (i >= src.length) throw new Error('zip'); hold |= src[i++] << have; have += 8; } const x = hold & ((1 << n) - 1); hold >>>= n; have -= n; return x; };
  const next = (h: Huff): number => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = h.count[l]; if (code - c < first) return h.symbol[index + code - first]; index += c; first = (first + c) << 1; code <<= 1; } throw new Error('zip'); };
  for (let last = 0; !last;) {
    last = bits(1);
    const kind = bits(2);
    if (kind === 0) {
      hold = 0; have = 0;
      const n = src[i] | (src[i + 1] << 8); i += 4;
      if (o + n > out.length || i + n > src.length) throw new Error('zip');
      out.set(src.subarray(i, i + n), o); i += n; o += n;
      continue;
    }
    if (kind === 3) throw new Error('zip');
    let lit: Huff, dist: Huff;
    if (kind === 1) {
      fixed ??= [huff(Array.from({ length: 288 }, (_, s) => (s < 144 ? 8 : s < 256 ? 9 : s < 280 ? 7 : 8))), huff(Array.from({ length: 30 }, () => 5))];
      [lit, dist] = fixed;
    } else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl: number[] = Array.from({ length: 19 }, () => 0);
      for (let k = 0; k < nc; k++) cl[ORDER[k]] = bits(3);
      const h = huff(cl), all: number[] = [];
      while (all.length < nl + nd) {
        const s = next(h);
        if (s < 16) all.push(s); else { const x = s === 16 ? all[all.length - 1] : 0; for (let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); r > 0; r--) all.push(x); }
      }
      lit = huff(all.slice(0, nl)); dist = huff(all.slice(nl, nl + nd));
    }
    for (;;) {
      const s = next(lit);
      if (s === 256) break;
      if (s < 256) { out[o++] = s; continue; }
      const n = LEN[s - 257] + bits(LEN_X[s - 257]), d = next(dist), back = DIST[d] + bits(DIST_X[d]);
      if (back > o || o + n > out.length) throw new Error('zip');
      for (let k = 0; k < n; k++, o++) out[o] = out[o - back];
    }
  }
  if (o !== p.size) throw new Error('zip');
  return out;
}
