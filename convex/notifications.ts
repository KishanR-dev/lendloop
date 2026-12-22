import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { signWebhookPayload } from "./lib/hmac";

export const dispatchRequestEvent = internalAction({
  args: {
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("borrow_request.created"),
      v.literal("borrow_request.approved"),
      v.literal("borrow_request.declined"),
      v.literal("borrow_request.returned")
    ),
  },
  handler: async (ctx, args) => {
    const context = await ctx.runQuery(internal.loans.getNotificationContext, {
      loanId: args.loanId,
    });
    if (!context) {
      return;
    }

    const isOwnerRecipient = args.eventType === "borrow_request.created";
    const recipientRole = isOwnerRecipient ? "owner" : "borrower";
    const recipientName = isOwnerRecipient
      ? context.ownerName
      : context.borrowerName;
    const recipientEmail = isOwnerRecipient
      ? context.ownerEmail
      : context.borrowerEmail;

    const timestampMs = Date.now();
    const idempotencyKey = `${args.eventType}:${args.loanId}:${timestampMs}`;

    // Strictly minimal payload: no full user records, no unrelated metadata
    const payloadObj = {
      eventId: idempotencyKey,
      eventType: args.eventType,
      loanId: context.loanId,
      toolName: context.toolName,
      status: context.status,
      startDate: context.startDate,
      endDate: context.endDate,
      recipientRole,
      recipientName,
      recipientEmail,
      timestamp: timestampMs,
    };

    const webhookUrl = process.env.N8N_WEBHOOK_URL;
    const webhookSecret = process.env.N8N_WEBHOOK_SECRET;

    if (!webhookUrl || !webhookSecret) {
      await ctx.runMutation(internal.loans.logAutomationEvent, {
        loanId: args.loanId,
        eventType: "request_notification",
        status: "failed",
        idempotencyKey,
        summary: "Webhook skipped (N8N_WEBHOOK_URL or N8N_WEBHOOK_SECRET not set)",
        createdAt: timestampMs,
      });
      return;
    }

    const body = JSON.stringify(payloadObj);
    const signature = await signWebhookPayload(body, webhookSecret, timestampMs);

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Signature": signature,
          "X-LendLoop-Timestamp": String(timestampMs),
        },
        body,
      });

      const status = response.ok ? "dispatched" : "failed";
      const labelMap: Record<typeof args.eventType, string> = {
        "borrow_request.created": "Request notification sent to owner",
        "borrow_request.approved": "Approval notification sent to borrower",
        "borrow_request.declined": "Decline notification sent to borrower",
        "borrow_request.returned": "Return confirmation sent",
      };

      await ctx.runMutation(internal.loans.logAutomationEvent, {
        loanId: args.loanId,
        eventType: "request_notification",
        status,
        idempotencyKey,
        summary: response.ok
          ? labelMap[args.eventType]
          : `Webhook failed (${response.status})`,
        createdAt: timestampMs,
      });
    } catch (error) {
      await ctx.runMutation(internal.loans.logAutomationEvent, {
        loanId: args.loanId,
        eventType: "request_notification",
        status: "failed",
        idempotencyKey,
        summary: `Webhook error: ${error instanceof Error ? error.message : "Unknown"}`,
        createdAt: timestampMs,
      });
    }
  },
});
