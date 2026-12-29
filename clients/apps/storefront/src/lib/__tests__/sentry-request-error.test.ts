import * as Sentry from "@sentry/nextjs";
import { RepalisError } from "@/lib/repalis/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isRateLimited, onRequestError } from "@/lib/sentry-request-error";

vi.mock("@sentry/nextjs", () => ({ captureRequestError: vi.fn() }));

const request = {
  path: "/us/en/c/kitchen/juicers",
  method: "POST",
  headers: {},
};
const context = {
  routerKind: "App Router",
  routePath: "/[country]/[locale]/c/[...permalink]",
  routeType: "render",
} as const;

function repalisError(status: number, code: string) {
  return new RepalisError({ error: { code, message: "Failed" } }, status);
}

describe("isRateLimited", () => {
  it("is true for a Store API 429", () => {
    expect(isRateLimited(repalisError(429, "rate_limit_exceeded"))).toBe(true);
  });

  it("is true when only the code survived", () => {
    expect(isRateLimited({ code: "rate_limit_exceeded" })).toBe(true);
  });

  it("is false for other errors", () => {
    expect(isRateLimited(repalisError(500, "internal_error"))).toBe(false);
    expect(isRateLimited(new Error("boom"))).toBe(false);
    expect(isRateLimited(null)).toBe(false);
  });
});

describe("onRequestError", () => {
  afterEach(() => vi.mocked(Sentry.captureRequestError).mockClear());

  it("does not report a rate-limited request", () => {
    onRequestError(repalisError(429, "rate_limit_exceeded"), request, context);

    expect(Sentry.captureRequestError).not.toHaveBeenCalled();
  });

  it("reports every other error", () => {
    const error = repalisError(500, "internal_error");
    onRequestError(error, request, context);

    expect(Sentry.captureRequestError).toHaveBeenCalledWith(
      error,
      request,
      context,
    );
  });
});
