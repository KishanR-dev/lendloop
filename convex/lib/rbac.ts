export type UserRole = "user" | "admin";

export interface AuthUserRecord {
  _id: string;
  clerkId: string;
  role: UserRole;
  isTrustedLender: boolean;
}

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function assertAuthenticated(
  user: AuthUserRecord | null | undefined
): asserts user is AuthUserRecord {
  if (!user) {
    throw new AuthorizationError("Unauthorized: Sign in required.");
  }
}

export function assertAdmin(
  user: AuthUserRecord | null | undefined
): asserts user is AuthUserRecord {
  assertAuthenticated(user);
  if (user.role !== "admin") {
    throw new AuthorizationError("Forbidden: Admin role required.");
  }
}

export function canManageTool(
  user: AuthUserRecord,
  toolOwnerId: string,
  action: "edit" | "delete"
): boolean {
  if (toolOwnerId === user._id) {
    return true;
  }
  // Admins can remove any listing, while regular users can only edit/delete their own.
  if (action === "delete" && user.role === "admin") {
    return true;
  }
  return false;
}

export function assertCanManageTool(
  user: AuthUserRecord,
  toolOwnerId: string,
  action: "edit" | "delete"
): void {
  if (!canManageTool(user, toolOwnerId, action)) {
    throw new AuthorizationError(
      action === "delete"
        ? "Forbidden: Only the listing owner or an admin can delete this tool."
        : "Forbidden: Only the listing owner can edit this tool."
    );
  }
}

export function assertCanDecideLoan(
  user: AuthUserRecord,
  loanOwnerId: string
): void {
  if (loanOwnerId !== user._id) {
    throw new AuthorizationError(
      "Forbidden: Only the tool owner can approve or decline this request."
    );
  }
}

export function assertCanMarkReturned(
  user: AuthUserRecord,
  loanOwnerId: string
): void {
  if (loanOwnerId !== user._id && user.role !== "admin") {
    throw new AuthorizationError(
      "Forbidden: Only the tool owner or an admin can mark this loan as returned."
    );
  }
}

export function assertCanBorrowTool(
  user: AuthUserRecord,
  toolOwnerId: string,
  isAvailable: boolean
): void {
  if (toolOwnerId === user._id) {
    throw new AuthorizationError("You cannot request to borrow your own tool.");
  }
  if (!isAvailable) {
    throw new AuthorizationError("This tool is currently unavailable.");
  }
}
