import { mutation, query, QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { assertAdmin, assertAuthenticated, AuthUserRecord } from "./lib/rbac";

export async function getAuthUserRecord(
  ctx: QueryCtx | MutationCtx
): Promise<AuthUserRecord | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();

  if (!user) {
    return null;
  }

  return {
    _id: user._id,
    clerkId: user.clerkId,
    role: user.role,
    isTrustedLender: user.isTrustedLender,
  };
}

export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized: Sign in required.");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    const name =
      identity.name ??
      identity.nickname ??
      identity.email?.split("@")[0] ??
      "LendLoop Member";
    const email = identity.email ?? "";

    // Optional: allow Clerk JWT claim `role: "admin"` to bootstrap an admin
    const claimRole =
      typeof (identity as Record<string, unknown>).role === "string" &&
      (identity as Record<string, unknown>).role === "admin"
        ? "admin"
        : "user";

    if (existing) {
      if (existing.name !== name || existing.email !== email) {
        await ctx.db.patch(existing._id, { name, email });
      }
      return await ctx.db.get(existing._id);
    }

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      name,
      email,
      role: claimRole,
      isTrustedLender: false,
      createdAt: Date.now(),
    });

    return await ctx.db.get(userId);
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();
  },
});

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAdmin(authUser);

    const users = await ctx.db.query("users").order("desc").collect();
    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      isTrustedLender: u.isTrustedLender,
      createdAt: u.createdAt,
    }));
  },
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAdmin(authUser);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new Error("User not found.");
    }

    await ctx.db.patch(args.userId, {
      isTrustedLender: args.isTrustedLender,
    });

    return { ok: true, userId: args.userId, isTrustedLender: args.isTrustedLender };
  },
});

export const requireAuthHelper = async (ctx: QueryCtx | MutationCtx) => {
  const user = await getAuthUserRecord(ctx);
  assertAuthenticated(user);
  return user;
};
