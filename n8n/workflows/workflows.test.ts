import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const workflowsDir = path.resolve(__dirname);

describe("n8n exported workflow JSONs", () => {
  const files = fs
    .readdirSync(workflowsDir)
    .filter((f) => f.endsWith(".json"));

  it("includes at least 2 operational workflows plus an error handler", () => {
    expect(files).toContain("request-notification.json");
    expect(files).toContain("overdue-reminders.json");
    expect(files).toContain("error-handler.json");
  });

  it.each(files)("%s has valid structure and zero hardcoded secrets", (file) => {
    const raw = fs.readFileSync(path.join(workflowsDir, file), "utf-8");
    const parsed = JSON.parse(raw);

    expect(typeof parsed.name).toBe("string");
    expect(Array.isArray(parsed.nodes)).toBe(true);
    expect(typeof parsed.connections).toBe("object");

    // Ensure no hardcoded API keys or tokens
    expect(raw).not.toMatch(/sk_(test|live)_[A-Za-z0-9]+/);
    expect(raw).not.toMatch(/pk_(test|live)_[A-Za-z0-9]+/);
    expect(raw).not.toMatch(/xoxb-[A-Za-z0-9-]+/);
    expect(raw).not.toMatch(/ghp_[A-Za-z0-9]+/);

    // Ensure HTTP Request nodes configure retryOnFail
    const httpNodes = parsed.nodes.filter(
      (n: { type?: string }) => n.type === "n8n-nodes-base.httpRequest"
    );
    for (const node of httpNodes) {
      expect(node.retryOnFail).toBe(true);
    }

    // Operational workflows must wire the errorWorkflow
    if (file !== "error-handler.json") {
      expect(parsed.settings?.errorWorkflow).toBe("lendloop-error-handler");
    }
  });
});
