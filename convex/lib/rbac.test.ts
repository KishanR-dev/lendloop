import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  AuthUserRecord,
  assertAdmin,
  assertAuthenticated,
  assertCanBorrowTool,
  assertCanDecideLoan,
  assertCanManageTool,
  assertCanMarkReturned,
} from "./rbac";

const regularUser: AuthUserRecord = {
  _id: "user_1",
  clerkId: "clerk_1",
  role: "user",
  isTrustedLender: false,
};

const otherUser: AuthUserRecord = {
  _id: "user_2",
  clerkId: "clerk_2",
  role: "user",
  isTrustedLender: true,
};

const adminUser: AuthUserRecord = {
  _id: "admin_1",
  clerkId: "clerk_admin",
  role: "admin",
  isTrustedLender: true,
};

describe("RBAC enforcement helpers", () => {
  it("rejects unauthenticated callers", () => {
    expect(() => assertAuthenticated(null)).toThrow(AuthorizationError);
    expect(() => assertAdmin(undefined)).toThrow(AuthorizationError);
  });

  it("restricts admin-only operations to admin role", () => {
    expect(() => assertAdmin(regularUser)).toThrow(
      "Forbidden: Admin role required."
    );
    expect(() => assertAdmin(adminUser)).not.toThrow();
  });

  it("allows users to edit/delete only their own tools, and admins to delete any tool", () => {
    expect(() =>
      assertCanManageTool(regularUser, "user_1", "edit")
    ).not.toThrow();
    expect(() =>
      assertCanManageTool(regularUser, "user_1", "delete")
    ).not.toThrow();

    expect(() =>
      assertCanManageTool(regularUser, "user_2", "edit")
    ).toThrow(AuthorizationError);
    expect(() =>
      assertCanManageTool(regularUser, "user_2", "delete")
    ).toThrow(AuthorizationError);

    expect(() =>
      assertCanManageTool(adminUser, "user_2", "delete")
    ).not.toThrow();
    expect(() =>
      assertCanManageTool(adminUser, "user_2", "edit")
    ).toThrow(AuthorizationError);
  });

  it("restricts loan approval/decline to the tool owner", () => {
    expect(() => assertCanDecideLoan(regularUser, "user_1")).not.toThrow();
    expect(() => assertCanDecideLoan(otherUser, "user_1")).toThrow(
      AuthorizationError
    );
    expect(() => assertCanDecideLoan(adminUser, "user_1")).toThrow(
      AuthorizationError
    );
  });

  it("allows tool owner or admin to mark a loan as returned", () => {
    expect(() => assertCanMarkReturned(regularUser, "user_1")).not.toThrow();
    expect(() => assertCanMarkReturned(adminUser, "user_1")).not.toThrow();
    expect(() => assertCanMarkReturned(otherUser, "user_1")).toThrow(
      AuthorizationError
    );
  });

  it("prevents borrowing own tool or unavailable tools", () => {
    expect(() =>
      assertCanBorrowTool(regularUser, "user_1", true)
    ).toThrow("You cannot request to borrow your own tool.");
    expect(() =>
      assertCanBorrowTool(regularUser, "user_2", false)
    ).toThrow("This tool is currently unavailable.");
    expect(() =>
      assertCanBorrowTool(regularUser, "user_2", true)
    ).not.toThrow();
  });
});
