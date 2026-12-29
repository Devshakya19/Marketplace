import { getDefaultCountry, getDefaultLocale } from "@/lib/store";

export function agentCheckoutPath(cart: { id: string; token: string }): string {
  const query = new URLSearchParams({ id: cart.id, token: cart.token });
  return `/${getDefaultCountry()}/${getDefaultLocale()}/cart/resume?${query}`;
}

function notConfigured(): Response {
  return Response.json(
    {
      error: {
        code: "not_found",
        message: "This storefront has no MCP server.",
      },
    },
    { status: 404 },
  );
}

export async function storeMcpResponse(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  return notConfigured();
}

export async function ucpProfileResponse(): Promise<Response> {
  return notConfigured();
}
