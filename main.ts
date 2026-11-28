// The World in One Day — Friday 27 November 2026. Variant 2: numbers index.
// A dense newspaper front page drawn entirely in code: masthead, region
// bar, six-figure numbers strip, UTC timeline, three big illustrated
// leads, a ten-story illustrated grid, a numbered "also on" list, a world
// map with numbered pins, a date-check box, and a source line.
// Node 22 standard library only. Deterministic: same bytes every run.
// All story facts come from the baked-in data below; nothing is invented.

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Pixel buffer + PNG encoder (stdlib zlib only, no timestamps -> deterministic)
// ---------------------------------------------------------------------------
const buf = new Uint8Array(W * H * 4);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function setPx(x: number, y: number, r: number, g: number, b: number, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4;
  if (a >= 255) {
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255;
    return;
  }
  const inv = 255 - a;
  buf[i] = (r * a + buf[i] * inv) / 255 | 0;
  buf[i + 1] = (g * a + buf[i + 1] * inv) / 255 | 0;
  buf[i + 2] = (b * a + buf[i + 2] * inv) / 255 | 0;
  buf[i + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, c: [number, number, number], a = 255): void {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w)), y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 4;
    for (let xx = x0; xx < x1; xx++, i += 4) {
      if (a >= 255) { buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255; }
      else {
        const inv = 255 - a;
        buf[i] = (c[0] * a + buf[i] * inv) / 255 | 0;
        buf[i + 1] = (c[1] * a + buf[i + 1] * inv) / 255 | 0;
        buf[i + 2] = (c[2] * a + buf[i + 2] * inv) / 255 | 0;
        buf[i + 3] = 255;
      }
    }
  }
}

function hline(x: number, y: number, w: number, c: [number, number, number], t = 1): void {
  fillRect(x, y, w, t, c);
}
function vline(x: number, y: number, h: number, c: [number, number, number], t = 1): void {
  fillRect(x, y, t, h, c);
}
function rectStroke(x: number, y: number, w: number, h: number, c: [number, number, number], t = 1): void {
  fillRect(x, y, w, t, c); fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c); fillRect(x + w - t, y, t, h, c);
}

// Filled circle with a 1px antialiased edge.
function circle(cx: number, cy: number, r: number, c: [number, number, number], a = 255): void {
  const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(W - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(H - 1, Math.ceil(cy + r + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2);
      const cov = Math.max(0, Math.min(1, r + 0.5 - d));
      if (cov > 0) setPx(x, y, c[0], c[1], c[2], Math.round(a * cov));
    }
  }
}

function circleStroke(cx: number, cy: number, r: number, c: [number, number, number], t = 1): void {
  const x0 = Math.max(0, Math.floor(cx - r - t - 1)), x1 = Math.min(W - 1, Math.ceil(cx + r + t + 1));
  const y0 = Math.max(0, Math.floor(cy - r - t - 1)), y1 = Math.min(H - 1, Math.ceil(cy + r + t + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2);
      const cov = Math.max(0, Math.min(1, (r + t / 2 + 0.5 - Math.abs(d - r)) / 1));
      if (cov > 0 && Math.abs(d - r) <= t / 2 + 0.6) setPx(x, y, c[0], c[1], c[2], Math.round(255 * Math.min(1, cov)));
    }
  }
}

// Filled polygon (scanline).
function poly(pts: [number, number][], c: [number, number, number], a = 255): void {
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(Math.max(0, xs[k]), y, Math.min(W, xs[k + 1]) - Math.max(0, xs[k]), 1, c, a);
    }
  }
}

// Thick line as a rotated rectangle.
function line(x1: number, y1: number, x2: number, y2: number, c: [number, number, number], t = 1): void {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) { fillRect(x1 - t / 2, y1 - t / 2, t, t, c); return; }
  const nx = -dy / len * t / 2, ny = dx / len * t / 2;
  poly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], c);
}

// Rounded rectangle (filled).
function rrect(x: number, y: number, w: number, h: number, r: number, c: [number, number, number], a = 255): void {
  fillRect(x + r, y, w - 2 * r, h, c, a);
  fillRect(x, y + r, w, h - 2 * r, c, a);
  const corners: [number, number][] = [[x + r, y + r], [x + w - r, y + r], [x + r, y + h - r], [x + w - r, y + h - r]];
  for (const [cx, cy] of corners) circle(cx, cy, r, c, a);
}

function crc32(data: Uint8Array): number {
  let table = (crc32 as any)._t;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    (crc32 as any)._t = table;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8), 0);
  crcData.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePNG(): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  // raw scanlines: filter byte 0 + RGBA rows
  const raw = new Uint8Array(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    raw.set(buf.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const iend = chunk("IEND", new Uint8Array(0));
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), iend];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}


// ---------------------------------------------------------------------------
// Bitmap font engine. Glyphs are grayscale bitmaps rendered from the system
// Noto Serif fonts in-session and embedded below as compressed data; the
// entry needs no font files at run time.
// ---------------------------------------------------------------------------
import { inflateSync } from "node:zlib";

type Glyph = { adv: number; w: number; h: number; bx: number; by: number; off: number };
type FontFace = { em: number; chars: Record<string, Glyph>; data: Uint8Array };

// FONT_DATA is injected below (base64 zlib blobs + metrics per weight).

const FACES: Record<string, FontFace> = {};
function face(weight: "regular" | "bold"): FontFace {
  if (!FACES[weight]) {
    const raw = FONT_DATA[weight];
    FACES[weight] = { em: raw.em, chars: raw.chars, data: inflateSync(Buffer.from(raw.b64, "base64")) };
  }
  return FACES[weight];
}

function glyphFor(f: FontFace, ch: string): Glyph {
  return f.chars[ch] ?? f.chars["?"] ?? { adv: f.em * 0.5, w: 0, h: 0, bx: 0, by: 0, off: 0 };
}

// Bilinear sample of a glyph bitmap (0..255 alpha).
function sampleGlyph(f: FontFace, g: Glyph, sx: number, sy: number): number {
  const x0 = Math.floor(sx), y0 = Math.floor(sy);
  const fx = sx - x0, fy = sy - y0;
  const get = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return 0;
    return f.data[g.off + y * g.w + x];
  };
  const a = get(x0, y0), b = get(x0 + 1, y0), c = get(x0, y0 + 1), d = get(x0 + 1, y0 + 1);
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

function drawGlyph(f: FontFace, g: Glyph, x: number, baselineY: number, scale: number, c: [number, number, number], alpha: number): void {
  if (g.w === 0 || g.h === 0) return;
  const dx0 = x + g.bx * scale;
  const dy0 = baselineY - g.by * scale;
  const dw = g.w * scale, dh = g.h * scale;
  const x0 = Math.max(0, Math.floor(dx0)), x1 = Math.min(W - 1, Math.ceil(dx0 + dw));
  const y0 = Math.max(0, Math.floor(dy0)), y1 = Math.min(H - 1, Math.ceil(dy0 + dh));
  const taps = scale < 1 ? 3 : 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let acc = 0;
      for (let ty = 0; ty < taps; ty++) {
        for (let tx = 0; tx < taps; tx++) {
          const sx = (x + (tx + 0.5) / taps - dx0) / scale - 0.5;
          const sy = (y + (ty + 0.5) / taps - dy0) / scale - 0.5;
          acc += sampleGlyph(f, g, sx, sy);
        }
      }
      const cov = acc / (taps * taps) / 255;
      if (cov > 0.02) setPx(x, y, c[0], c[1], c[2], Math.round(alpha * cov));
    }
  }
}

function textWidth(text: string, size: number, weight: "regular" | "bold", tracking = 0): number {
  const f = face(weight);
  const scale = size / f.em;
  let w = 0;
  for (const ch of text) w += glyphFor(f, ch).adv * scale + tracking;
  return w - (text.length ? tracking : 0);
}

function drawText(x: number, baselineY: number, text: string, size: number, c: [number, number, number], weight: "regular" | "bold" = "regular", tracking = 0): number {
  const f = face(weight);
  const scale = size / f.em;
  let cx = x;
  for (const ch of text) {
    const g = glyphFor(f, ch);
    drawGlyph(f, g, cx, baselineY, scale, c, 255);
    cx += g.adv * scale + tracking;
  }
  return cx - x;
}

function drawTextAlign(cx: number, baselineY: number, text: string, size: number, c: [number, number, number], weight: "regular" | "bold", align: "left" | "center" | "right", tracking = 0): number {
  const w = textWidth(text, size, weight, tracking);
  const x = align === "center" ? cx - w / 2 : align === "right" ? cx - w : cx;
  return drawText(x, baselineY, text, size, c, weight, tracking);
}

// Greedy word wrap; if the text needs more than maxLines, the last line is
// trimmed at a word boundary with " …" (verbatim prefix, never reworded).
function wrapText(text: string, size: number, weight: "regular" | "bold", maxWidth: number, maxLines: number, tracking = 0): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? cur + " " + word : word;
    if (textWidth(test, size, weight, tracking) <= maxWidth || !cur) {
      cur = test;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 0 && textWidth(last + " …", size, weight, tracking) > maxWidth) {
    const sp = last.lastIndexOf(" ");
    last = sp > 0 ? last.slice(0, sp) : last.slice(0, -1);
  }
  kept[maxLines - 1] = last + " …";
  return kept;
}

// Verbatim prefix of a string, cut at a word boundary, for deck truncation.
function prefixCut(text: string, size: number, weight: "regular" | "bold", maxWidth: number, maxLines: number, tracking = 0): string[] {
  const lines = wrapText(text, size, weight, maxWidth, maxLines, tracking);
  return lines;
}

const FONT_DATA = {"regular": {"em": 64, "chars": {" ": {"adv": 16.64, "w": 0, "h": 0, "bx": 0, "by": 0, "off": 0}, "!": {"adv": 21.25, "w": 11, "h": 49, "bx": 5, "by": 47, "off": 0}, "\"": {"adv": 26.11, "w": 22, "h": 17, "bx": 2, "by": 47, "off": 539}, "#": {"adv": 35.78, "w": 36, "h": 48, "bx": 0, "by": 47, "off": 913}, "$": {"adv": 35.78, "w": 31, "h": 56, "bx": 2, "by": 50, "off": 2641}, "%": {"adv": 57.34, "w": 55, "h": 50, "bx": 1, "by": 48, "off": 4377}, "&": {"adv": 47.48, "w": 47, "h": 50, "bx": 1, "by": 48, "off": 7127}, "'": {"adv": 14.08, "w": 10, "h": 17, "bx": 2, "by": 47, "off": 9477}, "(": {"adv": 22.14, "w": 20, "h": 60, "bx": 2, "by": 50, "off": 9647}, ")": {"adv": 22.14, "w": 19, "h": 60, "bx": 1, "by": 50, "off": 10847}, "*": {"adv": 32.0, "w": 29, "h": 27, "bx": 1, "by": 50, "off": 11987}, "+": {"adv": 35.78, "w": 30, "h": 30, "bx": 3, "by": 38, "off": 12770}, ",": {"adv": 16.0, "w": 14, "h": 21, "bx": 0, "by": 9, "off": 13670}, "-": {"adv": 19.84, "w": 20, "h": 7, "bx": 0, "by": 21, "off": 13964}, ".": {"adv": 16.0, "w": 12, "h": 12, "bx": 2, "by": 10, "off": 14104}, "/": {"adv": 18.44, "w": 21, "h": 59, "bx": -1, "by": 50, "off": 14248}, "0": {"adv": 35.78, "w": 33, "h": 50, "bx": 1, "by": 48, "off": 15487}, "1": {"adv": 35.78, "w": 29, "h": 48, "bx": 3, "by": 47, "off": 17137}, "2": {"adv": 35.78, "w": 31, "h": 49, "bx": 2, "by": 48, "off": 18529}, "3": {"adv": 35.78, "w": 32, "h": 50, "bx": 2, "by": 48, "off": 20048}, "4": {"adv": 35.78, "w": 36, "h": 48, "bx": 0, "by": 47, "off": 21648}, "5": {"adv": 35.78, "w": 31, "h": 49, "bx": 2, "by": 47, "off": 23376}, "6": {"adv": 35.78, "w": 32, "h": 50, "bx": 2, "by": 48, "off": 24895}, "7": {"adv": 35.78, "w": 32, "h": 48, "bx": 2, "by": 47, "off": 26495}, "8": {"adv": 35.78, "w": 33, "h": 50, "bx": 1, "by": 48, "off": 28031}, "9": {"adv": 35.78, "w": 31, "h": 50, "bx": 2, "by": 48, "off": 29681}, ":": {"adv": 18.3, "w": 11, "h": 37, "bx": 4, "by": 35, "off": 31231}, ";": {"adv": 18.3, "w": 13, "h": 47, "bx": 2, "by": 35, "off": 31638}, "<": {"adv": 35.78, "w": 30, "h": 34, "bx": 3, "by": 40, "off": 32249}, "=": {"adv": 35.78, "w": 30, "h": 19, "bx": 3, "by": 33, "off": 33269}, ">": {"adv": 35.78, "w": 30, "h": 34, "bx": 3, "by": 40, "off": 33839}, "?": {"adv": 30.34, "w": 28, "h": 50, "bx": 1, "by": 48, "off": 34859}, "@": {"adv": 58.94, "w": 54, "h": 58, "bx": 3, "by": 47, "off": 36259}, "A": {"adv": 45.12, "w": 48, "h": 48, "bx": -1, "by": 47, "off": 39391}, "B": {"adv": 41.86, "w": 38, "h": 48, "bx": 1, "by": 47, "off": 41695}, "C": {"adv": 39.3, "w": 37, "h": 50, "bx": 2, "by": 48, "off": 43519}, "D": {"adv": 46.53, "w": 43, "h": 48, "bx": 1, "by": 47, "off": 45369}, "E": {"adv": 39.88, "w": 38, "h": 48, "bx": 1, "by": 47, "off": 47433}, "F": {"adv": 37.77, "w": 36, "h": 48, "bx": 1, "by": 47, "off": 49257}, "G": {"adv": 45.7, "w": 44, "h": 50, "bx": 2, "by": 48, "off": 50985}, "H": {"adv": 50.75, "w": 49, "h": 48, "bx": 1, "by": 47, "off": 53185}, "I": {"adv": 23.48, "w": 22, "h": 48, "bx": 1, "by": 47, "off": 55537}, "J": {"adv": 22.84, "w": 25, "h": 63, "bx": -2, "by": 47, "off": 56593}, "K": {"adv": 44.8, "w": 46, "h": 48, "bx": 1, "by": 47, "off": 58168}, "L": {"adv": 39.88, "w": 38, "h": 48, "bx": 1, "by": 47, "off": 60376}, "M": {"adv": 60.03, "w": 58, "h": 48, "bx": 1, "by": 47, "off": 62200}, "N": {"adv": 48.83, "w": 48, "h": 48, "bx": 1, "by": 47, "off": 64984}, "O": {"adv": 47.48, "w": 43, "h": 50, "bx": 2, "by": 48, "off": 67288}, "P": {"adv": 38.66, "w": 37, "h": 48, "bx": 1, "by": 47, "off": 69438}, "Q": {"adv": 47.48, "w": 43, "h": 64, "bx": 2, "by": 48, "off": 71214}, "R": {"adv": 41.98, "w": 43, "h": 48, "bx": 1, "by": 47, "off": 73966}, "S": {"adv": 34.81, "w": 31, "h": 50, "bx": 2, "by": 48, "off": 76030}, "T": {"adv": 39.23, "w": 39, "h": 48, "bx": 0, "by": 47, "off": 77580}, "U": {"adv": 45.89, "w": 47, "h": 49, "bx": -1, "by": 47, "off": 79452}, "V": {"adv": 43.2, "w": 46, "h": 48, "bx": -1, "by": 47, "off": 81755}, "W": {"adv": 67.02, "w": 69, "h": 48, "bx": -1, "by": 47, "off": 83963}, "X": {"adv": 42.23, "w": 44, "h": 48, "bx": -1, "by": 47, "off": 87275}, "Y": {"adv": 40.0, "w": 44, "h": 48, "bx": -2, "by": 47, "off": 89387}, "Z": {"adv": 37.89, "w": 36, "h": 48, "bx": 1, "by": 47, "off": 91499}, "[": {"adv": 23.05, "w": 17, "h": 59, "bx": 5, "by": 50, "off": 93227}, "\\": {"adv": 18.44, "w": 21, "h": 59, "bx": -1, "by": 50, "off": 94230}, "]": {"adv": 23.05, "w": 17, "h": 59, "bx": 1, "by": 50, "off": 95469}, "^": {"adv": 35.78, "w": 32, "h": 31, "bx": 2, "by": 47, "off": 96472}, "_": {"adv": 29.38, "w": 33, "h": 6, "bx": -2, "by": -4, "off": 97464}, "`": {"adv": 17.53, "w": 15, "h": 13, "bx": 1, "by": 51, "off": 97662}, "a": {"adv": 36.03, "w": 33, "h": 38, "bx": 2, "by": 36, "off": 97857}, "b": {"adv": 39.3, "w": 37, "h": 52, "bx": 0, "by": 50, "off": 99111}, "c": {"adv": 31.48, "w": 28, "h": 38, "bx": 2, "by": 36, "off": 101035}, "d": {"adv": 39.3, "w": 38, "h": 52, "bx": 2, "by": 50, "off": 102099}, "e": {"adv": 34.23, "w": 31, "h": 38, "bx": 2, "by": 36, "off": 104075}, "f": {"adv": 23.61, "w": 30, "h": 52, "bx": 0, "by": 51, "off": 105253}, "g": {"adv": 34.44, "w": 35, "h": 53, "bx": 0, "by": 37, "off": 106813}, "h": {"adv": 40.64, "w": 40, "h": 51, "bx": 0, "by": 50, "off": 108668}, "i": {"adv": 20.48, "w": 21, "h": 51, "bx": 0, "by": 50, "off": 110708}, "j": {"adv": 19.2, "w": 17, "h": 66, "bx": -2, "by": 50, "off": 111779}, "k": {"adv": 37.44, "w": 39, "h": 51, "bx": 0, "by": 50, "off": 112901}, "l": {"adv": 19.84, "w": 22, "h": 51, "bx": -1, "by": 50, "off": 114890}, "m": {"adv": 60.48, "w": 60, "h": 37, "bx": 0, "by": 36, "off": 116012}, "n": {"adv": 41.28, "w": 41, "h": 37, "bx": 0, "by": 36, "off": 118232}, "o": {"adv": 36.92, "w": 33, "h": 38, "bx": 2, "by": 36, "off": 119749}, "p": {"adv": 39.3, "w": 38, "h": 52, "bx": -1, "by": 36, "off": 121003}, "q": {"adv": 39.3, "w": 38, "h": 52, "bx": 2, "by": 36, "off": 122979}, "r": {"adv": 30.14, "w": 30, "h": 37, "bx": 1, "by": 36, "off": 124955}, "s": {"adv": 28.86, "w": 27, "h": 38, "bx": 1, "by": 36, "off": 126065}, "t": {"adv": 22.53, "w": 23, "h": 46, "bx": 0, "by": 44, "off": 127091}, "u": {"adv": 40.64, "w": 41, "h": 37, "bx": 0, "by": 35, "off": 128149}, "v": {"adv": 37.06, "w": 39, "h": 36, "bx": -1, "by": 35, "off": 129666}, "w": {"adv": 55.17, "w": 58, "h": 36, "bx": -1, "by": 35, "off": 131070}, "x": {"adv": 36.98, "w": 39, "h": 36, "bx": -1, "by": 35, "off": 133158}, "y": {"adv": 36.16, "w": 39, "h": 51, "bx": -1, "by": 35, "off": 134562}, "z": {"adv": 32.7, "w": 30, "h": 36, "bx": 1, "by": 35, "off": 136551}, "{": {"adv": 27.39, "w": 24, "h": 61, "bx": 2, "by": 50, "off": 137631}, "|": {"adv": 35.78, "w": 7, "h": 66, "bx": 14, "by": 50, "off": 139095}, "}": {"adv": 27.39, "w": 24, "h": 61, "bx": 2, "by": 50, "off": 139557}, "~": {"adv": 35.78, "w": 32, "h": 13, "bx": 2, "by": 29, "off": 141021}, "£": {"adv": 35.78, "w": 33, "h": 50, "bx": 2, "by": 48, "off": 141437}, "·": {"adv": 16.0, "w": 12, "h": 11, "bx": 2, "by": 28, "off": 143087}, "×": {"adv": 35.78, "w": 30, "h": 30, "bx": 3, "by": 38, "off": 143219}, "–": {"adv": 32.0, "w": 36, "h": 6, "bx": -2, "by": 20, "off": 144119}, "—": {"adv": 64.0, "w": 68, "h": 6, "bx": -2, "by": 20, "off": 144335}, "‘": {"adv": 16.0, "w": 14, "h": 21, "bx": 2, "by": 48, "off": 144743}, "’": {"adv": 16.0, "w": 14, "h": 21, "bx": 0, "by": 47, "off": 145037}, "“": {"adv": 28.8, "w": 26, "h": 21, "bx": 2, "by": 48, "off": 145331}, "”": {"adv": 28.8, "w": 27, "h": 21, "bx": 0, "by": 47, "off": 145877}, "•": {"adv": 23.17, "w": 20, "h": 21, "bx": 2, "by": 34, "off": 146444}, "€": {"adv": 35.78, "w": 34, "h": 50, "bx": 1, "by": 48, "off": 146864}, "−": {"adv": 38.41, "w": 29, "h": 48, "bx": 5, "by": 47, "off": 148564}, "…": {"adv": 54.91, "w": 47, "h": 12, "bx": 4, "by": 10, "off": 149956}}, "b64": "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", "rawBytes": 150520, "compBytes": 31027}, "bold": {"em": 64, "chars": {" ": {"adv": 16.64, "w": 0, "h": 0, "bx": 0, "by": 0, "off": 0}, "!": {"adv": 24.45, "w": 14, "h": 49, "bx": 5, "by": 47, "off": 0}, "\"": {"adv": 32.52, "w": 27, "h": 20, "bx": 3, "by": 47, "off": 686}, "#": {"adv": 35.78, "w": 35, "h": 48, "bx": 0, "by": 47, "off": 1226}, "$": {"adv": 35.78, "w": 32, "h": 56, "bx": 2, "by": 49, "off": 2906}, "%": {"adv": 57.98, "w": 56, "h": 50, "bx": 1, "by": 48, "off": 4698}, "&": {"adv": 51.27, "w": 50, "h": 50, "bx": 2, "by": 48, "off": 7498}, "'": {"adv": 18.56, "w": 13, "h": 20, "bx": 3, "by": 47, "off": 9998}, "(": {"adv": 25.59, "w": 23, "h": 61, "bx": 2, "by": 51, "off": 10258}, ")": {"adv": 25.59, "w": 22, "h": 61, "bx": 1, "by": 51, "off": 11661}, "*": {"adv": 32.12, "w": 30, "h": 27, "bx": 1, "by": 49, "off": 13003}, "+": {"adv": 35.78, "w": 30, "h": 29, "bx": 3, "by": 37, "off": 13813}, ",": {"adv": 18.81, "w": 15, "h": 22, "bx": 1, "by": 11, "off": 14683}, "-": {"adv": 19.84, "w": 20, "h": 9, "bx": 0, "by": 22, "off": 15013}, ".": {"adv": 18.81, "w": 13, "h": 13, "bx": 3, "by": 11, "off": 15193}, "/": {"adv": 18.44, "w": 21, "h": 58, "bx": -1, "by": 49, "off": 15362}, "0": {"adv": 35.78, "w": 34, "h": 50, "bx": 1, "by": 48, "off": 16580}, "1": {"adv": 35.78, "w": 33, "h": 48, "bx": 1, "by": 47, "off": 18280}, "2": {"adv": 35.78, "w": 33, "h": 49, "bx": 1, "by": 48, "off": 19864}, "3": {"adv": 35.78, "w": 34, "h": 50, "bx": 0, "by": 48, "off": 21481}, "4": {"adv": 35.78, "w": 37, "h": 48, "bx": -1, "by": 47, "off": 23181}, "5": {"adv": 35.78, "w": 33, "h": 49, "bx": 1, "by": 47, "off": 24957}, "6": {"adv": 35.78, "w": 34, "h": 50, "bx": 1, "by": 48, "off": 26574}, "7": {"adv": 35.78, "w": 34, "h": 48, "bx": 1, "by": 47, "off": 28274}, "8": {"adv": 35.78, "w": 35, "h": 50, "bx": 0, "by": 48, "off": 29906}, "9": {"adv": 35.78, "w": 33, "h": 50, "bx": 1, "by": 48, "off": 31656}, ":": {"adv": 19.45, "w": 13, "h": 38, "bx": 3, "by": 36, "off": 33306}, ";": {"adv": 19.45, "w": 14, "h": 47, "bx": 2, "by": 36, "off": 33800}, "<": {"adv": 35.78, "w": 30, "h": 36, "bx": 3, "by": 41, "off": 34458}, "=": {"adv": 35.78, "w": 30, "h": 19, "bx": 3, "by": 32, "off": 35538}, ">": {"adv": 35.78, "w": 30, "h": 36, "bx": 3, "by": 41, "off": 36108}, "?": {"adv": 35.2, "w": 32, "h": 50, "bx": 1, "by": 48, "off": 37188}, "@": {"adv": 58.94, "w": 56, "h": 57, "bx": 2, "by": 47, "off": 38788}, "A": {"adv": 48.19, "w": 51, "h": 48, "bx": -1, "by": 47, "off": 41980}, "B": {"adv": 43.02, "w": 42, "h": 48, "bx": 0, "by": 47, "off": 44428}, "C": {"adv": 42.75, "w": 40, "h": 50, "bx": 2, "by": 48, "off": 46444}, "D": {"adv": 49.09, "w": 47, "h": 48, "bx": 0, "by": 47, "off": 48444}, "E": {"adv": 41.8, "w": 41, "h": 48, "bx": 0, "by": 47, "off": 50700}, "F": {"adv": 39.75, "w": 39, "h": 48, "bx": 0, "by": 47, "off": 52668}, "G": {"adv": 49.22, "w": 47, "h": 50, "bx": 2, "by": 48, "off": 54540}, "H": {"adv": 52.42, "w": 52, "h": 48, "bx": 0, "by": 47, "off": 56890}, "I": {"adv": 25.66, "w": 25, "h": 48, "bx": 0, "by": 47, "off": 59386}, "J": {"adv": 25.41, "w": 28, "h": 63, "bx": -3, "by": 47, "off": 60586}, "K": {"adv": 46.97, "w": 48, "h": 48, "bx": 0, "by": 47, "off": 62350}, "L": {"adv": 41.86, "w": 41, "h": 48, "bx": 0, "by": 47, "off": 64654}, "M": {"adv": 60.92, "w": 61, "h": 48, "bx": 0, "by": 47, "off": 66622}, "N": {"adv": 50.44, "w": 51, "h": 48, "bx": 0, "by": 47, "off": 69550}, "O": {"adv": 50.38, "w": 46, "h": 50, "bx": 2, "by": 48, "off": 71998}, "P": {"adv": 40.83, "w": 40, "h": 48, "bx": 0, "by": 47, "off": 74298}, "Q": {"adv": 50.38, "w": 46, "h": 64, "bx": 2, "by": 48, "off": 76218}, "R": {"adv": 45.25, "w": 47, "h": 48, "bx": 0, "by": 47, "off": 79162}, "S": {"adv": 37.5, "w": 36, "h": 50, "bx": 0, "by": 48, "off": 81418}, "T": {"adv": 41.8, "w": 44, "h": 48, "bx": -1, "by": 47, "off": 83218}, "U": {"adv": 47.81, "w": 48, "h": 49, "bx": 0, "by": 47, "off": 85330}, "V": {"adv": 44.67, "w": 47, "h": 48, "bx": -1, "by": 47, "off": 87682}, "W": {"adv": 68.28, "w": 71, "h": 48, "bx": -1, "by": 47, "off": 89938}, "X": {"adv": 46.84, "w": 49, "h": 48, "bx": -1, "by": 47, "off": 93346}, "Y": {"adv": 44.36, "w": 47, "h": 48, "bx": -1, "by": 47, "off": 95698}, "Z": {"adv": 42.62, "w": 40, "h": 48, "bx": 1, "by": 47, "off": 97954}, "[": {"adv": 26.5, "w": 21, "h": 58, "bx": 5, "by": 49, "off": 99874}, "\\": {"adv": 18.44, "w": 21, "h": 58, "bx": -1, "by": 49, "off": 101092}, "]": {"adv": 26.5, "w": 21, "h": 58, "bx": 1, "by": 49, "off": 102310}, "^": {"adv": 35.78, "w": 33, "h": 31, "bx": 1, "by": 47, "off": 103528}, "_": {"adv": 29.38, "w": 33, "h": 7, "bx": -2, "by": -3, "off": 104551}, "`": {"adv": 21.38, "w": 19, "h": 12, "bx": 1, "by": 50, "off": 104782}, "a": {"adv": 38.34, "w": 37, "h": 38, "bx": 1, "by": 36, "off": 105010}, "b": {"adv": 41.53, "w": 40, "h": 51, "bx": 0, "by": 49, "off": 106416}, "c": {"adv": 33.73, "w": 31, "h": 38, "bx": 2, "by": 36, "off": 108456}, "d": {"adv": 41.53, "w": 41, "h": 51, "bx": 1, "by": 49, "off": 109634}, "e": {"adv": 36.55, "w": 33, "h": 38, "bx": 2, "by": 36, "off": 111725}, "f": {"adv": 26.05, "w": 32, "h": 51, "bx": 0, "by": 50, "off": 112979}, "g": {"adv": 35.84, "w": 38, "h": 54, "bx": -1, "by": 38, "off": 114611}, "h": {"adv": 42.69, "w": 43, "h": 50, "bx": 0, "by": 49, "off": 116663}, "i": {"adv": 22.53, "w": 23, "h": 51, "bx": 0, "by": 50, "off": 118813}, "j": {"adv": 22.08, "w": 21, "h": 66, "bx": -3, "by": 50, "off": 119986}, "k": {"adv": 40.7, "w": 42, "h": 50, "bx": 0, "by": 49, "off": 121372}, "l": {"adv": 22.53, "w": 23, "h": 50, "bx": 0, "by": 49, "off": 123472}, "m": {"adv": 63.11, "w": 63, "h": 37, "bx": 0, "by": 36, "off": 124622}, "n": {"adv": 42.69, "w": 43, "h": 37, "bx": 0, "by": 36, "off": 126953}, "o": {"adv": 39.23, "w": 36, "h": 38, "bx": 2, "by": 36, "off": 128544}, "p": {"adv": 41.28, "w": 41, "h": 52, "bx": -1, "by": 36, "off": 129912}, "q": {"adv": 41.47, "w": 42, "h": 52, "bx": 1, "by": 36, "off": 132044}, "r": {"adv": 33.47, "w": 34, "h": 37, "bx": 0, "by": 36, "off": 134228}, "s": {"adv": 31.23, "w": 30, "h": 38, "bx": 0, "by": 36, "off": 135486}, "t": {"adv": 25.92, "w": 26, "h": 45, "bx": 0, "by": 43, "off": 136626}, "u": {"adv": 42.69, "w": 43, "h": 37, "bx": 0, "by": 35, "off": 137796}, "v": {"adv": 38.78, "w": 41, "h": 36, "bx": -1, "by": 35, "off": 139387}, "w": {"adv": 54.78, "w": 58, "h": 36, "bx": -2, "by": 35, "off": 140863}, "x": {"adv": 41.34, "w": 43, "h": 36, "bx": -1, "by": 35, "off": 142951}, "y": {"adv": 37.06, "w": 40, "h": 51, "bx": -1, "by": 35, "off": 144499}, "z": {"adv": 33.86, "w": 33, "h": 36, "bx": 0, "by": 35, "off": 146539}, "{": {"adv": 28.28, "w": 28, "h": 58, "bx": 0, "by": 49, "off": 147727}, "|": {"adv": 35.78, "w": 8, "h": 65, "bx": 14, "by": 49, "off": 149351}, "}": {"adv": 28.28, "w": 28, "h": 58, "bx": 0, "by": 49, "off": 149871}, "~": {"adv": 35.78, "w": 33, "h": 14, "bx": 1, "by": 30, "off": 151495}, "£": {"adv": 35.78, "w": 35, "h": 51, "bx": 0, "by": 48, "off": 151957}, "·": {"adv": 18.81, "w": 13, "h": 12, "bx": 3, "by": 29, "off": 153742}, "×": {"adv": 35.78, "w": 28, "h": 28, "bx": 4, "by": 37, "off": 153898}, "–": {"adv": 32.0, "w": 36, "h": 7, "bx": -2, "by": 21, "off": 154682}, "—": {"adv": 64.0, "w": 68, "h": 7, "bx": -2, "by": 21, "off": 154934}, "‘": {"adv": 17.92, "w": 15, "h": 22, "bx": 2, "by": 47, "off": 155410}, "’": {"adv": 17.92, "w": 15, "h": 22, "bx": 1, "by": 47, "off": 155740}, "“": {"adv": 31.3, "w": 28, "h": 22, "bx": 2, "by": 47, "off": 156070}, "”": {"adv": 31.3, "w": 28, "h": 22, "bx": 1, "by": 47, "off": 156686}, "•": {"adv": 25.59, "w": 21, "h": 22, "bx": 2, "by": 34, "off": 157302}, "€": {"adv": 35.78, "w": 36, "h": 50, "bx": 0, "by": 48, "off": 157764}, "−": {"adv": 37.25, "w": 29, "h": 48, "bx": 4, "by": 47, "off": 159564}, "…": {"adv": 58.38, "w": 52, "h": 13, "bx": 3, "by": 11, "off": 160956}}, "b64": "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", "rawBytes": 161632, "compBytes": 31037}};


// ---------------------------------------------------------------------------
// Vector scenes (drawn in code, no photos) + simplified world map.
// ---------------------------------------------------------------------------
const INK = rgb("#1c1a16");
const PAPER = rgb("#f6efdd");
const NAVY = rgb("#1d3a5c");
const RED = rgb("#a3251f");

function skyBands(x: number, y: number, w: number, h: number, top: string, mid: string, bot: string): void {
  fillRect(x, y, w, h * 0.55, rgb(top));
  fillRect(x, y + h * 0.55, w, h * 0.25, rgb(mid));
  fillRect(x, y + h * 0.8, w, h * 0.2, rgb(bot));
}

function drawScene(kind: string, x: number, y: number, w: number, h: number, accent: [number, number, number]): void {
  const s = Math.min(w, h) / 100; // scene unit
  switch (kind) {
    case "ship": {
      skyBands(x, y, w, h, "#e8dcc0", "#c9b98d", "#7d94a8");
      // sea
      fillRect(x, y + h * 0.62, w, h * 0.38, rgb("#2c4a63"));
      fillRect(x, y + h * 0.62, w, 2, rgb("#d8cfae"));
      // tanker hull
      poly([[x + w * 0.08, y + h * 0.58], [x + w * 0.9, y + h * 0.58], [x + w * 0.82, y + h * 0.78], [x + w * 0.14, y + h * 0.78]], rgb("#3a2e22"));
      fillRect(x + w * 0.16, y + h * 0.40, w * 0.14, h * 0.18, rgb("#a3251f"));
      fillRect(x + w * 0.32, y + h * 0.40, w * 0.14, h * 0.18, rgb("#2f5d8a"));
      fillRect(x + w * 0.48, y + h * 0.40, w * 0.14, h * 0.18, rgb("#7a6a2f"));
      // mine + burst
      circle(x + w * 0.78, y + h * 0.52, 5 * s + 2, rgb("#1c1a16"));
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        line(x + w * 0.78 + Math.cos(a) * 6 * s, y + h * 0.52 + Math.sin(a) * 6 * s, x + w * 0.78 + Math.cos(a) * 11 * s, y + h * 0.52 + Math.sin(a) * 11 * s, rgb("#1c1a16"), 1.5);
      }
      poly([[x + w * 0.74, y + h * 0.30], [x + w * 0.78, y + h * 0.20], [x + w * 0.82, y + h * 0.30], [x + w * 0.86, y + h * 0.38], [x + w * 0.70, y + h * 0.38]], rgb("#e8a13a"));
      break;
    }
    case "drones": {
      fillRect(x, y, w, h, rgb("#232a3a"));
      for (let i = 0; i < 14; i++) {
        const px = x + ((i * 37) % Math.max(10, w - 8)) + 4;
        const py = y + ((i * 23) % Math.max(8, Math.floor(h * 0.4))) + 3;
        fillRect(px, py, 1.5, 1.5, rgb("#f6efdd"), 200);
      }
      // skyline
      fillRect(x, y + h * 0.72, w, h * 0.28, rgb("#12161f"));
      for (let i = 0; i < 7; i++) {
        const bw = w / 8;
        fillRect(x + i * bw + 2, y + h * (0.55 + (i % 3) * 0.05), bw - 4, h * 0.2, rgb("#1c2333"));
        fillRect(x + i * bw + 5, y + h * 0.6, 2, 2, rgb("#e8c85a"));
      }
      // drones
      for (let i = 0; i < 3; i++) {
        const dx = x + w * (0.2 + i * 0.28), dy = y + h * (0.22 + i * 0.12);
        fillRect(dx - 7 * s, dy - 2, 14 * s, 4, rgb("#0e0e10"));
        fillRect(dx - 2, dy - 6 * s, 4, 12 * s, rgb("#0e0e10"));
        line(dx - 10 * s, dy - 6 * s, dx + 10 * s, dy - 6 * s, rgb("#c9b98d"), 1.5);
        line(dx - 10 * s, dy + 6 * s, dx + 10 * s, dy + 6 * s, rgb("#c9b98d"), 1.5);
        circle(dx, dy + 9 * s, 1.5, rgb("#e8a13a"));
      }
      break;
    }
    case "parliament": {
      skyBands(x, y, w, h, "#e8dcc0", "#d8cfae", "#b0a67e");
      // building
      fillRect(x + w * 0.18, y + h * 0.42, w * 0.64, h * 0.4, rgb("#f1e8d2"));
      poly([[x + w * 0.14, y + h * 0.44], [x + w * 0.5, y + h * 0.16], [x + w * 0.86, y + h * 0.44]], rgb("#8a2f2f"));
      circle(x + w * 0.5, y + h * 0.30, w * 0.07, rgb("#f1e8d2"));
      for (let i = 0; i < 5; i++) fillRect(x + w * (0.24 + i * 0.11), y + h * 0.48, w * 0.045, h * 0.3, rgb("#c9b98d"));
      fillRect(x + w * 0.12, y + h * 0.82, w * 0.76, h * 0.06, rgb("#8a2f2f"));
      // seat arc: 65 of 130
      const cx = x + w * 0.5, cy = y + h * 0.34;
      for (let i = 0; i < 26; i++) {
        const a = Math.PI + (i / 25) * Math.PI;
        const px = cx + Math.cos(a) * w * 0.30, py = cy + Math.sin(a) * h * 0.30 * 0.7;
        circle(px, py, 2.2 * s + 0.8, i < 13 ? rgb("#2f5d8a") : rgb("#8a2f2f"));
      }
      break;
    }
    case "market": {
      skyBands(x, y, w, h, "#dfe6ea", "#b8c4cc", "#8fa0ad");
      // skyline
      const bw = w / 9;
      for (let i = 0; i < 9; i++) {
        const bh = h * (0.3 + ((i * 37) % 40) / 100);
        fillRect(x + i * bw + 1, y + h * 0.82 - bh, bw - 2, bh, rgb("#2c3a48"));
        if (i % 2 === 0) fillRect(x + i * bw + bw * 0.3, y + h * 0.82 - bh - 6, bw * 0.4, 6, rgb("#2c3a48"));
      }
      // rising chart
      const pts: [number, number][] = [];
      for (let i = 0; i <= 6; i++) {
        pts.push([x + w * (0.06 + i * 0.15), y + h * (0.62 - i * 0.07 - (i === 6 ? 0.06 : 0))]);
      }
      for (let i = 0; i + 1 < pts.length; i++) line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], rgb("#2f7a3a"), 2.5);
      poly([[pts[6][0] - 8, pts[6][1] + 2], [pts[6][0] + 8, pts[6][1] + 2], [pts[6][0], pts[6][1] - 8]], rgb("#2f7a3a"));
      break;
    }
    case "kospi": {
      fillRect(x, y, w, h, rgb("#1d2733"));
      // candlesticks
      for (let i = 0; i < 6; i++) {
        const cx = x + w * (0.1 + i * 0.15);
        const up = i % 2 === 0;
        const col = up ? rgb("#3fae6a") : rgb("#d84a3a");
        fillRect(cx - 3, y + h * (0.3 + (i % 3) * 0.08), 6, h * 0.32, col);
        line(cx, y + h * 0.22, cx, y + h * 0.68, col, 1.5);
      }
      // chip
      const ch = Math.min(w, h) * 0.34;
      const cx0 = x + w * 0.62, cy0 = y + h * 0.5;
      fillRect(cx0, cy0, ch, ch, rgb("#2f5d8a"));
      rectStroke(cx0, cy0, ch, ch, rgb("#c9b98d"), 1.5);
      fillRect(cx0 + ch * 0.28, cy0 + ch * 0.28, ch * 0.44, ch * 0.44, rgb("#1d2733"));
      for (let i = 0; i < 4; i++) {
        line(cx0 + ch * (0.15 + i * 0.23), cy0 - 5, cx0 + ch * (0.15 + i * 0.23), cy0, rgb("#c9b98d"), 1.5);
        line(cx0 + ch * (0.15 + i * 0.23), cy0 + ch, cx0 + ch * (0.15 + i * 0.23), cy0 + ch + 5, rgb("#c9b98d"), 1.5);
      }
      break;
    }
    case "bank": {
      skyBands(x, y, w, h, "#e8dcc0", "#d8cfae", "#a89a72");
      fillRect(x + w * 0.2, y + h * 0.40, w * 0.6, h * 0.42, rgb("#f1e8d2"));
      poly([[x + w * 0.16, y + h * 0.42], [x + w * 0.5, y + h * 0.14], [x + w * 0.84, y + h * 0.42]], rgb("#2f5d8a"));
      for (let i = 0; i < 4; i++) fillRect(x + w * (0.27 + i * 0.13), y + h * 0.46, w * 0.05, h * 0.32, rgb("#c9b98d"));
      fillRect(x + w * 0.14, y + h * 0.82, w * 0.72, h * 0.06, rgb("#2f5d8a"));
      // rising bars
      for (let i = 0; i < 4; i++) {
        const bh = h * (0.10 + i * 0.07);
        fillRect(x + w * (0.68 + i * 0.06), y + h * 0.78 - bh, w * 0.04, bh, rgb("#2f7a3a"));
      }
      circle(x + w * 0.82, y + h * 0.22, Math.min(w, h) * 0.13, rgb("#d8a93a"));
      circleStroke(x + w * 0.82, y + h * 0.22, Math.min(w, h) * 0.13, rgb("#8a6d1f"), 1.5);
      break;
    }
    case "ballot": {
      skyBands(x, y, w, h, "#e8dcc0", "#d8cfae", "#b0a67e");
      // flag stripes
      fillRect(x + w * 0.08, y + h * 0.12, w * 0.3, h * 0.1, rgb("#a3251f"));
      fillRect(x + w * 0.08, y + h * 0.22, w * 0.3, h * 0.1, rgb("#e8c85a"));
      fillRect(x + w * 0.08, y + h * 0.32, w * 0.3, h * 0.1, rgb("#a3251f"));
      // ballot box
      fillRect(x + w * 0.45, y + h * 0.48, w * 0.42, h * 0.36, rgb("#2f5d8a"));
      fillRect(x + w * 0.42, y + h * 0.42, w * 0.48, h * 0.08, rgb("#1d3a5c"));
      fillRect(x + w * 0.58, y + h * 0.44, w * 0.16, h * 0.02, rgb("#f6efdd"));
      // ballot paper going in
      poly([[x + w * 0.55, y + h * 0.44], [x + w * 0.62, y + h * 0.18], [x + w * 0.74, y + h * 0.20], [x + w * 0.68, y + h * 0.44]], rgb("#f6efdd"));
      line(x + w * 0.63, y + h * 0.26, x + w * 0.70, y + h * 0.28, rgb("#a3251f"), 1.5);
      line(x + w * 0.62, y + h * 0.32, x + w * 0.69, y + h * 0.34, rgb("#1c1a16"), 1);
      break;
    }
    case "village": {
      skyBands(x, y, w, h, "#f0d9a8", "#e0b878", "#a8763e");
      circle(x + w * 0.8, y + h * 0.2, w * 0.09, rgb("#e8a13a"));
      // huts
      for (let i = 0; i < 3; i++) {
        const hx = x + w * (0.1 + i * 0.28);
        fillRect(hx, y + h * 0.62, w * 0.2, h * 0.22, rgb("#8a5a30"));
        poly([[hx - w * 0.02, y + h * 0.62], [hx + w * 0.1, y + h * 0.42], [hx + w * 0.22, y + h * 0.62]], rgb("#6e4520"));
      }
      // smoke
      circle(x + w * 0.3, y + h * 0.3, 4 * s + 1, rgb("#8a8a8a"), 180);
      circle(x + w * 0.34, y + h * 0.22, 5 * s + 1, rgb("#8a8a8a"), 150);
      circle(x + w * 0.38, y + h * 0.14, 6 * s + 1, rgb("#8a8a8a"), 120);
      break;
    }
    case "apartment": {
      skyBands(x, y, w, h, "#2c3a55", "#c98a4e", "#e8c85a");
      fillRect(x + w * 0.12, y + h * 0.3, w * 0.3, h * 0.55, rgb("#3a3a44"));
      fillRect(x + w * 0.48, y + h * 0.18, w * 0.34, h * 0.67, rgb("#2c2c34"));
      for (let r = 0; r < 4; r++) {
        for (let cI = 0; cI < 3; cI++) {
          if ((r * 3 + cI) % 3 === 0) continue;
          fillRect(x + w * (0.16 + cI * 0.09), y + h * (0.36 + r * 0.12), w * 0.05, h * 0.06, rgb("#e8c85a"));
        }
      }
      for (let r = 0; r < 5; r++) {
        for (let cI = 0; cI < 3; cI++) {
          if ((r + cI) % 4 === 0) continue;
          fillRect(x + w * (0.52 + cI * 0.1), y + h * (0.24 + r * 0.11), w * 0.05, h * 0.06, rgb("#e8c85a"));
        }
      }
      break;
    }
    case "delhi": {
      skyBands(x, y, w, h, "#e8dcc0", "#d8cfae", "#a89a72");
      // parliament block
      fillRect(x + w * 0.1, y + h * 0.5, w * 0.5, h * 0.34, rgb("#f1e8d2"));
      for (let i = 0; i < 4; i++) fillRect(x + w * (0.16 + i * 0.11), y + h * 0.54, w * 0.05, h * 0.26, rgb("#c9b98d"));
      poly([[x + w * 0.08, y + h * 0.52], [x + w * 0.35, y + h * 0.3], [x + w * 0.62, y + h * 0.52]], rgb("#8a2f2f"));
      // pie: one third filled
      const cx = x + w * 0.76, cy = y + h * 0.38, r = Math.min(w, h) * 0.2;
      circle(cx, cy, r, rgb("#d8cfae"));
      const a0 = -Math.PI / 2;
      const pts: [number, number][] = [[cx, cy]];
      for (let k = 0; k <= 12; k++) {
        const a = a0 + (k / 12) * (Math.PI * 2 / 3);
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      poly(pts, rgb("#2f5d8a"));
      circleStroke(cx, cy, r, rgb("#1c1a16"), 1.5);
      break;
    }
    case "boat": {
      skyBands(x, y, w, h, "#dfe6ea", "#b8c4cc", "#7d94a8");
      fillRect(x, y + h * 0.6, w, h * 0.4, rgb("#2c4a63"));
      // dashed border line
      for (let i = 0; i < 8; i++) fillRect(x + w * (0.05 + i * 0.12), y + h * 0.28, w * 0.06, 2, rgb("#a3251f"));
      // boat
      poly([[x + w * 0.2, y + h * 0.55], [x + w * 0.75, y + h * 0.55], [x + w * 0.68, y + h * 0.75], [x + w * 0.28, y + h * 0.75]], rgb("#3a2e22"));
      line(x + w * 0.47, y + h * 0.55, x + w * 0.47, y + h * 0.22, rgb("#3a2e22"), 2);
      poly([[x + w * 0.47, y + h * 0.22], [x + w * 0.47, y + h * 0.5], [x + w * 0.68, y + h * 0.5]], rgb("#f6efdd"));
      circle(x + w * 0.82, y + h * 0.18, w * 0.07, rgb("#e8a13a"));
      break;
    }
    case "football": {
      fillRect(x, y, w, h, rgb("#3f7a3a"));
      // oval
      const cx = x + w * 0.5, cy = y + h * 0.52;
      const rx = w * 0.44, ry = h * 0.34;
      for (let yy = 0; yy < h; yy++) {
        const ny = (yy + 0.5 - cy) / ry;
        if (Math.abs(ny) > 1) continue;
        const half = rx * Math.sqrt(1 - ny * ny);
        fillRect(Math.round(cx - half), y + yy, Math.round(2 * half), 1, rgb("#4e8a46"));
      }
      line(x + w * 0.08, cy, x + w * 0.92, cy, rgb("#f6efdd"), 1.5);
      // goal posts
      line(x + w * 0.1, y + h * 0.14, x + w * 0.1, y + h * 0.32, rgb("#f6efdd"), 2);
      line(x + w * 0.9, y + h * 0.14, x + w * 0.9, y + h * 0.32, rgb("#f6efdd"), 2);
      // ball
      circle(x + w * 0.62, y + h * 0.62, 5 * s + 1, rgb("#f6efdd"));
      // scoreboard
      fillRect(x + w * 0.3, y + h * 0.06, w * 0.4, h * 0.16, rgb("#1c1a16"));
      fillRect(x + w * 0.32, y + h * 0.08, w * 0.18, h * 0.12, rgb("#2f5d8a"));
      fillRect(x + w * 0.5, y + h * 0.08, w * 0.18, h * 0.12, rgb("#a3251f"));
      break;
    }
    case "racecar": {
      skyBands(x, y, w, h, "#e8dcc0", "#c9b98d", "#8a8a7a");
      // track curve
      line(x, y + h * 0.78, x + w * 0.4, y + h * 0.55, rgb("#3a3a3a"), 8);
      line(x + w * 0.4, y + h * 0.55, x + w, y + h * 0.62, rgb("#3a3a3a"), 8);
      for (let i = 0; i < 7; i++) fillRect(x + w * (0.05 + i * 0.13), y + h * 0.72 - i * h * 0.02, 8, 2, rgb("#f6efdd"));
      // car
      const carX = x + w * 0.42, carY = y + h * 0.42;
      poly([[carX, carY + 8 * s], [carX + w * 0.34, carY + 8 * s], [carX + w * 0.3, carY - 2 * s], [carX + w * 0.08, carY - 2 * s]], rgb("#a3251f"));
      fillRect(carX + w * 0.1, carY - 8 * s, w * 0.12, 7 * s, rgb("#a3251f"));
      circle(carX + w * 0.08, carY + 10 * s, 5 * s + 1, rgb("#1c1a16"));
      circle(carX + w * 0.28, carY + 10 * s, 5 * s + 1, rgb("#1c1a16"));
      // checkered flag
      for (let r = 0; r < 3; r++) for (let cI = 0; cI < 4; cI++) {
        if ((r + cI) % 2 === 0) fillRect(x + w * 0.78 + cI * 5, y + h * 0.1 + r * 5, 5, 5, rgb("#1c1a16"));
      }
      line(x + w * 0.78, y + h * 0.08, x + w * 0.78, y + h * 0.4, rgb("#1c1a16"), 2);
      break;
    }
    default: {
      skyBands(x, y, w, h, "#e8dcc0", "#d8cfae", "#a89a72");
      circle(x + w * 0.5, y + h * 0.45, Math.min(w, h) * 0.22, accent);
      break;
    }
  }
  rectStroke(x, y, w, h, rgb("#1c1a16"), 1);
}

// Simplified continent outlines (lon, lat), stylised.
const CONTINENTS: [number, number][][] = [
  [[-168, 66], [-158, 58], [-152, 60], [-140, 60], [-130, 54], [-125, 49], [-124, 42], [-120, 34], [-114, 29], [-108, 25], [-105, 20], [-97, 16], [-94, 17], [-90, 14], [-86, 12], [-83, 9], [-80, 8], [-77, 8], [-79, 9], [-82, 27], [-81, 31], [-76, 35], [-74, 40], [-70, 42], [-66, 45], [-60, 47], [-55, 52], [-60, 55], [-65, 60], [-68, 58], [-78, 62], [-85, 66], [-92, 66], [-95, 69], [-110, 68], [-125, 70], [-140, 70], [-155, 71], [-165, 68]],
  [[-58, 64], [-52, 60], [-43, 60], [-40, 65], [-32, 68], [-22, 70], [-20, 74], [-25, 78], [-35, 80], [-50, 80], [-58, 76], [-62, 72]],
  [[-79, 9], [-77, 4], [-80, -3], [-81, -6], [-77, -12], [-72, -18], [-70, -23], [-70, -30], [-72, -37], [-73, -44], [-74, -50], [-70, -54], [-66, -55], [-68, -50], [-65, -45], [-62, -40], [-58, -35], [-52, -32], [-48, -28], [-41, -23], [-38, -17], [-35, -9], [-35, -6], [-40, -3], [-44, -2], [-50, 0], [-53, 4], [-58, 6], [-62, 9], [-68, 11], [-72, 12], [-76, 10]],
  [[-17, 15], [-17, 21], [-15, 27], [-10, 31], [-5, 35], [0, 36], [10, 37], [11, 34], [20, 32], [25, 32], [30, 31], [32, 31], [35, 28], [37, 22], [39, 18], [41, 12], [43, 11], [46, 11], [51, 12], [51, 10], [48, 5], [44, 0], [42, -4], [40, -10], [36, -18], [33, -26], [28, -33], [20, -35], [17, -32], [15, -27], [13, -20], [12, -15], [13, -10], [12, -6], [9, -1], [9, 4], [-8, 4], [-13, 8], [-17, 12]],
  [[-10, 36], [-9, 38], [-9, 43], [-2, 44], [-1, 46], [-4, 48], [-2, 50], [0, 51], [3, 53], [5, 53], [8, 54], [8, 57], [10, 59], [5, 60], [5, 62], [12, 64], [18, 69], [25, 71], [30, 70], [35, 67], [40, 66], [40, 64], [35, 60], [30, 60], [28, 59], [24, 58], [21, 55], [19, 54], [15, 54], [12, 54], [10, 52], [14, 50], [18, 50], [20, 48], [23, 46], [19, 44], [15, 44], [12, 44], [8, 44], [3, 43], [0, 40], [-2, 37], [-6, 36]],
  [[30, 60], [35, 64], [40, 67], [50, 69], [60, 69], [70, 72], [80, 73], [90, 75], [100, 76], [110, 74], [120, 73], [130, 72], [140, 72], [150, 70], [158, 66], [162, 60], [158, 55], [150, 59], [142, 54], [140, 50], [135, 45], [130, 42], [127, 40], [126, 38], [122, 38], [120, 32], [122, 28], [118, 25], [112, 22], [108, 18], [105, 10], [103, 8], [100, 7], [98, 10], [94, 16], [92, 21], [89, 22], [86, 20], [82, 17], [80, 13], [77, 8], [76, 10], [73, 16], [70, 20], [66, 25], [62, 25], [58, 26], [56, 27], [54, 26], [52, 26], [50, 29], [48, 30], [44, 29], [42, 27], [40, 22], [38, 20], [35, 28], [34, 29], [33, 31], [30, 36], [28, 40], [27, 41], [26, 38], [23, 36], [23, 40], [26, 42], [28, 45], [30, 46], [32, 48], [30, 52], [28, 55], [30, 58]],
  [[114, -22], [114, -30], [115, -35], [118, -35], [124, -33], [129, -32], [132, -32], [135, -35], [138, -35], [140, -38], [145, -38], [150, -37], [153, -32], [153, -27], [150, -22], [146, -19], [142, -15], [142, -11], [137, -12], [135, -15], [132, -12], [130, -13], [127, -14], [124, -15], [122, -17], [118, -20]],
  [[-5, 50], [-3, 53], [-5, 56], [-3, 58], [-1, 57], [0, 53], [1, 51]],
  [[130, 31], [132, 33], [134, 34], [136, 35], [138, 35], [140, 36], [141, 38], [141, 41], [142, 44], [140, 42], [139, 38], [137, 37], [135, 34], [132, 33]],
  [[167, -45], [170, -42], [174, -41], [177, -38], [178, -38], [176, -40], [173, -41], [170, -43], [167, -46]],
];

function drawMap(mx: number, my: number, mw: number, mh: number, stories: any[]): void {
  fillRect(mx, my, mw, mh, rgb("#c3d4de"));
  const proj = (lon: number, lat: number): [number, number] => [
    mx + ((lon + 180) / 360) * mw,
    my + ((85 - lat) / 145) * mh,
  ];
  for (const cont of CONTINENTS) {
    poly(cont.map(([lo, la]) => proj(lo, la)), rgb("#e3d3a8"));
  }
  // graticule
  for (let lo = -150; lo <= 150; lo += 30) {
    const [x1, y1] = proj(lo, 85), [x2, y2] = proj(lo, -60);
    line(x1, y1, x2, y2, rgb("#9fb4c0"), 0.5);
  }
  for (let la = -30; la <= 60; la += 30) {
    const [x1, y1] = proj(-180, la), [x2, y2] = proj(180, la);
    line(x1, y1, x2, y2, rgb("#9fb4c0"), 0.5);
  }
  rectStroke(mx, my, mw, mh, INK, 1);
  // pins: numbered for leads, dots for the rest
  const seen = new Map<string, number>();
  for (const s of stories) {
    const key = s.lon + "," + s.lat;
    const k = (seen.get(key) ?? 0) + 1;
    seen.set(key, k);
    const [px, py] = proj(s.lon + (k - 1) * 3.5 - 3.5, s.lat + (k - 1) * 1.5);
    if (s.lead) {
      circle(px, py, 8, RED);
      circleStroke(px, py, 8, rgb("#f6efdd"), 1);
      drawTextAlign(px, py + 3.2, String(s.n), 10.5, rgb("#f6efdd"), "bold", "center");
    } else {
      circle(px, py, 2.2, NAVY);
    }
  }
}


// ---------------------------------------------------------------------------
// Layout — numbers-led front page (variant 2).
// Vertical budget (1024): masthead 112, region 26, numbers 56, timeline 32,
// big leads 212, grid 198, also-on 177, bottom 132, footer 33. Gaps are
// 4-6px. Total lands just under 1024; render() asserts the final y.
// ---------------------------------------------------------------------------

// STORY_DATA is injected below.
const M = 26;                 // side margin
const CW = W - 2 * M;         // content width = 972
const GRAY = rgb("#5a544a");
const LIGHT = rgb("#e9e2cd");

const TAG_COLOR: Record<string, string> = {
  OFFICIAL: "#2f5d8a", CONFIRMED: "#2f7a3a", REPORTED: "#8a6d1f", CLAIM: "#a3251f",
};
const NUM_COLOR = ["#2f7a3a", "#2f7a3a", "#2f7a3a", "#2f7a3a", "#a3251f", "#1d3a5c"];

function tagChip(x: number, y: number, tag: string, size = 9.5): number {
  const col = rgb(TAG_COLOR[tag] ?? "#5a544a");
  const w = textWidth(tag, size, "bold", 0.5) + 9;
  rrect(x, y, w, 13, 2, col);
  drawText(x + 4.5, y + 10, tag, size, rgb("#f6efdd"), "bold", 0.5);
  return w;
}

function drawMasthead(): number {
  let y = 6;
  drawText(M, y + 12, STORY_DATA.kicker, 14, INK, "bold", 2);
  drawTextAlign(M + CW, y + 12, "44 STORIES · 10 REGIONS · 13 SCENES", 12.5, GRAY, "bold", "right", 1);
  y += 20;
  hline(M, y, CW, INK, 2);
  y += 6;
  drawTextAlign(M + CW / 2, y + 50, STORY_DATA.dateLabel, 52, INK, "bold", "center", 0.5);
  y += 58;
  drawTextAlign(M + CW / 2, y + 12, STORY_DATA.countsLine, 13.5, INK, "bold", "center", 1);
  y += 16;
  hline(M, y, CW, INK, 2);
  hline(M, y + 4, CW, INK, 1);
  return y + 8;
}

function drawRegionBar(y: number): number {
  const gap = 3;
  const cw = (CW - gap * (STORY_DATA.regions.length - 1)) / STORY_DATA.regions.length;
  let x = M;
  for (const r of STORY_DATA.regions) {
    const col = rgb(r.color);
    fillRect(x, y, cw, 26, col);
    drawTextAlign(x + cw / 2, y + 17.5, r.short + " " + r.count, 11.5, rgb("#f6efdd"), "bold", "center", 0.3);
    x += cw + gap;
  }
  return y + 26;
}

function drawNumbers(y: number): number {
  const Hh = 54;
  fillRect(M, y, CW, Hh, LIGHT);
  hline(M, y, CW, INK, 1.5);
  hline(M, y + Hh, CW, INK, 1.5);
  const cw = CW / STORY_DATA.numbers.length;
  STORY_DATA.numbers.forEach((n, i) => {
    const cx = M + cw * i + cw / 2;
    drawTextAlign(cx, y + 25, n.value, 24, rgb(NUM_COLOR[i]), "bold", "center");
    const lines = wrapText(n.label, 10.5, "regular", cw - 16, 2);
    lines.forEach((ln, li) => drawTextAlign(cx, y + 39 + li * 11, ln, 10.5, INK, "regular", "center"));
    if (i > 0) vline(M + cw * i, y + 7, Hh - 14, rgb("#b9ad8e"), 1);
  });
  return y + Hh;
}

function drawTimeline(y: number): number {
  const Hh = 36;
  drawText(M, y + 11, "THE DAY IN UTC", 11, INK, "bold", 1.5);
  const x0 = M + 118;
  const cw = (CW - 96) / STORY_DATA.timeline.length;
  STORY_DATA.timeline.forEach((t, i) => {
    const x = x0 + cw * i;
    drawText(x, y + 12, t.time, 12.5, RED, "bold");
    const lines = wrapText(t.label, 10, "regular", cw - 10, 2);
    lines.forEach((ln, li) => drawText(x, y + 23 + li * 10, ln, 10, INK, "regular"));
    if (i > 0) vline(x - 5, y + 3, Hh - 6, rgb("#b9ad8e"), 1);
  });
  hline(M, y + Hh, CW, INK, 1);
  return y + Hh;
}

function drawBigLeads(y: number): number {
  const Hh = 212;
  const cols = STORY_DATA.stories.filter((s) => s.lead && s.n <= 3);
  const cw = (CW - 24) / 3;
  cols.forEach((s, i) => {
    const x = M + i * (cw + 12);
    const top = y;
    drawScene(s.scene, x, top, cw, 68, rgb("#2f5d8a"));
    circle(x + 14, top + 14, 11, RED);
    drawTextAlign(x + 14, top + 17.8, String(s.n), 13, rgb("#f6efdd"), "bold", "center");
    let cy = top + 68 + 14;
    drawText(x, cy, s.place, 11, INK, "bold", 1);
    tagChip(x + cw - textWidth(s.evidence, 9.5, "bold", 0.5) - 9, cy - 12, s.evidence);
    cy += 4;
    const hl = wrapText(s.headline, 21, "bold", cw, 3);
    hl.forEach((ln) => { cy += 22; drawText(x, cy, ln, 21, INK, "bold"); });
    cy += 5;
    const deck = wrapText(s.deck, 12, "regular", cw, 2);
    deck.forEach((ln) => { cy += 13.5; drawText(x, cy, ln, 12, INK, "regular"); });
    if (s.why) {
      cy += 3;
      const why = wrapText("WHY IT MATTERS: " + s.why, 11, "regular", cw, 2);
      why.forEach((ln, li) => {
        cy += 12;
        if (li === 0) {
          const pre = "WHY IT MATTERS: ";
          drawText(x, cy, pre, 11, RED, "bold");
          drawText(x + textWidth(pre, 11, "bold"), cy, ln.slice(pre.length), 11, INK, "regular");
        } else {
          drawText(x, cy, ln, 11, INK, "regular");
        }
      });
    }
    if (i < 2) vline(x + cw + 6, top, Hh, rgb("#b9ad8e"), 1);
  });
  return y + Hh;
}

function drawGrid(y: number): number {
  const Hh = 187;
  const items = STORY_DATA.stories.filter((s) => s.lead && s.n >= 4);
  const gap = 5;
  const cw = (CW - gap * 4) / 5;
  const rowH = (Hh - gap) / 2;
  items.forEach((s, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    const x = M + col * (cw + gap);
    const top = y + row * (rowH + gap);
    drawScene(s.scene, x, top, cw, 34, rgb("#2f5d8a"));
    circle(x + 11, top + 11, 8.5, RED);
    drawTextAlign(x + 11, top + 14.2, String(s.n), 10.5, rgb("#f6efdd"), "bold", "center");
    let cy = top + 34 + 12;
    drawText(x, cy, s.place, 9.5, INK, "bold", 0.8);
    const tagW = textWidth(s.evidence, 8.5, "bold", 0.3);
    drawText(x + cw - tagW, cy, s.evidence, 8.5, rgb(TAG_COLOR[s.evidence]), "bold", 0.3);
    cy += 3;
    const hl = wrapText(s.headline, 13, "bold", cw, 3);
    hl.forEach((ln) => { cy += 14; drawText(x, cy, ln, 13, INK, "bold"); });
  });
  return y + Hh;
}

function drawAlsoOn(y: number): number {
  const rest = STORY_DATA.stories.filter((s) => !s.lead);
  drawText(M, y + 12, "ALSO ON FRIDAY 27 NOVEMBER", 13.5, INK, "bold", 1);
  drawTextAlign(M + CW, y + 12, rest.length + " MORE STORIES", 12, RED, "bold", "right", 1);
  y += 18;
  hline(M, y, CW, INK, 1);
  y += 5;
  const cols = 3;
  const cw = (CW - 24) / cols;
  const perCol = Math.ceil(rest.length / cols);
  for (let c = 0; c < cols; c++) {
    const x = M + c * (cw + 12);
    const chunk = rest.slice(c * perCol, (c + 1) * perCol);
    chunk.forEach((s, i) => {
      const ly = y + i * 12.5 + 11;
      drawText(x, ly, String(s.n), 12, RED, "bold");
      drawText(x + 24, ly, s.short, 12, INK, "regular");
    });
  }
  return y + perCol * 12.5 + 5;
}

function drawBottom(y: number): number {
  const Hh = 130;
  const mapW = 330;
  drawText(M, y + 12, "WHERE IT HAPPENED", 11.5, INK, "bold", 1);
  drawTextAlign(M + mapW, y + 12, "PINS = STORIES", 10, GRAY, "bold", "right", 0.5);
  drawMap(M, y + 18, mapW, Hh - 20, STORY_DATA.stories);
  const dx = M + mapW + 16;
  const dw = CW - mapW - 16;
  fillRect(dx, y + 4, dw, Hh - 4, rgb("#fbf6e8"));
  rectStroke(dx, y + 4, dw, Hh - 4, RED, 1.5);
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let cy = y + 4 + 13;
  drawText(dx + 10, cy, "DATE CHECK", 13, RED, "bold", 1);
  cy += 12;
  drawText(dx + 10, cy, "Every story on this page happened, or was first reported, on Friday 27 November 2026 (UTC).", 11, INK, "regular");
  cy += 12;
  drawText(dx + 10, cy, "LEFT OUT — THESE HAPPENED EARLIER:", 10.5, INK, "bold", 0.5);
  cy += 11;
  for (const lo of STORY_DATA.dateCheck.left_out) {
    const [yy, mm, dd] = lo.true_date.split("-");
    drawText(dx + 10, cy, lo.item + " — " + Number(dd) + " " + MONTHS[Number(mm) - 1] + " " + yy, 10.5, INK, "regular");
    cy += 10.5;
  }
  cy += 0.5;
  drawText(dx + 10, cy, "NOT YET:", 10.5, INK, "bold", 0.5);
  cy += 11;
  for (const ny of STORY_DATA.dateCheck.not_yet) {
    drawText(dx + 10, cy, ny.item + " — " + ny.note.split(";")[0], 10.5, INK, "regular");
    cy += 10.5;
  }
  return y + Hh;
}

function drawFooter(y: number): number {
  const legend = "HOW SURE:  OFFICIAL = on the record   ·   CONFIRMED = two or more wires   ·   REPORTED = named outlet   ·   CLAIM = one side's account, unverified";
  drawText(M, y + 11, legend, 10, GRAY, "regular");
  // Sources run in two columns, split at the character-balanced point so
  // all 32 wires are named.
  const srcs = STORY_DATA.sources;
  let split = 1, bestDiff = Infinity;
  for (let k = 1; k < srcs.length; k++) {
    const a = 9 + srcs.slice(0, k).join(" · ").length;
    const b = srcs.slice(k).join(" · ").length;
    const dd = Math.abs(a - b);
    if (dd < bestDiff) { bestDiff = dd; split = k; }
  }
  const colTexts = [
    "SOURCES: " + srcs.slice(0, split).join(" · "),
    srcs.slice(split).join(" · "),
  ];
  colTexts.forEach((t, ci) => {
    const x = M + ci * (CW / 2 + 8);
    const lines = wrapText(t, 9, "regular", CW / 2 - 8, 4);
    lines.forEach((ln, i) => drawText(x, y + 22 + i * 10.5, ln, 9, GRAY, "regular"));
  });
  return y + 22 + 4 * 10.5;
}

function render(): void {
  fillRect(0, 0, W, H, PAPER);
  let y = drawMasthead();
  y = drawRegionBar(y + 3);
  y = drawNumbers(y + 3);
  y = drawTimeline(y + 3);
  y = drawBigLeads(y + 3);
  y = drawGrid(y + 3);
  y = drawAlsoOn(y + 3);
  y = drawBottom(y + 1);
  y = drawFooter(y);
  if (y > H - 2) throw new Error("layout overflow: final y=" + y);
}

const STORY_DATA = {"dateLabel": "Friday 27 November 2026", "kicker": "THE WORLD IN ONE DAY", "countsLine": "44 STORIES · 10 REGIONS · 13 ILLUSTRATED SCENES · ALL DATED 27 NOV 2026", "stories": [{"n": 1, "lead": true, "region": "Middle East", "place": "STRAIT OF HORMUZ", "headline": "IRGC says a tanker hit a mine and exploded north of Ghavam Island", "short": "IRGC says a tanker hit a mine and exploded …", "deck": "Iran's Revolutionary Guard Navy said on Friday morning that an oil tanker exploded after striking a naval mine north of Ghavam Island in the Strait of Hormuz, and that a second tanker attempting the same route was forced to turn back. The claim named no vessel, flag, cargo or casualties and has not been independently verified; no UKMTO notice or CENTCOM response was reported.", "why": "The latest in a near-daily run of IRGC mine claims in the strait, and the day's sharpest Hormuz flashpoint — unverified, and labelled as such.", "evidence": "CLAIM", "source": "IRGC via Fars / Anadolu Agency", "time": null, "scene": "ship", "lon": 56.3, "lat": 26.6}, {"n": 2, "lead": true, "region": "Russia-Ukraine", "place": "UKRAINE", "headline": "Russia launches 155 drones overnight; six killed across six regions", "short": "Russia launches 155 drones overnight; six …", "deck": "Ukraine's Air Force said Russia launched 155 drones overnight into Friday, 83 of them jet-powered, and that air defences had downed or suppressed 110 by 08:00 Kyiv time. Officials reported six people killed and 25 injured, and power cuts in six regions.", "why": "The largest overnight drone wave reported that day, and the casualty toll that opens the 27 Nov war picture.", "evidence": "REPORTED", "source": "Ukrainian Air Force", "time": "2026-11-27T06:00:00Z", "scene": "drones", "lon": 32.0, "lat": 49.0}, {"n": 3, "lead": true, "region": "Oceania", "place": "WELLINGTON", "headline": "New Zealand election ends deadlocked as coalition falls one seat short", "short": "New Zealand election ends deadlocked as …", "deck": "The final count showed National, ACT and New Zealand First with 65 seats in the 130-seat parliament, one short of the 66 needed for a majority. National fell to 40 seats after special votes; Labour won 36 and the new centrist Opportunity Party won seven, leaving it as kingmaker.", "why": "The day's biggest political story in the region: no bloc has a majority and a first-time party decides the government.", "evidence": "CONFIRMED", "source": "AP", "time": "2026-11-27T01:00:00Z", "scene": "parliament", "lon": 174.8, "lat": -41.3}, {"n": 4, "lead": true, "region": "North America", "place": "NEW YORK", "headline": "Wall Street caps best week in 19 months as AI rally returns", "short": "Wall Street caps best week in 19 months as …", "deck": "The S&P 500 rose 1.6% to 7,297.49 in a holiday-shortened session, a 5.6% weekly gain — its best since April 2025. The Dow added 5.5% on the week, its best since 2022, and the Nasdaq 6.7%.", "why": "The biggest US market story of the day: a sharp rebound from last week's sell-off, with the index still about 10% below its October all-time high.", "evidence": "CONFIRMED", "source": "AP", "time": "2026-11-27T18:00:00Z", "scene": "market", "lon": -74.0, "lat": 40.7}, {"n": 5, "lead": true, "region": "East Asia", "place": "SEOUL", "headline": "Kospi surges 4.34% to 4,915.68 as Samsung and SK hynix lead rally", "short": "Kospi surges 4.34% to 4,915.68 as Samsung …", "deck": "The Kospi closed up 204.47 points, or 4.34%, at 4,915.68 on hopes of expanded market-stabilisation measures; Samsung Electronics rose 4.55% and SK hynix 5.41%, while the Kosdaq jumped 8.13%.", "why": "Biggest Kospi move of the day in Asia; a 4%+ jump on a major index after a volatile week.", "evidence": "CONFIRMED", "source": "Korea JoongAng Daily", "time": "2026-11-27T06:30:00Z", "scene": "kospi", "lon": 127.0, "lat": 37.5}, {"n": 6, "lead": true, "region": "Latin America", "place": "BRASILIA", "headline": "Lula names banker Trabuco finance chief; real and stocks surge", "short": "Lula names banker Trabuco finance chief …", "deck": "President Luiz Inacio Lula da Silva named Bradesco chairman Luiz Carlos Trabuco, 75, as finance minister for his fourth term. The real strengthened as much as 4.7% to 5.47 per dollar and the Bovespa jumped as much as 3.9% on Friday, extending Thursday's 6% rally.", "why": "The market-friendly pick calmed weeks of investor fear over Brazil's fiscal direction after Lula's re-election; public debt sits near 83% of GDP.", "evidence": "CONFIRMED", "source": "Reuters", "time": null, "scene": "bank", "lon": -47.9, "lat": -15.8}, {"n": 7, "lead": true, "region": "Europe", "place": "MADRID", "headline": "Sanchez vows to defy polls as Spain's campaign ends before Sunday vote", "short": "Sanchez vows to defy polls as Spain's …", "deck": "Prime Minister Pedro Sanchez said he was convinced he would win a left-wing majority in Sunday's snap general election despite polls favouring a People's Party–Vox coalition. Parties held closing rallies on Friday evening; campaigning is banned on Saturday, a legal day of reflection.", "why": "Spain votes on Sunday in an election that could end eight years of Socialist-led government and shift the EU's political balance.", "evidence": "CONFIRMED", "source": "Reuters", "time": null, "scene": "ballot", "lon": -3.7, "lat": 40.4}, {"n": 8, "lead": true, "region": "Africa", "place": "EAST DARFUR", "headline": "RSF raids kill at least 14 in Darfur and Kordofan, rights group says", "short": "RSF raids kill at least 14 in Darfur and …", "deck": "The Sudanese Observatory for Human Rights said at least 14 people were killed in Rapid Support Forces attacks: 12 in villages in Yassin locality, East Darfur, over three consecutive days, and two in West Kordofan. It said five villages were burned and farms and food crops destroyed, forcing mass displacement. The RSF did not immediately comment.", "why": "The day's deadliest reported toll in Sudan's war, after three days of raids on named villages.", "evidence": "REPORTED", "source": "Anadolu Agency", "time": null, "scene": "village", "lon": 26.0, "lat": 12.0}, {"n": 9, "lead": true, "region": "Middle East", "place": "GAZA CITY", "headline": "Son of Hamas chief survives Israeli strike on Gaza apartment", "short": "Son of Hamas chief survives Israeli strike …", "deck": "Izzeldeen al-Hayya, the last surviving son of Hamas chief Khalil al-Hayya, survived a dawn airstrike on a residential apartment in Gaza City's Rimal neighbourhood on Friday, senior Hamas official Basem Naim told Reuters. Several people, including Hayya's daughter-in-law, were wounded; there were no deaths. The Israeli military had no immediate comment.", "why": "A strike on the Hamas leader's family days after Hamas warned of retaliation for Israeli attacks that killed at least 10 people in Gaza — a direct test of the fragile ceasefire.", "evidence": "CONFIRMED", "source": "Reuters", "time": "2026-11-27T14:23:00Z", "scene": "apartment", "lon": 34.5, "lat": 31.5}, {"n": 10, "lead": true, "region": "South Asia", "place": "NEW DELHI", "headline": "Cabinet clears bill to expand Lok Sabha by 50% and fast-track women's quota", "short": "Cabinet clears bill to expand Lok Sabha by …", "deck": "The Union Cabinet approved a fresh Constitution Amendment Bill linking 33% women's reservation to delimitation, raising Lok Sabha seats in every state by 50% and freezing inter-state proportions until 2051. The bill needs a two-thirds majority and is expected at a special sitting from 30 November.", "why": "Would reshape India's parliament ahead of the 2029 election; an earlier version failed in April.", "evidence": "CONFIRMED", "source": "Reuters", "time": "2026-11-27T07:30:00Z", "scene": "delhi", "lon": 77.2, "lat": 28.6}, {"n": 11, "lead": true, "region": "East Asia", "place": "SEOUL", "headline": "South Korea returns six North Koreans found adrift; seventh chooses to stay", "short": "South Korea returns six North Koreans found …", "deck": "Six North Korean fishermen were repatriated by sea after their boat was found drifting off Ulleung Island on 3 November. Their vessel crossed the Northern Limit Line under its own power at 8:33 a.m. local time; a seventh crew member chose to remain in the South.", "why": "Rare inter-Korean humanitarian handover, arranged via the UN Command after Pyongyang cut direct hotlines.", "evidence": "OFFICIAL", "source": "Reuters", "time": null, "scene": "boat", "lon": 128.5, "lat": 38.3}, {"n": 12, "lead": true, "region": "Oceania", "place": "MELBOURNE", "headline": "North Melbourne seal AFLW three-peat with 44-18 grand final win", "short": "North Melbourne seal AFLW three-peat with …", "deck": "North Melbourne beat Melbourne 6.8 (44) to 2.6 (18) at Ikon Park in rain, the first three-peat in AFLW history. Captain Jasmine Garner won a second grand-final best-on-ground medal with 26 disposals, in front of 12,659 fans.", "why": "First three-peat in AFLW history, won in the rain in front of a sold-out Ikon Park.", "evidence": "CONFIRMED", "source": "AFL", "time": null, "scene": "football", "lon": 145.0, "lat": -37.8}, {"n": 13, "lead": true, "region": "Middle East", "place": "LUSAIL", "headline": "Antonelli tops both Qatar practice sessions as Mercedes dominate", "short": "Antonelli tops both Qatar practice sessions …", "deck": "Newly crowned world champion Kimi Antonelli set the pace in both practice sessions for the Qatar Grand Prix at Lusail, fastest in FP1 at 1:23.217 and again in FP2 at 1:23.077, with Mercedes team-mate George Russell second in both. FP2 was extended after two red flags.", "why": "The new world champion sweeps Friday running at the penultimate round; Mercedes one-two in both sessions.", "evidence": "CONFIRMED", "source": "Formula 1 / Reuters", "time": null, "scene": "racecar", "lon": 51.5, "lat": 25.5}, {"n": 14, "lead": false, "region": "North America", "place": "NEW YORK", "headline": "SpaceX jumps 4.8% on Musk's annual share-gift pledge", "short": "SpaceX jumps 4.8% on Musk's annual …", "deck": "SpaceX shares rose 4.8% to $133.59 after Elon Musk said he would donate another share to every US child each year, on top of the FCC's authorisation to deploy up to one million AI data-centre satellites in space.", "why": null, "evidence": "CONFIRMED", "source": "Motley Fool", "time": "2026-11-27T18:00:00Z", "scene": null, "lon": -73.0, "lat": 41.2}, {"n": 15, "lead": false, "region": "North America", "place": "NEW YORK", "headline": "Gold rebounds above $3,650 after 15-month low", "short": "Gold rebounds above $3,650 after 15-month …", "deck": "Spot gold climbed about 2.3% to $3,650 an ounce in early trading and held near $3,668 by the European close, rebounding from Wednesday's 15-month low near $3,427 as tech stocks steadied.", "why": null, "evidence": "CONFIRMED", "source": "FinanceFeeds", "time": "2026-11-27T06:45:00Z", "scene": null, "lon": -74.5, "lat": 40.2}, {"n": 16, "lead": false, "region": "North America", "place": "NEW YORK", "headline": "Black Friday online sales top $9.7bn by evening, on track past $13bn", "short": "Black Friday online sales top $9.7bn by …", "deck": "US online spending reached $9.7 billion by 6:30 p.m. ET, up 12.8% on last year, Adobe Analytics said, with the day's final total expected between $13 billion and $13.4 billion. Salesforce counted $5.9 billion in the US in the first half of the day.", "why": null, "evidence": "CONFIRMED", "source": "Reuters", "time": "2026-11-27T23:30:00Z", "scene": null, "lon": -73.5, "lat": 41.0}, {"n": 17, "lead": false, "region": "Latin America", "place": "CARTAGENA", "headline": "Colombian police free 76 hostages after 17-hour supermarket siege", "short": "Colombian police free 76 hostages after …", "deck": "Security forces stormed an Exito supermarket in Cartagena in the early hours of Friday and freed all 76 hostages after a 17-hour standoff with armed gunmen. The gang leader holding them was killed in the operation.", "why": null, "evidence": "CONFIRMED", "source": "BBC", "time": "2026-11-27T01:04:00Z", "scene": null, "lon": -75.5, "lat": 10.4}, {"n": 18, "lead": false, "region": "Latin America", "place": "MEXICO CITY", "headline": "Mexico files formal complaint with US over DEA tip line", "short": "Mexico files formal complaint with US over …", "deck": "President Claudia Sheinbaum said Mexico lodged a formal complaint after the US Drug Enforcement Administration opened anonymous tip lines in Sinaloa seeking reports on cartel members and corrupt officials. Foreign Minister Juan Ramon de la Fuente raised it with the US ambassador.", "why": null, "evidence": "CONFIRMED", "source": "Reuters", "time": null, "scene": null, "lon": -99.1, "lat": 19.4}, {"n": 19, "lead": false, "region": "Latin America", "place": "SANTIAGO", "headline": "Chile seeks $80m Apple fine over App Store dominance", "short": "Chile seeks $80m Apple fine over App Store …", "deck": "Chile's competition authority asked the antitrust court to fine Apple about $80 million — 30% of sales from the affected product lines — and order corrective measures, accusing it of abusing its dominant position in iOS app distribution and in-app payments since at least 2019.", "why": null, "evidence": "CONFIRMED", "source": "Reuters", "time": "2026-11-27T14:32:00Z", "scene": null, "lon": -70.7, "lat": -33.4}, {"n": 20, "lead": false, "region": "Europe", "place": "BRUSSELS", "headline": "EU leaders end marathon budget summit with no deal", "short": "EU leaders end marathon budget summit with …", "deck": "A special European Council ended in the early hours of Friday without agreement on the EU's 2028–2034 budget, after nearly 15 hours of talks. Germany tied its support to all 27 states sharing the cost of a new Ukraine loan, and Italy's Giorgia Meloni said Rome would not accept paying more to receive less. Leaders meet again on 17–18 December.", "why": null, "evidence": "CONFIRMED", "source": "Xinhua", "time": null, "scene": null, "lon": 4.4, "lat": 50.9}, {"n": 21, "lead": false, "region": "Europe", "place": "BRUSSELS", "headline": "France and Germany clash over €92bn EU defence budget", "short": "France and Germany clash over €92bn EU …", "deck": "Paris and Berlin are split over the EU's next defence budget, with France insisting the funds go only to European-made weapons while Germany argues capitals should choose their own suppliers. The proposed defence allocation has been cut from €131 billion to €92 billion.", "why": null, "evidence": "REPORTED", "source": "Dealroom", "time": "2026-11-27T15:04:00Z", "scene": null, "lon": 4.9, "lat": 50.6}, {"n": 22, "lead": false, "region": "Europe", "place": "LONDON", "headline": "Russian sabotage in Europe up 16%, think tank finds", "short": "Russian sabotage in Europe up 16%, think …", "deck": "Russian sabotage incidents in Europe rose 16% in the year to September 2026, the International Institute for Strategic Studies said, with increasingly skilled operatives using more complex explosive methods — including an attempted drone attack at Leipzig airport in August.", "why": null, "evidence": "REPORTED", "source": "The Independent", "time": "2026-11-27T13:30:00Z", "scene": null, "lon": -0.1, "lat": 51.5}, {"n": 23, "lead": false, "region": "Europe", "place": "RIGA", "headline": "Latvia and Estonia scramble NATO jets as drone alerts sound", "short": "Latvia and Estonia scramble NATO jets as …", "deck": "An unidentified drone briefly entered Latvian airspace near Ludza in the early hours, prompting NATO Baltic Air Policing jets to scramble and Latvia to launch an interceptor drone. Hours later Estonia warned six southeastern counties of a possible drone threat and NATO jets took off there too; no Estonian airspace violation was reported.", "why": null, "evidence": "CONFIRMED", "source": "Latvian Armed Forces via ERR / Reuters", "time": "2026-11-27T00:30:00Z", "scene": null, "lon": 24.1, "lat": 56.9}, {"n": 24, "lead": false, "region": "Europe", "place": "LONDON", "headline": "FTSE 100 climbs 0.84% to 10,698.81, best week in eight months", "short": "FTSE 100 climbs 0.84% to 10,698.81, best …", "deck": "The FTSE 100 ended up 0.8% at 10,698.81, its biggest weekly gain in about eight months, led by miners and banks as copper prices surged and investors welcomed the Bank of England's plans to ease capital requirements for UK-focused lenders. The FTSE 250 rose 0.9% to 24,314.72.", "why": null, "evidence": "CONFIRMED", "source": "Reuters", "time": "2026-11-27T16:30:00Z", "scene": null, "lon": -0.6, "lat": 51.2}, {"n": 25, "lead": false, "region": "Russia-Ukraine", "place": "KYIV", "headline": "Zelenskyy tells BBC the US is too focused on the Middle East and too slow on Patriots", "short": "Zelenskyy tells BBC the US is too focused …", "deck": "In a BBC interview broadcast on Friday, President Volodymyr Zelenskyy said delays in Patriot interceptor deliveries were costing Ukrainian lives, called President Trump's description of Vladimir Putin as a 'friend' strange, and said peace talks were expected to resume in December.", "why": null, "evidence": "OFFICIAL", "source": "BBC", "time": null, "scene": null, "lon": 30.5, "lat": 50.4}, {"n": 26, "lead": false, "region": "Russia-Ukraine", "place": "UKRAINE", "headline": "Ukraine says its Blysk laser downed a jet-powered Russian drone in combat first", "short": "Ukraine says its Blysk laser downed a …", "deck": "Ukraine's defence-tech cluster Brave1 told AFP on Friday that a laser system had intercepted a jet-powered Russian Geran drone, the first such combat interception. The 4kW Blysk system, built by Carmine Sky, was guarding critical infrastructure; Brave1 cautioned it is not ready for mass deployment.", "why": null, "evidence": "REPORTED", "source": "AFP", "time": null, "scene": null, "lon": 33.0, "lat": 48.5}, {"n": 27, "lead": false, "region": "Russia-Ukraine", "place": "KYIV", "headline": "Zelenskyy says Ukraine hit military and oil sites in 11 Russian regions in a week", "short": "Zelenskyy says Ukraine hit military and oil …", "deck": "President Volodymyr Zelenskyy said on Friday that Ukrainian forces had struck military and oil facilities in 11 Russian regions and the Black Sea over the past week, including overnight strikes on a Transneft facility in Bashkortostan, a refinery at Slavyansk-on-Kuban, Marinovka airfield and a fertiliser plant in Stavropol.", "why": null, "evidence": "REPORTED", "source": "Kyiv Independent", "time": null, "scene": null, "lon": 31.0, "lat": 50.0}, {"n": 28, "lead": false, "region": "Africa", "place": "TUNIS", "headline": "Tunisia rights group says 30 prisoners died in 'inhumane' summer conditions", "short": "Tunisia rights group says 30 prisoners died …", "deck": "The Tunisian League for Human Rights said on Friday that 30 inmates had died since the start of the summer, Tunisia's hottest on record, denouncing overcrowding and lack of healthcare. The justice minister has acknowledged overcrowding and some deaths but said the prisoners died in hospital of chronic illness.", "why": null, "evidence": "REPORTED", "source": "Africanews", "time": "2026-11-27T21:11:00Z", "scene": null, "lon": 10.2, "lat": 36.8}, {"n": 29, "lead": false, "region": "Africa", "place": "JOHANNESBURG", "headline": "Mashaba returns as Johannesburg mayor as ANC-ActionSA claim Gauteng metros", "short": "Mashaba returns as Johannesburg mayor as …", "deck": "ActionSA leader Herman Mashaba was elected executive mayor of Johannesburg on Friday with 170 votes against the DA's Helen Zille on 97, in a hung 270-seat council. The ANC-ActionSA arrangement, backed by the EFF and MK, also took Tshwane and Ekurhuleni, leaving the DA, the largest party in each metro, in opposition.", "why": null, "evidence": "CONFIRMED", "source": "Daily Maverick", "time": null, "scene": null, "lon": 28.0, "lat": -26.2}, {"n": 30, "lead": false, "region": "Africa", "place": "JOHANNESBURG", "headline": "High Court bars Zille from repeating corruption claims against Malema", "short": "High Court bars Zille from repeating …", "deck": "The South Gauteng High Court in Johannesburg granted an interim interdict on Friday barring DA leader Helen Zille from repeating allegations that EFF leader Julius Malema captured City Power or improperly influenced municipal tenders and appointments. Malema and the EFF must file their defamation action within 15 court days or the order lapses.", "why": null, "evidence": "OFFICIAL", "source": "South Gauteng High Court", "time": null, "scene": null, "lon": 28.5, "lat": -26.0}, {"n": 31, "lead": false, "region": "Middle East", "place": "TAIZ", "headline": "Strike on Taiz building kills 11, most of them children, Houthis say", "short": "Strike on Taiz building kills 11, most of …", "deck": "Houthi-run media and the Houthi health ministry said a strike hit a residential building in al-Turba, Taiz governorate, on Friday, killing 11 people, most of them children; eight bodies were recovered and three people remained missing under rubble. The Houthis blamed Saudi warplanes; local government-aligned authorities denied any air operations and blamed the Houthis. The claims could not be independently verified.", "why": null, "evidence": "CLAIM", "source": "Houthi-run Saba news agency", "time": null, "scene": null, "lon": 44.0, "lat": 13.6}, {"n": 32, "lead": false, "region": "Middle East", "place": "BEIRUT", "headline": "Lebanon says France is drafting a plan to keep UNIFIL working past 31 December", "short": "Lebanon says France is drafting a plan to …", "deck": "Prime Minister Nawaf Salam told the Associated Press on Friday that France is preparing a UN Security Council resolution that would let UNIFIL keep carrying out some tasks — mine clearance, escorting humanitarian convoys and monitoring violations — during a drawdown after its nearly 50-year mandate expires on 31 December. France has not publicly commented on the proposal.", "why": null, "evidence": "OFFICIAL", "source": "Associated Press", "time": null, "scene": null, "lon": 35.5, "lat": 33.9}, {"n": 33, "lead": false, "region": "Middle East", "place": "HENGAM ISLAND", "headline": "IRGC says its air defences fired warning shots at a US F-16 near Hormuz", "short": "IRGC says its air defences fired warning …", "deck": "Iran's Revolutionary Guard Corps said on Friday that its air defences fired warning shots at a US F-16 southeast of Hengam Island while the jet was escorting vessels the IRGC described as violating maritime rules, forcing it to turn away. US authorities did not immediately comment and the claim has not been independently confirmed.", "why": null, "evidence": "CLAIM", "source": "IRGC via Xinhua", "time": null, "scene": null, "lon": 55.9, "lat": 26.6}, {"n": 34, "lead": false, "region": "South Asia", "place": "MUMBAI", "headline": "Sensex falls 989 points as rupee slides to 92.98 per dollar", "short": "Sensex falls 989 points as rupee slides to …", "deck": "The Sensex fell 989.33 points, or 1.17%, to 83,339.26 and the Nifty 50 fell 277.30 points to 25,607.20, as Brent crude topped $97 a barrel. The rupee closed at 92.98 per dollar, down 60 paise, after touching 93.01 in the session.", "why": null, "evidence": "CONFIRMED", "source": "The Hindu BusinessLine", "time": "2026-11-27T10:00:00Z", "scene": null, "lon": 72.9, "lat": 19.1}, {"n": 35, "lead": false, "region": "South Asia", "place": "ISLAMABAD", "headline": "Pakistan says reports of Libya boat tragedy are still unverified", "short": "Pakistan says reports of Libya boat tragedy …", "deck": "The Foreign Office said there was no independent verification of reports that a migrant boat capsized off Libya on 21 November with about 35 young men from Bajaur aboard. Its embassy in Tripoli is checking with Libyan authorities and the International Organization for Migration.", "why": null, "evidence": "OFFICIAL", "source": "Dawn / Foreign Office", "time": null, "scene": null, "lon": 73.1, "lat": 33.7}, {"n": 36, "lead": false, "region": "South Asia", "place": "GOPALGANJ", "headline": "Mobile banking accounts still suspended in Gopalganj after three days", "short": "Mobile banking accounts still suspended in …", "deck": "Suspensions of personal mobile financial service accounts in Gopalganj, including bKash, Nagad and Rocket, continued into the evening of 27 November after starting around noon on 25 November, leaving customers unable to withdraw or transfer money. Bangladesh Bank said providers acted over unusually high transaction volumes.", "why": null, "evidence": "REPORTED", "source": "The Business Standard", "time": null, "scene": null, "lon": 89.8, "lat": 23.0}, {"n": 37, "lead": false, "region": "East Asia", "place": "TOKYO", "headline": "Tokyo core inflation hits 2.9%, a 16-month high, bolstering December rate-hike case", "short": "Tokyo core inflation hits 2.9%, a 16-month …", "deck": "Tokyo core CPI rose 2.9% year on year in November, up from 2.6% in October and just below the 3.0% market forecast, driven by energy prices up 9.5%. The Bank of Japan next meets on 17-18 December.", "why": null, "evidence": "OFFICIAL", "source": "Reuters", "time": null, "scene": null, "lon": 139.7, "lat": 35.7}, {"n": 38, "lead": false, "region": "East Asia", "place": "TOKYO", "headline": "Nikkei jumps 2.11% to 58,711 as chip stocks rebound", "short": "Nikkei jumps 2.11% to 58,711 as chip stocks …", "deck": "The Nikkei 225 closed up 1,211.95 points, or 2.11%, at 58,711.11, its second straight daily gain, led by AI and semiconductor shares; the Topix rose 1.73% to 3,815.20.", "why": null, "evidence": "CONFIRMED", "source": "Morningstar / Dow Jones", "time": "2026-11-27T06:00:00Z", "scene": null, "lon": 140.2, "lat": 35.5}, {"n": 39, "lead": false, "region": "East Asia", "place": "BEIJING", "headline": "China pledges bigger 'national team' role to steady markets as shares surge", "short": "China pledges bigger 'national team' role …", "deck": "Premier Li Qiang chaired a State Council meeting calling for state-backed investors, led by Central Huijin, to act as a stabilisation fund. The Shanghai Composite rose about 3.7% on the day, after industrial profits rose 20.1% year on year in October, data released at 09:30 Beijing time.", "why": null, "evidence": "CONFIRMED", "source": "Reuters", "time": "2026-11-27T01:30:00Z", "scene": null, "lon": 116.4, "lat": 39.9}, {"n": 40, "lead": false, "region": "Southeast Asia", "place": "MANILA", "headline": "Philippines posts record $6.95 billion trade deficit in October", "short": "Philippines posts record $6.95 billion …", "deck": "The Philippine Statistics Authority said the October goods trade deficit was $6.95 billion, the largest since the series began in 1991, as imports rose 50.4% to $17.52 billion and exports rose 41.8% to a record $10.57 billion.", "why": null, "evidence": "OFFICIAL", "source": "Philippine Statistics Authority", "time": "2026-11-27T04:45:00Z", "scene": null, "lon": 121.0, "lat": 14.6}, {"n": 41, "lead": false, "region": "Southeast Asia", "place": "HANOI", "headline": "Mekong leaders arrive in Hanoi for CLMV and ACMECS summits", "short": "Mekong leaders arrive in Hanoi for CLMV and …", "deck": "The prime ministers of Laos and Cambodia and Myanmar's president arrived in Hanoi on 27 November for the 12th CLMV Summit and 11th ACMECS Summit, running 27-28 November, focused on connectivity, trade, supply chains and Mekong water resources.", "why": null, "evidence": "OFFICIAL", "source": "Vietnam Government Portal", "time": null, "scene": null, "lon": 105.9, "lat": 21.0}, {"n": 42, "lead": false, "region": "Southeast Asia", "place": "BANGKOK", "headline": "Thailand warns of heavy rain and flash floods across the south until 30 November", "short": "Thailand warns of heavy rain and flash …", "deck": "The Thai Meteorological Department issued its eighth severe weather advisory at 5 p.m. local time, warning of heavy to very heavy rain in 13 southern provinces, flash floods and waves over three metres in the Gulf of Thailand. Flooding had already affected 11,902 people in Phatthalung.", "why": null, "evidence": "OFFICIAL", "source": "Thai Meteorological Department", "time": "2026-11-27T10:00:00Z", "scene": null, "lon": 100.5, "lat": 13.8}, {"n": 43, "lead": false, "region": "Oceania", "place": "SYDNEY", "headline": "NSW rail strike suspended as regional trains resume", "short": "NSW rail strike suspended as regional …", "deck": "The Fair Work Commission suspended planned industrial action by Australian Rail Track Corporation workers for three months after a hearing on 26 November, averting a week-long stoppage of regional and interstate trains due to start on 27 November. Services resumed progressively from Friday.", "why": null, "evidence": "CONFIRMED", "source": "ARTC / ABC", "time": null, "scene": null, "lon": 151.2, "lat": -33.9}, {"n": 44, "lead": false, "region": "Oceania", "place": "CANBERRA", "headline": "Australia revives Antarctic logistics pact with China as Beijing plans ice runway", "short": "Australia revives Antarctic logistics pact …", "deck": "Australia signed a new Antarctic logistics cooperation agreement with China for the 2026-27 season, covering aviation, ground transport and emergency support, after a one-season gap. The deal was revealed in a Senate estimates brief obtained by the ABC under freedom of information laws; China plans a blue-ice runway in the Grove Mountains, expected to open around 2029-30.", "why": null, "evidence": "REPORTED", "source": "ABC News Australia", "time": null, "scene": null, "lon": 149.1, "lat": -35.3}], "regions": [{"name": "Europe", "short": "EUROPE", "count": 6, "color": "#2f5d8a"}, {"name": "North America", "short": "N. AMERICA", "count": 4, "color": "#7a4a21"}, {"name": "Latin America", "short": "LATIN AM.", "count": 4, "color": "#8a6d1f"}, {"name": "Middle East", "short": "MID. EAST", "count": 6, "color": "#5d3a6e"}, {"name": "Russia-Ukraine", "short": "RUSSIA-UKR.", "count": 4, "color": "#8a2f2f"}, {"name": "Africa", "short": "AFRICA", "count": 4, "color": "#3f6e3a"}, {"name": "South Asia", "short": "S. ASIA", "count": 4, "color": "#1f6e6e"}, {"name": "East Asia", "short": "E. ASIA", "count": 5, "color": "#6e2f4e"}, {"name": "Southeast Asia", "short": "SE ASIA", "count": 3, "color": "#4e5d1f"}, {"name": "Oceania", "short": "OCEANIA", "count": 4, "color": "#2f4e6e"}], "numbers": [{"value": "+5.6%", "label": "S&P 500, best week since April 2025", "source": "AP"}, {"value": "+4.34%", "label": "Kospi at close, 4,915.68", "source": "Korea Exchange"}, {"value": "+2.11%", "label": "Nikkei at close, 58,711.11", "source": "Dow Jones"}, {"value": "+0.84%", "label": "FTSE 100 at close, 10,698.81", "source": "Reuters"}, {"value": "65/130", "label": "NZ coalition seats, one short of a majority", "source": "NZ Electoral Commission"}, {"value": "$9.7bn", "label": "US Black Friday sales by 6:30 p.m. ET, +12.8% YoY", "source": "Adobe via Reuters"}], "timeline": [{"time": "00:30", "label": "Drone briefly enters Latvian airspace; NATO jets scramble"}, {"time": "01:04", "label": "Cartagena siege ends; all 76 hostages freed"}, {"time": "06:00", "label": "Nikkei closes +2.11% at 58,711"}, {"time": "06:30", "label": "Kospi closes +4.34% at 4,915.68"}, {"time": "14:23", "label": "Son of Hamas chief survives dawn strike on Gaza apartment"}, {"time": "18:00", "label": "Wall Street closes early; S&P 500 caps best week since April 2025"}, {"time": "23:30", "label": "Black Friday online sales reach $9.7bn"}], "dateCheck": {"left_out": [{"item": "Shenzhou-24 lifts off with Pakistan's first astronaut aboard Tiangong", "true_date": "2026-11-25", "note": "Launch 00:18 UTC, docked 03:56 UTC; first foreign astronaut aboard Tiangong."}, {"item": "USTR proposes Section 301 tariffs on 14 economies, up to 35% on Vietnam", "true_date": "2026-11-25", "note": "Proposals only; hearings begin 25 Jan 2027, nothing in effect."}, {"item": "Cairo fuel-tanker fire kills 31 on the Ring Road", "true_date": "2026-11-25", "note": "27 Nov coverage was the driver's detention, not the crash."}, {"item": "Champions League: Lille 2-1 Bayern, PSG 2-2 Roma, Liverpool 3-0 Club Brugge", "true_date": "2026-11-25", "note": "All played Wednesday night, not Friday."}, {"item": "SAP weighing 10,000+ job cuts in AI restructuring", "true_date": "2026-11-26", "note": "First reported by Bloomberg on Thursday; Reuters corroborated on Friday."}], "not_yet": [{"item": "Spain's general election result", "note": "Spaniards vote Sunday 29 Nov, 09:00-20:00 CET; no votes cast by end of 27 Nov UTC."}, {"item": "OPEC+ ministerial decision", "note": "Conference convenes Sunday 29 Nov; no decision taken by end of 27 Nov UTC."}]}, "sources": ["ABC News Australia", "AFL", "AFP", "AP", "ARTC / ABC", "Africanews", "Anadolu Agency", "Associated Press", "BBC", "Daily Maverick", "Dawn / Foreign Office", "Dealroom", "FinanceFeeds", "Formula 1 / Reuters", "Houthi-run Saba news agency", "IRGC via Fars / Anadolu Agency", "IRGC via Xinhua", "Korea JoongAng Daily", "Kyiv Independent", "Latvian Armed Forces via ERR / Reuters", "Morningstar / Dow Jones", "Motley Fool", "Philippine Statistics Authority", "Reuters", "South Gauteng High Court", "Thai Meteorological Department", "The Business Standard", "The Hindu BusinessLine", "The Independent", "Ukrainian Air Force", "Vietnam Government Portal", "Xinhua"]};


// ---------------------------------------------------------------------------
// Entry point.
// ---------------------------------------------------------------------------
function main(): void {
  render();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
