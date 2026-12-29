import { cookies } from "next/headers";
import { NextResponse } from "next/server";

function getApiBaseUrl(): string {
  return (
    process.env.REPALIS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8000"
  );
}

function safeRelativePath(raw: string | null, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return fallback;
  }
  return raw;
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const clientSecret = url.searchParams.get("client_secret") || "";
  const redirectTo = safeRelativePath(
    url.searchParams.get("redirect_to"),
    "/in/en/account/orders",
  );
  const returnTo = safeRelativePath(
    url.searchParams.get("return_to"),
    "/in/en/cart",
  );
  const clearCart = url.searchParams.get("clear_cart") === "1";

  const failRedirect = (message: string) => {
    const target = new URL(returnTo, url.origin);
    target.searchParams.set("payment_error", message);
    return NextResponse.redirect(target, 303);
  };

  if (!clientSecret.startsWith("repalis_c_")) {
    return failRedirect("Invalid checkout session.");
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return failRedirect("Invalid payment callback payload.");
  }

  const errorDesc = formData.get("error[description]");
  if (typeof errorDesc === "string" && errorDesc.trim()) {
    return failRedirect(errorDesc.trim());
  }

  const razorpayOrderId = formData.get("razorpay_order_id");
  const razorpayPaymentId = formData.get("razorpay_payment_id");
  const razorpaySignature = formData.get("razorpay_signature");

  if (
    typeof razorpayOrderId !== "string" ||
    typeof razorpayPaymentId !== "string" ||
    typeof razorpaySignature !== "string" ||
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !razorpaySignature
  ) {
    return failRedirect("Payment was not completed.");
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("repalis_session")?.value;

  const confirmRes = await fetch(
    `${getApiBaseUrl()}/v1/checkouts/client/${encodeURIComponent(clientSecret)}/confirm`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionCookie
          ? { cookie: `repalis_session=${sessionCookie}` }
          : undefined),
      },
      body: JSON.stringify({
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
      }),
      cache: "no-store",
    },
  );

  if (!confirmRes.ok) {
    const err = (await confirmRes.json().catch(() => ({}))) as {
      detail?: unknown;
    };
    const msg =
      typeof err.detail === "string" && err.detail.trim()
        ? err.detail.trim()
        : "Payment verification failed.";
    return failRedirect(msg);
  }

  const successTarget = new URL(returnTo, url.origin);
  successTarget.searchParams.delete("payment_error");
  successTarget.searchParams.set("payment_status", "success");
  const response = NextResponse.redirect(successTarget, 303);
  if (clearCart) {
    response.cookies.delete("repalis_local_cart");
  }
  return response;
}
