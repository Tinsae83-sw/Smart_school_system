import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldShowParentViewLink, type UserRole } from "../src/lib/auth.ts";

const staffRoles: UserRole[] = [
  "TEACHER",
  "REGISTRAR",
  "DEPARTMENT_HEAD",
  "VP_ACADEMIC",
  "VP_ADMINISTRATION",
  "FINANCIAL_OFFICER",
];

describe("dual-role Parent view sidebar access", () => {
  it("shows Parent view for linked users in each supported staff role", () => {
    for (const role of staffRoles) {
      assert.equal(shouldShowParentViewLink(role, { is_dual_role_parent: true }), true, role);
    }
  });

  it("hides Parent view for unlinked users and roles without a supported staff sidebar", () => {
    for (const role of staffRoles) {
      assert.equal(shouldShowParentViewLink(role, { is_dual_role_parent: false }), false, role);
    }
    assert.equal(shouldShowParentViewLink("TEACHER", { has_parent_profile: false }), false);
    assert.equal(shouldShowParentViewLink("PARENT", { has_parent_profile: true }), false);
    assert.equal(shouldShowParentViewLink("PRINCIPAL", { is_dual_role_parent: true }), false);
  });

  it("hides Parent view when is_dual_role_parent is absent", () => {
    assert.equal(shouldShowParentViewLink("TEACHER", { has_parent_profile: true }), false);
    assert.equal(shouldShowParentViewLink("TEACHER", null), false);
  });
});
