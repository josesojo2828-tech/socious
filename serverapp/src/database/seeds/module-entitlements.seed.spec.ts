import { computeNormalizedPlanContent } from "./module-entitlements.seed";

describe("computeNormalizedPlanContent (T32 backfill)", () => {
  it("backfills explicit legacy grants/modules for the retired PRO plan", () => {
    const { next, needsUpdate } = computeNormalizedPlanContent(
      "PRO",
      ["Feature PRO"],
    );

    expect(needsUpdate).toBe(true);
    expect(next.features).toEqual(["Feature PRO"]);
    expect(next.grants).toContain("PRO_ACCESS");
    expect(next.modules).toEqual(["COMMUNITY"]);
  });

  it("backfills the retired Clinica and Premium plans from their legacy defaults", () => {
    for (const name of ["Clínica", "Premium"]) {
      const { next } = computeNormalizedPlanContent(name, {
        features: ["x"],
        grants: [],
        modules: [],
        capacity: { maxBranches: 1, includedSeats: 1 },
      });

      expect(next.grants).toContain("PREMIUM_ACCESS");
      expect(next.modules).toEqual(["COMMUNITY", "PORTFOLIO", "INSTITUTIONAL_FOOD"]);
      expect(next.capacity).toEqual({ maxBranches: 1, includedSeats: 1 });
    }
  });

  it("never backfills a plan whose name only contains a tier word", () => {
    for (const name of ["Premium Plus", "Clínica Dental", "PRO Max", "Negocio"]) {
      const { next, needsUpdate } = computeNormalizedPlanContent(name, {
        features: ["x"],
        grants: [],
        modules: [],
      });

      expect(next.grants).toEqual([]);
      expect(next.modules).toEqual([]);
      expect(needsUpdate).toBe(false);
    }
  });

  it("keeps declared grants/modules over the legacy backfill", () => {
    const { next, needsUpdate } = computeNormalizedPlanContent("PRO", {
      features: ["x"],
      grants: ["CUSTOM_GRANT"],
      modules: ["CUSTOM_MODULE"],
    });

    expect(next.grants).toEqual(["CUSTOM_GRANT"]);
    expect(next.modules).toEqual(["CUSTOM_MODULE"]);
    expect(needsUpdate).toBe(false);
  });

  it("is idempotent: a second run over its own output is a no-op", () => {
    const first = computeNormalizedPlanContent("Premium", ["legacy"]);
    const second = computeNormalizedPlanContent("Premium", first.next);

    expect(second.needsUpdate).toBe(false);
    expect(second.next).toEqual(first.next);
  });
});
