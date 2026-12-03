import { describe, it, expect } from "vitest";
import { isAuthorizedAdminRole } from "../pages/LoginPage";
import fs from "node:fs";
import path from "node:path";

describe("lifesakhi-admin — Strict Admin Role Guard", () => {
  it("allows only provisioned admin roles and rejects customer/saha/partner", () => {
    expect(isAuthorizedAdminRole("super_admin")).toBe(true);
    expect(isAuthorizedAdminRole("operations_admin")).toBe(true);
    expect(isAuthorizedAdminRole("finance_admin")).toBe(true);
    expect(isAuthorizedAdminRole("customer")).toBe(false);
    expect(isAuthorizedAdminRole("saha_attendant")).toBe(false);
    expect(isAuthorizedAdminRole("partner_admin")).toBe(false);
    expect(isAuthorizedAdminRole("")).toBe(false);
  });

  it("never exposes service_role keys in frontend env example", () => {
    const envEx = fs.readFileSync(path.resolve(process.cwd(), ".env.example"), "utf-8");
    expect(envEx).not.toContain("SERVICE_ROLE");
  });
});
