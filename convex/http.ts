import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { verifyWebhookSignature } from "./lib/hmac";
import { toIsoDateString } from "./lib/dates";

const http = httpRouter();

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * GET /api/overdue-loans
 * Authenticated via HMAC-SHA256 signature of `<timestamp>.GET:/api/overdue-loans`
 */
http.route({
  path: "/api/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.N8N_WEBHOOK_SECRET ?? "";
    const verification = await verifyWebhookSignature({
      payload: "GET:/api/overdue-loans",
      signatureHeader: request.headers.get("X-LendLoop-Signature"),
      timestampHeader: request.headers.get("X-LendLoop-Timestamp"),
      secret,
    });

    if (!verification.valid) {
      return jsonResponse({ error: verification.reason ?? "Unauthorized" }, 401);
    }

    const todayIso = toIsoDateString(Date.now());
    const overdueLoans = await ctx.runQuery(
      internal.loans.listOverdueLoansInternal,
      { todayIso }
    );

    return jsonResponse({
      date: todayIso,
      count: overdueLoans.length,
      loans: overdueLoans,
    });
  }),
});

/**
 * POST /api/overdue-reminder-ack
 * Idempotent write-back from n8n Workflow 2 after sending an overdue reminder.
 */
http.route({
  path: "/api/overdue-reminder-ack",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const secret = process.env.N8N_WEBHOOK_SECRET ?? "";

    const verification = await verifyWebhookSignature({
      payload: rawBody,
      signatureHeader: request.headers.get("X-LendLoop-Signature"),
      timestampHeader: request.headers.get("X-LendLoop-Timestamp"),
      secret,
    });

    if (!verification.valid) {
      return jsonResponse({ error: verification.reason ?? "Unauthorized" }, 401);
    }

    let parsed: {
      loanId?: string;
      idempotencyKey?: string;
      summary?: string;
      sentAt?: number;
    };

    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    if (!parsed.loanId || !parsed.idempotencyKey) {
      return jsonResponse(
        { error: "loanId and idempotencyKey are required" },
        400
      );
    }

    const result = await ctx.runMutation(internal.loans.recordReminderSent, {
      loanId: parsed.loanId as Id<"loans">,
      idempotencyKey: parsed.idempotencyKey,
      summary: parsed.summary ?? "Overdue reminder sent",
      sentAt:
        typeof parsed.sentAt === "number" ? parsed.sentAt : Date.now(),
    });

    return jsonResponse(result, result.ok ? 200 : 404);
  }),
});

export default http;
