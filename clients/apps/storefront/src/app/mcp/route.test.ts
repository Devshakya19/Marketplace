// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn() }));

import { GET as ucpGet } from "../.well-known/ucp/route";
import { GET, POST } from "./route";

describe("MCP routes", () => {
  it("returns 404 for POST /mcp when storefront MCP is disabled", async () => {
    const response = await POST(
      new Request("https://shop.example/mcp", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(404);
  });

  it("returns 405 for GET /mcp", async () => {
    const response = await GET(new Request("https://shop.example/mcp"));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });

  it("returns 404 for /.well-known/ucp", async () => {
    const response = await ucpGet();
    expect(response.status).toBe(404);
  });
});
