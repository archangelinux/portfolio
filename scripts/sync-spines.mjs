// Records the proportions of every spine image in src/assets/library/spines/
// (named <isbn>.jpg|jpeg|png) to src/data/spines.json, which the shelf uses to
// draw each photographed spine at its real width. Run with `npm run spines`
// after adding or replacing a spine image.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, extname, basename } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dir = resolve(root, "src/assets/library/spines");
mkdirSync(dir, { recursive: true });

/** Pixel size of a PNG or JPEG, read from its header. */
const sizeOf = (buf) => {
  if (buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.readUInt16BE(0) !== 0xffd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    // start-of-frame markers carry the dimensions (C4, C8 and CC are not frames)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
};

const spines = {};
for (const file of readdirSync(dir).sort()) {
  const ext = extname(file).toLowerCase();
  if (![".jpg", ".jpeg", ".png"].includes(ext)) continue;
  const size = sizeOf(readFileSync(resolve(dir, file)));
  if (!size) { console.log(`✗ ${file}: unreadable, skipped`); continue; }
  // a spine photographed lying on its side is wider than tall; the shelf turns it upright
  const sideways = size.w > size.h;
  const aspect = sideways ? size.h / size.w : size.w / size.h;
  spines[basename(file, ext)] = { aspect: +aspect.toFixed(4), ...(sideways && { sideways }) };
  console.log(`✓ ${file}  ${size.w}×${size.h}`);
}
writeFileSync(resolve(root, "src/data/spines.json"), JSON.stringify(spines, null, 2) + "\n");
console.log(`\n${Object.keys(spines).length} spines recorded in src/data/spines.json`);
