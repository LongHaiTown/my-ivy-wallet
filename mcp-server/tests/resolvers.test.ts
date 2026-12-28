import { describe, expect, it } from "vitest";
import { normalizeText, resolveEntity } from "../src/domain/resolvers.js";

describe("entity resolver helpers", () => {
  const accounts = [
    { id: "11111111-1111-4111-8111-111111111111", name: "Tiền mặt" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Ngân hàng" },
    { id: "33333333-3333-4333-8333-333333333333", name: "Credit Card" },
    { id: "44444444-4444-4444-8444-444444444444", name: "My Saving" },
    { id: "55555555-5555-4555-8555-555555555555", name: "Short-term Saving" },
  ];

  const tags = [
    { id: "aaaa1111-1111-4111-8111-111111111111", name: "nec" },
    { id: "bbbb2222-2222-4222-8222-222222222222", name: "edu" },
  ];

  it("normalizes Vietnamese diacritics including đ/Đ", () => {
    expect(normalizeText("Ăn uống & Đồ ăn")).toBe("an uong & do an");
    expect(normalizeText("Tiền mặt")).toBe("tien mat");
  });

  it("resolves by exact UUID, accent-insensitive name, and leading-hash tag", () => {
    expect(resolveEntity("33333333-3333-4333-8333-333333333333", accounts, "Account").name).toBe(
      "Credit Card"
    );
    expect(resolveEntity("tien mat", accounts, "Account").name).toBe("Tiền mặt");
    expect(resolveEntity("ngan hang", accounts, "Account").name).toBe("Ngân hàng");
    expect(resolveEntity("#nec", tags, "Tag", { stripLeadingHash: true }).name).toBe("nec");
  });

  it("throws informative errors on ambiguous or unknown names", () => {
    expect(() => resolveEntity("Saving", accounts, "Account")).toThrow(/Ambiguous account/);
    expect(() => resolveEntity("Crypto", accounts, "Account")).toThrow(/not found/);
  });
});
