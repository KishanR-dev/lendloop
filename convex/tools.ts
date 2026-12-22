import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { toolCategoryValidator, toolConditionValidator } from "./schema";
import { getAuthUserRecord } from "./users";
import { assertAuthenticated, assertCanManageTool } from "./lib/rbac";

/**
 * Public read-only query: strictly returns ONLY tool name and category
 * for available tools. Zero owner details, descriptions, or PII are exposed.
 */
export const listPublicTools = query({
  args: {},
  handler: async (ctx) => {
    const availableTools = await ctx.db
      .query("tools")
      .withIndex("by_availability", (q) => q.eq("isAvailable", true))
      .order("desc")
      .collect();

    return availableTools.map((tool) => ({
      _id: tool._id,
      name: tool.name,
      category: tool.category,
    }));
  },
});

export const listTools = query({
  args: {
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const tools =
      args.category && args.category !== "all"
        ? await ctx.db
            .query("tools")
            .withIndex("by_category", (q) =>
              q.eq(
                "category",
                args.category as
                  | "power-tools"
                  | "garden"
                  | "kitchen"
                  | "camping"
                  | "automotive"
                  | "other"
              )
            )
            .order("desc")
            .collect()
        : await ctx.db.query("tools").order("desc").collect();

    const ownerCache = new Map<
      string,
      { name: string; isTrustedLender: boolean }
    >();

    return await Promise.all(
      tools.map(async (tool) => {
        let ownerInfo = ownerCache.get(tool.ownerId);
        if (!ownerInfo) {
          const owner = await ctx.db.get(tool.ownerId);
          ownerInfo = {
            name: owner?.name ?? "Community Member",
            isTrustedLender: owner?.isTrustedLender ?? false,
          };
          ownerCache.set(tool.ownerId, ownerInfo);
        }

        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerId: tool.ownerId,
          ownerName: ownerInfo.name,
          ownerIsTrustedLender: ownerInfo.isTrustedLender,
          isAvailable: tool.isAvailable,
          createdAt: tool.createdAt,
        };
      })
    );
  },
});

export const listMyListings = query({
  args: {},
  handler: async (ctx) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", authUser._id as never))
      .order("desc")
      .collect();
  },
});

export const createTool = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const name = args.name.trim();
    const description = args.description.trim();

    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 4 || description.length > 500) {
      throw new Error("Description must be between 4 and 500 characters.");
    }

    const now = Date.now();
    const toolId = await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      ownerId: authUser._id as never,
      ownerClerkId: authUser.clerkId,
      isAvailable: true,
      createdAt: now,
      updatedAt: now,
    });

    return toolId;
  },
});

export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(toolCategoryValidator),
    condition: v.optional(toolConditionValidator),
    description: v.optional(v.string()),
    isAvailable: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }

    assertCanManageTool(authUser, tool.ownerId, "edit");

    const patch: Partial<typeof tool> = {
      updatedAt: Date.now(),
    };

    if (args.name !== undefined) {
      const trimmed = args.name.trim();
      if (trimmed.length < 2 || trimmed.length > 80) {
        throw new Error("Tool name must be between 2 and 80 characters.");
      }
      patch.name = trimmed;
    }
    if (args.description !== undefined) {
      const trimmed = args.description.trim();
      if (trimmed.length < 4 || trimmed.length > 500) {
        throw new Error("Description must be between 4 and 500 characters.");
      }
      patch.description = trimmed;
    }
    if (args.category !== undefined) {
      patch.category = args.category;
    }
    if (args.condition !== undefined) {
      patch.condition = args.condition;
    }
    if (args.isAvailable !== undefined) {
      patch.isAvailable = args.isAvailable;
    }

    await ctx.db.patch(args.toolId, patch);
    return { ok: true };
  },
});

export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }

    assertCanManageTool(authUser, tool.ownerId, "delete");

    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .filter((q) => q.eq(q.field("status"), "approved"))
      .collect();

    if (activeLoans.length > 0) {
      throw new Error(
        "Cannot delete a tool while it has an active approved loan. Mark it returned first."
      );
    }

    await ctx.db.delete(args.toolId);
    return { ok: true };
  },
});
