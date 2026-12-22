import { describe, expect, it } from "vitest";
import { COUNTRIES, countryFromCode } from "./countries";

describe("countryFromCode", () => {
  it("names every country on the list", () => {
    for (const { code, name } of COUNTRIES) expect(countryFromCode(code)).toBe(name);
    expect(countryFromCode("gb")).toBe("United Kingdom");
    expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
  });

  it("guesses nothing for anywhere else", () => {
    for (const code of ["FR", "XX", "T1", "", null]) expect(countryFromCode(code)).toBeNull();
  });
});
