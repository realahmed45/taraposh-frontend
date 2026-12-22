/**
 * Draws every brand asset from code:  npm run brand
 *
 * The name is always written دس Sitare: "Das" in Nastaliq, "Sitare" in Marcellus.
 * Letters are converted to outlines, so the files need no font installed.
 * Both fonts are under the Open Font License.
 *
 * Three ways of tying the two scripts together are drawn (see `explore`):
 *   1. star    the dot of the i is the four-point star
 *   2. sweep   a line leaves the bowl of دس and becomes the baseline of Sitare
 *   3. ten     ten small stars arc over the word, the tenth sitting on the i
 * The site uses "star" at small sizes and "ten" where there is room.
 */
import fs from "node:fs";
import path from "node:path";
import * as hb from "harfbuzzjs";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const tokens = JSON.parse(fs.readFileSync(path.join(root, "src/styles/brand-tokens.json"), "utf8"));
const { raat, sona, chaandi, white } = tokens.color;

/** Four-point star with drawn-in sides: reads as a point of light even at 16px. */
export const STAR = "M12 0.8C12.5 7.6 16.4 11.5 23.2 12 16.4 12.5 12.5 16.4 12 23.2 11.5 16.4 7.6 12.5 0.8 12 7.6 11.5 11.5 7.6 12 0.8Z";

function shape(fontFile, text, { tracking = 0 } = {}) {
  const blob = new hb.Blob(fs.readFileSync(path.join(root, "scripts/fonts", fontFile)));
  const face = new hb.Face(blob);
  const font = new hb.Font(face);
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  hb.shape(font, buffer);
  const infos = buffer.getGlyphInfos();
  const pos = buffer.getGlyphPositions();
  const track = tracking * face.upem;
  let x = 0;
  const glyphs = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, lowX = 0;
  infos.forEach((g, i) => {
    const p = pos[i];
    const d = font.glyphToPath(g.codepoint);
    const gx = x + (p.xOffset ?? p.x_offset ?? 0);
    const gy = p.yOffset ?? p.y_offset ?? 0;
    const box = { minX: Infinity, maxX: -Infinity, maxY: -Infinity };
    if (d) {
      const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      for (let k = 0; k + 1 < nums.length; k += 2) {
        const px = nums[k] + gx, py = nums[k + 1] + gy;
        box.minX = Math.min(box.minX, px);
        box.maxX = Math.max(box.maxX, px);
        box.maxY = Math.max(box.maxY, py);
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        if (py < minY) { minY = py; lowX = px; }
        maxY = Math.max(maxY, py);
      }
      glyphs.push({ d, x: gx, y: gy, box, missing: g.codepoint === 0 });
    }
    x += (p.xAdvance ?? p.x_advance ?? 0) + track;
  });
  return { glyphs, minX, maxX, minY, maxY, lowX };
}

const r = (n, d = 2) => Number(n.toFixed(d));
const star = (cx, cy, size, fill = sona, extra = "") =>
  `<path d="${STAR}" fill="${fill}"${extra} transform="translate(${r(cx - size / 2)} ${r(cy - size / 2)}) scale(${r(size / 24, 4)})"/>`;

// --- the letters ------------------------------------------------------------
const das = shape("NotoNastaliqUrdu.ttf", "دس");
let sitare = shape("Marcellus-Regular.ttf", "S\u0131tare", { tracking: 0.035 });
const hasDotless = !sitare.glyphs.some((g) => g.missing);
if (!hasDotless) sitare = shape("Marcellus-Regular.ttf", "Sitare", { tracking: 0.035 });
const capTop = shape("Marcellus-Regular.ttf", "S").maxY;
const dotTop = shape("Marcellus-Regular.ttf", "i").maxY;
const iGlyph = sitare.glyphs[1];

/**
 * One lockup. Everything is laid out on a shared baseline, in pixels, y down.
 * cap = cap height of "Sitare"; دس is drawn larger and a little heavier.
 */
function lockup(variant, { ink, gold = sona, cap = 30, stacked = false, anim = false } = {}) {
  const kL = cap / capTop;
  const kU = (cap * 1.5) / das.maxY; // دس stands one and a half caps tall above the line
  const pad = Math.round(cap * 0.28);
  const dasW = (das.maxX - das.minX) * kU;
  const sitW = (sitare.maxX - sitare.minX) * kL;
  const gap = cap * 0.34;
  const arcRoom = variant === "ten" ? cap * 0.62 : 0;
  const dasAsc = das.maxY * kU, dasDesc = -das.minY * kU;
  const tittleUp = ((dotTop + iGlyph.box.maxY) / 2 + (dotTop - iGlyph.box.maxY) * 0.12) * kL;
  const starSize = cap * 0.4;

  let dasX, sitX, baseU, baseL, W, H;
  if (stacked) {
    W = Math.ceil(Math.max(dasW, sitW) + pad * 2);
    dasX = (W - dasW) / 2;
    sitX = (W - sitW) / 2;
    baseU = pad + arcRoom + dasAsc;
    baseL = baseU + dasDesc + cap * 0.55 + Math.max(cap, tittleUp + starSize / 2);
    H = Math.ceil(baseL + pad);
  } else {
    dasX = pad;
    sitX = pad + dasW + gap;
    baseU = baseL = pad + arcRoom + Math.max(dasAsc, tittleUp + starSize / 2);
    W = Math.ceil(sitX + sitW + pad);
    H = Math.ceil(baseU + Math.max(dasDesc, variant === "sweep" ? cap * 0.5 : 0) + pad);
  }

  const run = (s, k, ox, base, extra = "") =>
    `<g fill="${ink}"${extra} transform="translate(${r(ox - s.minX * k)} ${r(base)}) scale(${r(k, 5)} ${r(-k, 5)})">${s.glyphs.map((g) => `<path d="${g.d}" transform="translate(${r(g.x)} ${r(g.y)})"/>`).join("")}</g>`;
  // A hair of outline makes دس slightly heavier than the font draws it.
  const heavy = ` stroke="${ink}" stroke-width="${r((cap * 0.03) / kU, 1)}" stroke-linejoin="round"`;
  let body = run(das, kU, dasX, baseU, heavy) + run(sitare, kL, sitX, baseL);

  const ix = sitX + ((iGlyph.box.minX + iGlyph.box.maxX) / 2 - sitare.minX) * kL;
  const iy = baseL - tittleUp;
  const cls = (i) => (anim ? ` class="s s${i}"` : "");

  if (variant === "ten") {
    // Nine small stars rise from above دس; the tenth, largest, lands on the i.
    const x0 = dasX + dasW * 0.12, y0 = baseU - dasAsc - cap * 0.02;
    const cx = (x0 + ix) / 2, cy = Math.min(y0, iy) - cap * (stacked ? 0.5 : 0.95);
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      if (stacked && i === 9) continue;
      // Stacked: the nine arc over دس alone, and the tenth waits on the i below.
      const x = stacked ? dasX + dasW * (0.06 + 0.88 * (i / 8)) : (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * ix;
      const y = stacked ? y0 - cap * 0.12 - Math.sin((i / 8) * Math.PI) * cap * 0.4 : (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * iy;
      body += star(x, y, i === 9 ? starSize : cap * (0.13 + 0.012 * i), gold, cls(i + 1));
    }
    if (stacked) body += star(ix, iy, starSize, gold, cls(10));
  } else {
    body += star(ix, iy, starSize, gold, cls(10));
  }
  if (variant === "sweep" && !stacked) {
    // From the lowest point of the bowl of دس, out under Sitare, thinning to nothing.
    const bx = dasX + (das.lowX - das.minX) * kU, by = baseU + dasDesc - cap * 0.03;
    const ex = sitX + sitW, ey = baseL + cap * 0.2;
    const mx = bx + (ex - bx) * 0.42, my = by + cap * 0.1, th = cap * 0.07;
    body += `<path fill="${ink}" d="M${r(bx)} ${r(by - th)}Q${r(mx)} ${r(my - th * 0.4)} ${r(ex)} ${r(ey)}Q${r(mx)} ${r(my + th)} ${r(bx)} ${r(by)}Z"/>`;
  }
  return { W, H, body };
}

/** دس alone with one star: favicon, app icon, profile picture, sticker. */
function monogram(ink, size, gold = sona) {
  const k = (size * 0.5) / (das.maxY - das.minY);
  const w = (das.maxX - das.minX) * k, h = (das.maxY - das.minY) * k;
  const ox = (size - w) / 2 - size * 0.03, top = (size - h) / 2 + size * 0.05;
  const heavy = ` stroke="${ink}" stroke-width="${r((size * 0.008) / k, 1)}" stroke-linejoin="round"`;
  return (
    `<g fill="${ink}"${heavy} transform="translate(${r(ox - das.minX * k)} ${r(top + das.maxY * k)}) scale(${r(k, 5)} ${r(-k, 5)})">${das.glyphs.map((g) => `<path d="${g.d}" transform="translate(${r(g.x)} ${r(g.y)})"/>`).join("")}</g>` +
    star(ox + w + size * 0.02, top - size * 0.01, size * 0.17, gold)
  );
}

const FOIL = `<defs><linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8E6522"/><stop offset="0.35" stop-color="#E9C987"/><stop offset="0.6" stop-color="${sona}"/><stop offset="1" stop-color="#F3DDA8"/></linearGradient></defs>`;
const ANIM = `<style>.s{opacity:0;transform-box:fill-box;transform-origin:center;animation:on .5s ease-out forwards}${Array.from({ length: 10 }, (_, i) => `.s${i + 1}{animation-delay:${(0.15 + i * 0.16).toFixed(2)}s}`).join("")}@keyframes on{from{opacity:0;scale:.2}to{opacity:1;scale:1}}@media (prefers-reduced-motion:reduce){.s{animation:none;opacity:1}}</style>`;

const svgDoc = (w, h, body, title = "Das Sitare", bg = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${bg}${body}</svg>\n`;
const out = (p, data) => {
  const f = path.join(root, p);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, data);
  console.log("wrote", p);
};
const png = async (p, svg, w, h) => {
  const f = path.join(root, p);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  await sharp(Buffer.from(svg), { density: 300 }).resize(w, h).png({ compressionLevel: 9 }).toFile(f);
  console.log("wrote", p);
};
const doc = (l, title, bg) => svgDoc(l.W, l.H, l.body, title, bg);

// --- SVG files ---------------------------------------------------------------
for (const f of fs.existsSync(path.join(root, "public/brand")) ? fs.readdirSync(path.join(root, "public/brand")) : []) fs.rmSync(path.join(root, "public/brand", f));

const files = {
  "logo-light": lockup("star", { ink: raat }),
  "logo-dark": lockup("star", { ink: white }),
  "logo-mono": lockup("star", { ink: raat, gold: raat }),
  "logo-gold": lockup("star", { ink: "url(#foil)", gold: "url(#foil)" }),
  "logo-full-light": lockup("ten", { ink: raat, cap: 60 }),
  "logo-full-dark": lockup("ten", { ink: white, cap: 60 }),
  "logo-stacked-light": lockup("ten", { ink: raat, cap: 60, stacked: true }),
  "logo-stacked-dark": lockup("ten", { ink: white, cap: 60, stacked: true }),
};
for (const [name, l] of Object.entries(files)) out(`public/brand/${name}.svg`, doc(l, "Das Sitare", name === "logo-gold" ? FOIL : ""));
{
  const l = lockup("ten", { ink: white, cap: 60, anim: true });
  out("public/brand/logo-animated.svg", doc(l, "Das Sitare", ANIM));
}
out("public/brand/monogram-light.svg", svgDoc(120, 120, monogram(raat, 120), "Das Sitare monogram"));
out("public/brand/monogram-dark.svg", svgDoc(120, 120, monogram(white, 120), "Das Sitare monogram"));
out("public/brand/mark.svg", svgDoc(24, 24, `<path d="${STAR}" fill="${sona}"/>`, "Das Sitare star"));

const iconSvg = (size, radius) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${raat}"/>${monogram(white, size)}</svg>`;
const maskable = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${raat}"/><g transform="translate(${size * 0.15} ${size * 0.15}) scale(0.7)">${monogram(white, size)}</g></svg>`;
out("src/app/icon.svg", iconSvg(32, 7));

// --- React component data ----------------------------------------------------
{
  const compact = lockup("star", { ink: "currentColor" });
  const full = lockup("ten", { ink: "currentColor", cap: 60 });
  const stacked = lockup("ten", { ink: "currentColor", cap: 60, stacked: true });
  const j = (l) => `{ width: ${l.W}, height: ${l.H}, body: ${JSON.stringify(l.body)} }`;
  out(
    "src/components/brand-paths.ts",
    `// Generated by scripts/brand.mjs. Do not edit by hand.\nexport const STAR_PATH = ${JSON.stringify(STAR)};\nexport const WORDMARK = ${j(compact)};\nexport const WORDMARK_FULL = ${j(full)};\nexport const WORDMARK_STACKED = ${j(stacked)};\nexport const MONOGRAM = { width: 120, height: 120, body: ${JSON.stringify(monogram("currentColor", 120))} };\n`,
  );
}

// --- PNG files ---------------------------------------------------------------
for (const name of ["logo-light", "logo-dark", "logo-gold", "logo-mono", "logo-full-light", "logo-full-dark", "logo-stacked-light", "logo-stacked-dark"]) {
  const l = files[name];
  const scale = 1200 / l.W;
  await png(`public/brand/${name}.png`, doc(l, "Das Sitare", name === "logo-gold" ? FOIL : ""), 1200, Math.round(l.H * scale));
}
await png("src/app/apple-icon.png", iconSvg(180, 0), 180, 180);
await png("public/icons/icon-192.png", iconSvg(192, 0), 192, 192);
await png("public/icons/icon-512.png", iconSvg(512, 0), 512, 512);
await png("public/icons/icon-maskable-512.png", maskable(512), 512, 512);
await png("public/brand/instagram-profile.png", iconSvg(1080, 0), 1080, 1080);
await png("public/brand/sticker.png", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><circle cx="300" cy="300" r="296" fill="${white}" stroke="${sona}" stroke-width="4"/>${monogram(raat, 600)}</svg>`, 600, 600);

// Share image: the full lockup on night.
{
  const W = 1200, Hh = 630;
  const l = lockup("ten", { ink: white, cap: 96 });
  const body = `<rect width="${W}" height="${Hh}" fill="${raat}"/><g transform="translate(${r((W - l.W) / 2)} ${r((Hh - l.H) / 2 - 20)})">${l.body}</g><text x="600" y="545" text-anchor="middle" font-family="Georgia, serif" font-size="30" letter-spacing="3" fill="${chaandi}" fill-opacity="0.8">Ten stars. Yours to wear.</text>`;
  await png("public/og.png", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}">${body}</svg>`, W, Hh);
}

// The three ties side by side, on light and on night, plus the small-size test.
{
  const names = [["star", "1. The star is the dot of the i"], ["sweep", "2. The bowl of das becomes the baseline"], ["ten", "3. Ten stars, the tenth on the i"]];
  const colW = 560, rowH = 250, W = colW * 3, H = 80 + rowH * 2 + 110;
  let body = `<rect width="${W}" height="${H}" fill="${chaandi}"/><rect y="${80 + rowH}" width="${W}" height="${rowH}" fill="${raat}"/>`;
  names.forEach(([v, label], c) => {
    body += `<text x="${c * colW + colW / 2}" y="50" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="${raat}">${label}</text>`;
    [raat, white].forEach((ink, row) => {
      const l = lockup(v, { ink, cap: 70 });
      const s = Math.min(1, (colW - 60) / l.W);
      body += `<g transform="translate(${r(c * colW + (colW - l.W * s) / 2)} ${r(80 + row * rowH + (rowH - l.H * s) / 2)}) scale(${r(s, 4)})">${l.body}</g>`;
    });
    const small = lockup(v, { ink: raat, cap: 11 });
    body += `<g transform="translate(${r(c * colW + (colW - small.W) / 2)} ${80 + rowH * 2 + 40})">${small.body}</g>`;
  });
  body += `<text x="20" y="${H - 14}" font-family="Arial, sans-serif" font-size="16" fill="${raat}">Bottom row: the same marks at header size on a phone.</text>`;
  await png("public/brand/explore.png", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${body}</svg>`, W, H);
}
console.log(hasDotless ? "i drawn without its dot; the star takes its place" : "font has no dotless i: the star sits over the dot");
