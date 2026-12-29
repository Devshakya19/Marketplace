"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Download, FileText, Loader2, ReceiptText } from "@/components/ui/icons";
import { getBuyerOrderInvoice, getBuyerOrderReceipt } from "@/lib/data/buyer";

interface OrderReceiptActionsProps {
  orderId: string;
  paid: boolean;
}

export function OrderReceiptActions({
  orderId,
  paid,
}: OrderReceiptActionsProps) {
  const [loadingReceipt, setLoadingReceipt] = useState(false);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const pollDocument = async (
    fetcher: (
      id: string,
    ) => Promise<
      | { status: "ready"; url: string }
      | { status: "pending" }
      | { status: "error"; error: string }
    >,
    pendingMessage: string,
  ) => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const res = await fetcher(orderId);
      if (res.status === "ready") {
        window.open(res.url, "_blank", "noopener,noreferrer");
        return;
      }
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    toast.info(pendingMessage);
  };

  const handleDownloadReceipt = async () => {
    setLoadingReceipt(true);
    try {
      await pollDocument(
        getBuyerOrderReceipt,
        "Receipt is still generating. Try again in a moment.",
      );
    } finally {
      setLoadingReceipt(false);
    }
  };

  const handleDownloadInvoice = async () => {
    setLoadingInvoice(true);
    try {
      await pollDocument(
        getBuyerOrderInvoice,
        "Invoice is still generating. Try again in a moment.",
      );
    } finally {
      setLoadingInvoice(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-3">
      {paid && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleDownloadReceipt}
          disabled={loadingReceipt}
        >
          {loadingReceipt ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ReceiptText className="h-3.5 w-3.5" />
          )}
          <span>Download receipt</span>
        </Button>
      )}
      {paid && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleDownloadInvoice}
          disabled={loadingInvoice}
        >
          {loadingInvoice ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileText className="h-3.5 w-3.5" />
          )}
          <span>Download invoice</span>
        </Button>
      )}
      {!paid && (
        <span className="inline-flex items-center gap-1.5 text-sm font-light text-muted-foreground">
          <Download className="h-3.5 w-3.5" />
          Receipt available once payment is completed.
        </span>
      )}
    </div>
  );
}
