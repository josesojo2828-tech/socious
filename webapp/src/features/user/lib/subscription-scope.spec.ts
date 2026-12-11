import { describe, expect, it } from "vitest";
import {
  PERSONAL_SCOPE,
  defaultWorkspaceScope,
  workspaceScopePayload,
} from "./subscription-scope";

const org = (id: string, role: string, name = id) => ({ id, name, role });

describe("defaultWorkspaceScope", () => {
  it("picks the organization where the user administers the workspace", () => {
    const scope = defaultWorkspaceScope([
      org("org-vendedor", "SELLER"),
      org("org-clinica", "CLINIC_ADMIN"),
    ]);
    expect(scope).toBe("org-clinica");
  });

  it("falls back to the first organization when the user only sells", () => {
    const scope = defaultWorkspaceScope([org("org-a", "SELLER")]);
    expect(scope).toBe("org-a");
  });

  it("defaults to the personal workspace when the user has no organization", () => {
    expect(defaultWorkspaceScope([])).toBe(PERSONAL_SCOPE);
  });
});

describe("workspaceScopePayload", () => {
  it("omits organizationId for the personal workspace", () => {
    // Regression: sending no scope renewed the personal subscription of a user
    // whose workspace was an organization, leaving that organization expired.
    expect(workspaceScopePayload(PERSONAL_SCOPE)).toEqual({});
  });

  it("sends the organization that owns the subscription", () => {
    expect(workspaceScopePayload("org-clinica")).toEqual({
      organizationId: "org-clinica",
    });
  });
});
