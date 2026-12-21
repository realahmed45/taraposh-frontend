import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import tokens from "../src/styles/brand-tokens.json";

const css = fs.readFileSync(path.resolve(__dirname, "../src/app/globals.css"), "utf8");
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

describe("one token file", () => {
  it("every colour in the stylesheet theme matches brand-tokens.json", () => {
    for (const [name, hex] of Object.entries(tokens.color)) {
      expect(css, `--color-${kebab(name)}`).toContain(`--color-${kebab(name)}: ${hex};`);
    }
  });

  it("no other hex colours are declared in the theme", () => {
    const theme = css.slice(css.indexOf("@theme"), css.indexOf("@layer base"));
    const used = [...theme.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0].toUpperCase());
    const allowed = new Set(Object.values(tokens.color).map((h) => h.toUpperCase()));
    expect(used.filter((h) => !allowed.has(h))).toEqual([]);
  });

  it("the frontend and backend token files are the same", () => {
    const backend = path.resolve(__dirname, "../../backend/src/config/brand-tokens.json");
    if (!fs.existsSync(backend)) return; // the repos are deployed separately
    expect(JSON.parse(fs.readFileSync(backend, "utf8")).color).toEqual(tokens.color);
  });
});
