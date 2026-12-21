import { describe, expect, it } from "vitest";
import { formatPkMobile, normalizePkMobile, pkDate, priceRange, rs, safePath, waLink } from "../src/lib/format";

describe("money", () => {
  it("shows whole rupees as Rs 1,450", () => {
    expect(rs(1450)).toBe("Rs 1,450");
    expect(rs(0)).toBe("Rs 0");
    expect(rs(1234567)).toBe("Rs 1,234,567");
    expect(rs(999.6)).toBe("Rs 1,000");
  });
  it("shows a range only when prices differ", () => {
    expect(priceRange(990, 990)).toBe("Rs 990");
    expect(priceRange(990, 1450)).toBe("From Rs 990");
  });
});

describe("mobile numbers", () => {
  it("accepts the three formats and returns E.164", () => {
    for (const n of ["03001234567", "+923001234567", "923001234567", "0300 1234567", "0300-1234567"]) expect(normalizePkMobile(n)).toBe("+923001234567");
  });
  it("refuses landlines, short and foreign numbers", () => {
    for (const n of ["0211234567", "0300123456", "+14155550100", "", "abc"]) expect(normalizePkMobile(n)).toBeNull();
  });
  it("formats for reading and for WhatsApp links", () => {
    expect(formatPkMobile("+923001234567")).toBe("0300 1234567");
    expect(waLink("03001234567", "Salam & hello")).toBe("https://wa.me/923001234567?text=Salam%20%26%20hello");
  });
});

describe("dates are shown in Pakistan time whatever the device", () => {
  it("moves a late-evening UTC time to the next day", () => {
    expect(pkDate("2026-12-31T20:30:00Z")).toBe("1 Jan 2027");
    expect(pkDate("2026-12-31T20:30:00Z", true)).toBe("1 Jan 2027, 1:30 am");
  });
  it("handles missing dates", () => {
    expect(pkDate(null)).toBe("");
    expect(pkDate("nonsense")).toBe("");
  });
});

describe("links can't send people to another site", () => {
  it("keeps same-site paths", () => {
    expect(safePath("/c/earrings")).toBe("/c/earrings");
  });
  it("replaces anything else", () => {
    for (const p of ["https://evil.example", "//evil.example", "javascript:alert(1)", "/\\evil.example", "", null, undefined]) expect(safePath(p)).toBe("/");
  });
});
