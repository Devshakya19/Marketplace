"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CircleCheck } from "@/components/ui/icons";
import { useCart } from "@/contexts/CartContext";

export function CheckoutSuccessScreen({ basePath }: { basePath: string }) {
  const router = useRouter();
  const { refreshCart } = useCart();

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      await refreshCart();
      if (!active) return;
      toast.success("Order confirmed");
      router.replace(`${basePath}/account/orders`);
    }, 1800);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [basePath, refreshCart, router]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 py-24 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
        <CircleCheck aria-hidden="true" className="size-8" />
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">
        Payment successful
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your order is confirmed. Redirecting to your orders…
      </p>
      <Button asChild className="mt-6 h-10 rounded-full px-6 text-sm font-medium">
        <Link href={`${basePath}/account/orders`}>View your orders</Link>
      </Button>
    </div>
  );
}
