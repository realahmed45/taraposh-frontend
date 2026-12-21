import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../src/lib/markdown";

const html = (s: string) => renderToStaticMarkup(<Markdown source={s} />);

describe("owner-written pages", () => {
  it("renders headings, lists, bold and tables", () => {
    const out = html("## Delivery\n\n- **Major cities:** 2 days\n- Others\n\n| Size | mm |\n|---|---|\n| 2.4 | 57 |");
    expect(out).toContain("<h2>Delivery</h2>");
    expect(out).toContain("<li><strong>Major cities:</strong> 2 days</li>");
    expect(out).toContain('<th scope="col">Size</th>');
    expect(out).toContain("<td>57</td>");
  });
  it("never runs HTML or script from the text", () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
    expect(out).not.toContain("<script>");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
  });
  it("drops unsafe links but keeps the words", () => {
    const out = html("[click](javascript:alert(1)) and [ok](/p/care) and [out](https://example.com)");
    expect(out).not.toContain("javascript:");
    expect(out).toContain('<a href="/p/care">ok</a>');
    expect(out).toContain('rel="noopener noreferrer"');
  });
});
