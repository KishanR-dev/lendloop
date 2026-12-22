import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUserRecord } from "./users";
import {
  assertAdmin,
  assertAuthenticated,
  assertCanBorrowTool,
  assertCanDecideLoan,
  assertCanMarkReturned,
} from "./lib/rbac";
import { isLoanOverdue, toIsoDateString, validateDateRange } from "./lib/dates";

export const createRequest = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }

    assertCanBorrowTool(authUser, tool.ownerId, tool.isAvailable);
    validateDateRange(args.startDate, args.endDate);

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      toolName: tool.name,
      toolCategory: tool.category,
      ownerId: tool.ownerId,
      borrowerId: authUser._id as never,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      notes: args.notes?.trim().slice(0, 300),
      reminderCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.notifications.dispatchRequestEvent,
      {
        loanId,
        eventType: "borrow_request.created",
      }
    );

    return loanId;
  },
});

export const approveRequest = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan request not found.");
    }

    assertCanDecideLoan(authUser, loan.ownerId);

    if (loan.status !== "pending") {
      throw new Error("Only pending requests can be approved.");
    }

    const tool = await ctx.db.get(loan.toolId);
    if (!tool || !tool.isAvailable) {
      throw new Error("Tool is no longer available.");
    }

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "approved",
      updatedAt: now,
    });
    await ctx.db.patch(tool._id, {
      isAvailable: false,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.notifications.dispatchRequestEvent,
      {
        loanId: loan._id,
        eventType: "borrow_request.approved",
      }
    );

    return { ok: true };
  },
});

export const declineRequest = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan request not found.");
    }

    assertCanDecideLoan(authUser, loan.ownerId);

    if (loan.status !== "pending") {
      throw new Error("Only pending requests can be declined.");
    }

    await ctx.db.patch(loan._id, {
      status: "declined",
      updatedAt: Date.now(),
    });

    await ctx.scheduler.runAfter(
      0,
      internal.notifications.dispatchRequestEvent,
      {
        loanId: loan._id,
        eventType: "borrow_request.declined",
      }
    );

    return { ok: true };
  },
});

export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found.");
    }

    assertCanMarkReturned(authUser, loan.ownerId);

    if (loan.status !== "approved") {
      throw new Error("Only approved loans can be marked as returned.");
    }

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "returned",
      updatedAt: now,
    });

    const tool = await ctx.db.get(loan.toolId);
    if (tool) {
      await ctx.db.patch(tool._id, {
        isAvailable: true,
        updatedAt: now,
      });
    }

    await ctx.scheduler.runAfter(
      0,
      internal.notifications.dispatchRequestEvent,
      {
        loanId: loan._id,
        eventType: "borrow_request.returned",
      }
    );

    return { ok: true };
  },
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", authUser._id as never))
      .order("desc")
      .collect();

    return await Promise.all(
      loans.map(async (loan) => {
        const owner = await ctx.db.get(loan.ownerId);
        return {
          ...loan,
          ownerName: owner?.name ?? "Community Member",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
        };
      })
    );
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAuthenticated(authUser);

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", authUser._id as never))
      .order("desc")
      .collect();

    return await Promise.all(
      loans.map(async (loan) => {
        const borrower = await ctx.db.get(loan.borrowerId);
        return {
          ...loan,
          borrowerName: borrower?.name ?? "Community Member",
        };
      })
    );
  },
});

export const listAllLoans = query({
  args: {},
  handler: async (ctx) => {
    const authUser = await getAuthUserRecord(ctx);
    assertAdmin(authUser);

    const loans = await ctx.db.query("loans").order("desc").collect();
    return await Promise.all(
      loans.map(async (loan) => {
        const [owner, borrower] = await Promise.all([
          ctx.db.get(loan.ownerId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          ...loan,
          ownerName: owner?.name ?? "Unknown",
          borrowerName: borrower?.name ?? "Unknown",
        };
      })
    );
  },
});

/**
 * Internal query used by notifications action to construct data-minimized webhook payloads.
 */
export const getNotificationContext = internalQuery({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      return null;
    }
    const [owner, borrower] = await Promise.all([
      ctx.db.get(loan.ownerId),
      ctx.db.get(loan.borrowerId),
    ]);
    return {
      loanId: loan._id,
      toolName: loan.toolName,
      status: loan.status,
      startDate: loan.startDate,
      endDate: loan.endDate,
      ownerName: owner?.name ?? "Owner",
      ownerEmail: owner?.email ?? "",
      borrowerName: borrower?.name ?? "Borrower",
      borrowerEmail: borrower?.email ?? "",
    };
  },
});

export const logAutomationEvent = internalMutation({
  args: {
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder")
    ),
    status: v.union(
      v.literal("dispatched"),
      v.literal("sent"),
      v.literal("failed")
    ),
    idempotencyKey: v.string(),
    summary: v.string(),
    createdAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { deduplicated: true };
    }

    await ctx.db.insert("automationLogs", {
      loanId: args.loanId,
      eventType: args.eventType,
      status: args.status,
      idempotencyKey: args.idempotencyKey,
      summary: args.summary,
      createdAt: args.createdAt,
    });

    await ctx.db.patch(args.loanId, {
      lastAutomationEvent: args.summary,
      lastAutomationAt: args.createdAt,
    });

    return { deduplicated: false };
  },
});

/**
 * Internal query called by Convex HTTP endpoint for n8n Workflow 2 (Overdue Reminders).
 * Returns strictly minimal fields for approved loans past their return date that have not
 * already been reminded today.
 */
export const listOverdueLoansInternal = internalQuery({
  args: {
    todayIso: v.string(),
  },
  handler: async (ctx, args) => {
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const overdue = approvedLoans.filter((loan) => {
      if (!isLoanOverdue(loan.status, loan.endDate, args.todayIso)) {
        return false;
      }
      if (
        loan.lastReminderSentAt &&
        toIsoDateString(loan.lastReminderSentAt) === args.todayIso
      ) {
        return false;
      }
      return true;
    });

    return await Promise.all(
      overdue.map(async (loan) => {
        const borrower = await ctx.db.get(loan.borrowerId);
        return {
          loanId: loan._id,
          toolName: loan.toolName,
          endDate: loan.endDate,
          borrowerName: borrower?.name ?? "Borrower",
          borrowerEmail: borrower?.email ?? "",
          idempotencyKey: `overdue:${loan._id}:${args.todayIso}`,
        };
      })
    );
  },
});

/**
 * Idempotent write-back invoked by n8n Workflow 2 after sending an overdue reminder.
 */
export const recordReminderSent = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    summary: v.string(),
    sentAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { ok: true, deduplicated: true };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      return { ok: false, error: "Loan not found." };
    }

    await ctx.db.insert("automationLogs", {
      loanId: args.loanId,
      eventType: "overdue_reminder",
      status: "sent",
      idempotencyKey: args.idempotencyKey,
      summary: args.summary,
      createdAt: args.sentAt,
    });

    await ctx.db.patch(args.loanId, {
      lastReminderSentAt: args.sentAt,
      reminderCount: (loan.reminderCount ?? 0) + 1,
      lastAutomationEvent: args.summary,
      lastAutomationAt: args.sentAt,
    });

    return { ok: true, deduplicated: false };
  },
});
