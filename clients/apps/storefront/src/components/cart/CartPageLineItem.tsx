"use client";

import type { LineItem } from "@/lib/repalis/sdk";
import { useTranslations } from "next-intl";
import { CartLineItemOptions } from "@/components/cart/CartLineItemOptions";
import { CartPrice } from "@/components/cart/CartPrice";
import { LineItemGiftCardDetails } from "@/components/gift-cards/LineItemGiftCardDetails";
import { IntentLink } from "@/components/navigation/IntentLink";
import { Trash2 } from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import type { CartSellerMeta } from "@/lib/utils/currency-fx";

type CartPageLineItemProps = {
  item: LineItem & CartSellerMeta;
  basePath: string;
  disabled: boolean;
  onQuantityChange?: (quantity: number) => void;
  onRemove: () => void;
};

export function CartPageLineItem({
  item,
  basePath,
  disabled,
  onRemove,
}: CartPageLineItemProps) {
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const productHref = `${basePath}/products/${item.slug}`;

  return (
    <li className="p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <IntentLink
          href={productHref}
          tabIndex={-1}
          aria-hidden="true"
          className="group relative block size-18 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:size-20"
        >
          <ProductImage
            src={item.thumbnail_url}
            alt={item.name}
            fill
            className="h-full w-full object-contain object-center p-1.5 transition duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
            sizes="80px"
          />
        </IntentLink>

        <div className="min-w-0 flex-1">
          <h3 className="text-base font-medium leading-snug text-foreground">
            <IntentLink
              href={productHref}
              className="line-clamp-1 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {item.name}
            </IntentLink>
          </h3>
          {item.seller_name && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {item.seller_name}
            </p>
          )}
          <CartLineItemOptions
            item={item}
            className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground"
            optionClassName="inline-flex items-center gap-x-2"
          />
          <LineItemGiftCardDetails item={item} />
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <CartPrice
            amount={item.total}
            compareAtAmount={item.compare_at_amount}
            currency={item.currency}
            variant="detail"
            className="text-base font-medium tabular-nums"
          />
          <button
            type="button"
            aria-label={t("removeItemLabel", { name: item.name })}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
            <span>{tc("remove")}</span>
          </button>
        </div>
      </div>
    </li>
  );
}
