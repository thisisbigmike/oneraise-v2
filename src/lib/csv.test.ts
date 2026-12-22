import { describe, expect, it } from "vitest";
import { csv } from "./csv";

describe("csv", () => {
  it("quotes every cell and doubles the quotes inside it", () => {
    expect(csv("Amina Okafor")).toBe('"Amina Okafor"');
    expect(csv('Kofi "KB" Boateng, Accra')).toBe('"Kofi ""KB"" Boateng, Accra"');
    expect(csv("")).toBe('""');
    expect(csv(null)).toBe('""');
  });

  it("keeps ordinary text as it was written", () => {
    for (const text of ["Zainab O'Neil-Smith", "amina+news@example.com", "2026-12-22T09:30:00.000Z", "Stage 2: 50% done = paid", "First; then second"]) {
      expect(csv(text)).toBe(`"${text}"`);
    }
  });

  it("keeps numbers as numbers, so negative amounts still add up", () => {
    expect(csv(1250)).toBe('"1250"');
    expect(csv(-40)).toBe('"-40"');
    expect(csv(0)).toBe('"0"');
  });

  it("turns text that opens like a formula into plain text", () => {
    for (const start of ["=", "+", "-", "@", "＝", "＋", "－", "＠"]) {
      expect(csv(`${start}1+2`)).toBe(`"'${start}1+2"`);
    }
    expect(csv('=HYPERLINK("http://example.com","Refund")')).toBe(`"'=HYPERLINK(""http://example.com"",""Refund"")"`);
  });

  it("isn't fooled by spaces, tabs, line breaks or quotes in front of the formula", () => {
    expect(csv(" =1+2")).toBe(`" '=1+2"`);
    expect(csv("\t=1+2")).toBe(`"\t'=1+2"`);
    expect(csv("\r=1+2")).toBe(`"\r'=1+2"`);
    expect(csv("\r\n=1+2")).toBe(`"\r\n'=1+2"`);
    expect(csv('"=1+2')).toBe(`"""'=1+2"`);
  });

  it("covers spreadsheets that split cells on semicolons or tabs instead of commas", () => {
    expect(csv("Kofi;=1+2;x")).toBe(`"Kofi;'=1+2;x"`);
    expect(csv("Kofi; @SUM(1,2)")).toBe(`"Kofi; '@SUM(1,2)"`);
    expect(csv('Kofi;"=1+2')).toBe(`"Kofi;""'=1+2"`);
    expect(csv("Kofi\t=1+2\n-3")).toBe(`"Kofi\t'=1+2\n'-3"`);
  });
});
