import type { Category, Collection } from "@/lib/repalis/sdk";
import dynamic from "next/dynamic";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { CartButton } from "@/components/layout/CartButton";
import {
  DesktopMegaMenu,
  type DesktopMenuLink,
} from "@/components/layout/DesktopMegaMenu";
import { headerIconActionClass } from "@/components/layout/link-styles";
import { toNavCategories } from "@/components/layout/navigation";
import { StoreLogo } from "@/components/layout/StoreLogo";
import { WishlistLink } from "@/components/layout/WishlistLink";
import { SearchBar } from "@/components/search/SearchBar";
import { User } from "@/components/ui/icons";
import { getStore } from "@/lib/data/store";
import { isMarketplaceEnabled } from "@/lib/repalis";
import { cn } from "@/lib/utils";

const LazyMobileMenu = dynamic(
  () =>
    import("@/components/layout/MobileMenu").then((mod) => ({
      default: mod.MobileMenu,
    })),
  {
    loading: () => <div aria-hidden="true" className="size-6 xl:hidden" />,
  },
);

const LazyRegionPreferences = dynamic(
  () =>
    import("@/components/layout/RegionPreferences").then((mod) => ({
      default: mod.RegionPreferences,
    })),
  { loading: () => null },
);

interface HeaderProps {
  basePath: string;
  locale: Locale;
  /** Shown below `xl`: the menu button and its drawer. */
  mobileNavigation: ReactNode;
  /** Shown from `xl`: the category links and their panels. */
  desktopNavigation: ReactNode;
}

interface HeaderDesktopNavigationProps {
  rootCategories: Category[];
  basePath: string;
  locale: Locale;
}

/** The top-level categories and the store's other sections, inline from `xl`. */
export async function HeaderDesktopNavigation({
  rootCategories,
  basePath,
  locale,
}: HeaderDesktopNavigationProps) {
  const t = await getTranslations({ locale, namespace: "header" });
  const links: DesktopMenuLink[] = [
    {
      key: "collections",
      href: `${basePath}/collections`,
      label: t("collections"),
    },
    ...(isMarketplaceEnabled()
      ? [{ key: "sellers", href: `${basePath}/sellers`, label: t("sellers") }]
      : []),
  ];

  return (
    <DesktopMegaMenu
      categories={toNavCategories(rootCategories)}
      links={links}
      basePath={basePath}
    />
  );
}

interface HeaderMobileMenuProps {
  rootCategories: Category[];
  collections?: Collection[];
  basePath: string;
}

export function HeaderMobileMenu({
  rootCategories,
  collections,
  basePath,
}: HeaderMobileMenuProps) {
  return (
    <LazyMobileMenu
      rootCategories={toNavCategories(rootCategories)}
      collections={collections}
      basePath={basePath}
      marketplaceEnabled={isMarketplaceEnabled()}
    />
  );
}

export async function Header({
  basePath,
  locale,
  mobileNavigation,
  desktopNavigation,
}: HeaderProps) {
  const [t, ta, store] = await Promise.all([
    getTranslations({ locale, namespace: "header" }),
    getTranslations({ locale, namespace: "announcement" }),
    getStore(locale),
  ]);

  return (
    <header className="sticky top-0 z-30 bg-background">
      <AnnouncementBar
        label={ta("label")}
        messages={[ta("newArrivals")]}
        aside={<LazyRegionPreferences variant="header" />}
      />
      {/* Its height is --site-header-height in globals.css. */}
      <div className="border-b border-border bg-background">
        <div className="flex h-16 w-full items-center gap-4 px-5 md:gap-6 md:px-8 xl:h-18 xl:gap-8">
          <Link
            href={basePath || "/"}
            aria-label={t("storeHome", { store: store.name })}
            className="inline-flex shrink-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <StoreLogo name={store.name} logoUrl={store.logo_url} />
          </Link>
          <div className="hidden h-full min-w-0 flex-1 xl:block">
            {desktopNavigation}
          </div>
          <div className="ml-auto flex items-center gap-4 md:gap-6">
            <div className="hidden w-56 md:block lg:w-72">
              <SearchBar basePath={basePath} />
            </div>
            <WishlistLink
              href={`${basePath}/account/wishlist`}
              className="hidden xl:inline-flex"
            />
            <Link
              href={`${basePath}/account`}
              aria-label={t("account")}
              className={cn(headerIconActionClass, "hidden xl:inline-flex")}
            >
              <User aria-hidden="true" className="size-6" />
            </Link>
            <CartButton />
            <div className="flex items-center xl:hidden">
              {mobileNavigation}
            </div>
          </div>
        </div>
        <div className="border-t border-border px-5 py-2.5 md:hidden">
          <SearchBar basePath={basePath} />
        </div>
      </div>
    </header>
  );
}
