// main.ts — entrypoint for make.fun news-image-20261206.
// Copies ./entry.png to the output directory after validating it:
// must be a PNG or JPEG, at most 1048576 bytes, at most 1024x1024.
// Node 22, standard library only, no network.
import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const MAX_BYTES = 1048576;
const MAX_DIM = 1024;

function fail(message: string): never {
  throw new Error(`entry validation failed: ${message}`);
}

function pngSize(buf: Buffer): [number, number] {
  // PNG: 8-byte signature, then a 4-byte chunk length, then the 4-byte
  // "IHDR" type at offset 12; width/height are big-endian uint32 at
  // offsets 16 and 20.
  if (buf.length < 24 || buf.readUInt32BE(12) !== 0x49484452) {
    fail("not a valid PNG (bad IHDR)");
  }
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function jpegSize(buf: Buffer): [number, number] {
  // Walk JPEG markers until a SOF frame gives height/width.
  let offset = 2;
  while (offset + 9 <= buf.length) {
    if (buf[offset] !== 0xff) fail("not a valid JPEG (bad marker)");
    const marker = buf[offset + 1];
    const length = buf.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4
        && marker !== 0xc8 && marker !== 0xcc) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return [width, height];
    }
    offset += 2 + length;
  }
  fail("not a valid JPEG (no SOF frame found)");
}

function main(): void {
  const here = new URL(".", import.meta.url).pathname;
  const src = resolve(here, "entry.png");
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const dst = join(outDir, "entry.png");

  const bytes = readFileSync(src);
  const size = statSync(src).size;
  if (size > MAX_BYTES) {
    fail(`entry.png is ${size} bytes, over the ${MAX_BYTES} byte limit`);
  }

  let dims: [number, number];
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    dims = pngSize(bytes);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    dims = jpegSize(bytes);
  } else {
    fail("entry.png is neither PNG nor JPEG");
  }

  const [width, height] = dims;
  if (width > MAX_DIM || height > MAX_DIM) {
    fail(`entry is ${width}x${height}, over the ${MAX_DIM}x${MAX_DIM} limit`);
  }

  mkdirSync(outDir, { recursive: true });
  copyFileSync(src, dst);
  console.log(`wrote ${dst} (${width}x${height}, ${size} bytes)`);
}

main();
