import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../apps/extension/public/icons');
mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;

  function insideRoundedRect(x, y) {
    const min = 0.5;
    const max = size - 0.5;
    if (x < min || x > max || y < min || y > max) return false;
    const cx = Math.max(min + radius, Math.min(max - radius, x));
    const cy = Math.max(min + radius, Math.min(max - radius, y));
    return Math.hypot(x - cx, y - cy) <= radius;
  }

  function insideBookGlyph(nx, ny) {
    // Simple stylized open book silhouette in normalized [0,1] coords
    const leftPage =
      nx >= 0.2 && nx <= 0.48 && ny >= 0.3 && ny <= 0.72 &&
      ny >= 0.3 + (0.48 - nx) * 0.16 &&
      ny <= 0.72 - (0.48 - nx) * 0.08;
    const rightPage =
      nx >= 0.52 && nx <= 0.8 && ny >= 0.3 && ny <= 0.72 &&
      ny >= 0.3 + (nx - 0.52) * 0.16 &&
      ny <= 0.72 - (nx - 0.52) * 0.08;
    return leftPage || rightPage;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const cx = x + 0.5;
      const cy = y + 0.5;

      if (!insideRoundedRect(cx, cy)) {
        pixels[idx + 3] = 0;
        continue;
      }

      const nx = cx / size;
      const ny = cy / size;

      // Diagonal teal-to-indigo gradient background
      const t = Math.min(1, Math.max(0, (nx + ny) * 0.5));
      let r = Math.round(13 + (79 - 13) * t);
      let g = Math.round(148 + (70 - 148) * t);
      let b = Math.round(136 + (229 - 136) * t);

      if (insideBookGlyph(nx, ny)) {
        r = 255;
        g = 255;
        b = 255;
      }

      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = 255;
    }
  }

  return encodePng(size, pixels);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon${size}.png`), drawIcon(size));
}

console.log(`Generated ReadEase icons in ${outDir}`);
