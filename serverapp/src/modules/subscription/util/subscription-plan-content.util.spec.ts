import { normalizeSubscriptionPlanContent } from "./subscription-plan-content.util";

describe("normalizeSubscriptionPlanContent", () => {
  it("maps legacy string[] content to features and never infers grants from the plan name", () => {
    const legacyContent = ["Feature 1", "Feature 2"];

    for (const planName of ["PREMIUM", "Clínica", "PRO", "Premium Plus"]) {
      const result = normalizeSubscriptionPlanContent(legacyContent);

      expect(result.features).toEqual(legacyContent);
      expect(result.grants).toEqual([]);
      expect(result.modules).toEqual([]);
    }
  });

  it("unwraps the { id, name, content } wrapper shape", () => {
    const result = normalizeSubscriptionPlanContent({
      id: "PREMIUM",
      name: "Negocio",
      content: { features: ["x"], grants: ["G1"], modules: ["M1"] },
    });

    expect(result).toEqual({ features: ["x"], grants: ["G1"], modules: ["M1"] });
  });

  it("returns empty grants and modules for a plan object that declares none", () => {
    const result = normalizeSubscriptionPlanContent({
      id: "PREMIUM",
      name: "Premium",
      content: { features: ["x"], grants: [], modules: [] },
    });

    expect(result.features).toEqual(["x"]);
    expect(result.grants).toEqual([]);
    expect(result.modules).toEqual([]);
  });

  it("returns empty grants and modules for a partial canonical object", () => {
    const result = normalizeSubscriptionPlanContent({ features: ["Bullet 1"] });

    expect(result).toEqual({ features: ["Bullet 1"], grants: [], modules: [] });
  });

  it("preserves explicit grants and modules when provided in canonical object shape", () => {
    const canonicalContent = {
      features: ["Custom Feature"],
      grants: ["CUSTOM_GRANT"],
      modules: ["CUSTOM_MODULE"],
    };
    const result = normalizeSubscriptionPlanContent(canonicalContent);

    expect(result.features).toEqual(["Custom Feature"]);
    expect(result.grants).toEqual(["CUSTOM_GRANT"]);
    expect(result.modules).toEqual(["CUSTOM_MODULE"]);
  });

  it("degrades non-string claims to empty arrays", () => {
    const result = normalizeSubscriptionPlanContent({
      features: ["ok", 42],
      grants: [null, "G1"],
      modules: "not-an-array",
    });

    expect(result).toEqual({ features: ["ok"], grants: ["G1"], modules: [] });
  });

  it("returns empty arrays for null, undefined or scalar content", () => {
    for (const content of [null, undefined, "text", 7]) {
      expect(normalizeSubscriptionPlanContent(content)).toEqual({
        features: [],
        grants: [],
        modules: [],
      });
    }
  });
});
