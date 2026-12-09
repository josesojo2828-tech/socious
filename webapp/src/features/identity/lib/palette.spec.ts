import { describe, expect, it } from "vitest";
import {
  DEFAULT_BRAND_PAIR,
  contrastText,
  normalizeHex,
  pickBrandPair,
} from "./palette";

describe("identity palette helpers", () => {
  describe("normalizeHex", () => {
    it("accepts #RRGGBB in any case and normalizes it to lowercase", () => {
      expect(normalizeHex("#ef5f18")).toBe("#ef5f18");
      expect(normalizeHex("#261a66")).toBe("#261a66");
    });

    it("accepts a bare hex value and trims surrounding whitespace", () => {
      expect(normalizeHex("b2944a")).toBe("#b2944a");
      expect(normalizeHex("  #A1B2C3  ")).toBe("#a1b2c3");
    });

    it("rejects values that are not exactly six hex digits", () => {
      expect(normalizeHex("")).toBeNull();
      expect(normalizeHex("#FFF")).toBeNull();
      expect(normalizeHex("b2944")).toBeNull();
      expect(normalizeHex("#gggggg")).toBeNull();
      expect(normalizeHex("rgb(178,148,74)")).toBeNull();
    });
  });

  describe("contrastText", () => {
    it("uses the brand ink over light swatches", () => {
      expect(contrastText("#ffffff")).toBe("#0f0a26");
      expect(contrastText("#e5e8ef")).toBe("#0f0a26");
      expect(contrastText("#ef5f18")).toBe("#0f0a26");
    });

    it("uses white over dark swatches", () => {
      expect(contrastText("#0f0a26")).toBe("#ffffff");
      expect(contrastText("#261a66")).toBe("#ffffff");
    });

    it("falls back to the brand ink when the value is not a valid hex color", () => {
      expect(contrastText("no-es-un-color")).toBe("#0f0a26");
    });
  });

  describe("pickBrandPair", () => {
    it("returns the default pair for an empty palette", () => {
      expect(pickBrandPair([])).toEqual({ ...DEFAULT_BRAND_PAIR });
    });

    it("uses the most frequent color as primary and a distinct one as accent", () => {
      expect(pickBrandPair(["#ef5f18", "#261a66"])).toEqual({
        primary: "#ef5f18",
        accent: "#261a66",
      });
    });

    it("skips a near-duplicate in favor of a visually distinct color", () => {
      expect(pickBrandPair(["#261a66", "#1a2a47", "#ef5f18"])).toEqual({
        primary: "#261a66",
        accent: "#ef5f18",
      });
    });

    it("deduplicates case variants before choosing the pair", () => {
      expect(pickBrandPair(["#ef5f18", "#ef5f18", "#261a66"])).toEqual({
        primary: "#ef5f18",
        accent: "#261a66",
      });
    });

    it("still returns a different accent for a single-color palette", () => {
      const pair = pickBrandPair(["#ef5f18"]);

      expect(pair.primary).toBe("#ef5f18");
      expect(pair.accent).not.toBe(pair.primary);
    });

    it("ignores invalid colors and falls back to the default pair", () => {
      expect(pickBrandPair(["", "nope", "#12"])).toEqual({
        ...DEFAULT_BRAND_PAIR,
      });
    });
  });
});
