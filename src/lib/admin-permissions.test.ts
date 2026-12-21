import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, parsePermissions, presetName } from "./admin-permissions";

describe("parsePermissions", () => {
  it("treats a missing value as no restriction", () => {
    expect(parsePermissions(null)).toBeNull();
  });

  it("keeps known areas in a fixed order and drops the rest", () => {
    expect(parsePermissions('["inbox","nonsense","users"]')).toEqual(["users", "inbox"]);
  });

  it("grants nothing for a damaged value", () => {
    expect(parsePermissions("not json")).toEqual([]);
    expect(parsePermissions('{"users":true}')).toEqual([]);
  });
});

describe("presetName", () => {
  it("names a preset whatever the order", () => {
    expect(presetName(["emails", "users", "inbox"])).toBe("Support");
    expect(presetName([...ALL_PERMISSIONS].reverse())).toBe("Full access");
  });

  it("calls anything else custom", () => {
    expect(presetName(["users", "inbox", "emails", "audit"])).toBe("Custom");
  });
});
