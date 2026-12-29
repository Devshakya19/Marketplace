import { RepalisError } from "./errors";
import { formatMoney } from "./money";
import type {
  Cart,
  Category,
  Collection,
  Customer,
  InvoiceRequest,
  Media,
  Order,
  OrderGroup,
  PaginatedResponse,
  Price,
  Product,
  RequestOptions,
  Variant,
  Wishlist,
} from "./types";

function normalizeRepalisPrice(raw: Record<string, unknown>): Price | null {
  if (raw.price && typeof raw.price === "object") {
    return raw.price as Price;
  }
  const prices = Array.isArray(raw.prices)
    ? (raw.prices as Record<string, unknown>[])
    : [];
  const active = prices.find((p) => !p.is_archived) ?? prices[0];
  if (!active) return null;

  const currency = String(active.price_currency ?? "USD").toUpperCase();
  const cents =
    typeof active.price_amount === "number"
      ? active.price_amount
      : typeof active.price_per_seat === "number"
        ? active.price_per_seat
        : active.amount_type === "free"
          ? 0
          : null;

  return {
    id: active.id ? String(active.id) : undefined,
    amount: cents !== null ? (cents / 100).toFixed(2) : null,
    amount_in_cents: cents,
    currency,
    display_amount:
      cents === 0
        ? "Free"
        : cents !== null
          ? formatMoney(cents / 100, currency)
          : null,
  };
}

function normalizeRepalisProduct(raw: Record<string, unknown>): Product {
  const id = String(raw.id ?? "");
  const slug =
    typeof raw.slug === "string" && raw.slug.length > 0 ? raw.slug : id;
  const purchasable =
    typeof raw.purchasable === "boolean" ? raw.purchasable : !raw.is_archived;
  const in_stock =
    typeof raw.in_stock === "boolean" ? raw.in_stock : !raw.is_archived;
  const price = normalizeRepalisPrice(raw);

  const rawMedias = Array.isArray(raw.media)
    ? (raw.media as Record<string, unknown>[])
    : Array.isArray(raw.medias)
      ? (raw.medias as Record<string, unknown>[])
      : [];
  const media: Media[] = rawMedias.map((m) => ({
    id: String(m.id ?? ""),
    url: (m.public_url ?? m.url ?? m.original_url) as string | undefined,
    original_url: (m.public_url ?? m.original_url ?? m.url) as string | undefined,
    thumbnail_url: (m.public_url ?? m.thumbnail_url ?? m.url ?? null) as string | null,
    alt: (m.alt ?? m.name ?? raw.name ?? null) as string | null,
    variant_ids: Array.isArray(m.variant_ids)
      ? (m.variant_ids as string[])
      : [],
  }));

  const thumbnail_url =
    (raw.thumbnail_url as string | null | undefined) ??
    media[0]?.thumbnail_url ??
    media[0]?.url ??
    null;

  const defaultVariant: Variant =
    (raw.default_variant as Variant | null | undefined) ?? {
      id,
      price,
      purchasable,
      in_stock,
      options_text: "",
      option_values: [],
      media,
      thumbnail_url,
      is_master: true,
    };

  return {
    ...(raw as unknown as Product),
    id,
    slug,
    name: String(raw.name ?? ""),
    description: (raw.description as string | null) ?? null,
    description_html:
      (raw.description_html as string | null) ??
      (raw.description ? String(raw.description) : null),
    meta_description: (raw.meta_description as string | null) ?? null,
    meta_title: (raw.meta_title as string | null) ?? null,
    meta_keywords: (raw.meta_keywords as string | null) ?? null,
    price,
    purchasable,
    in_stock,
    media,
    thumbnail_url,
    default_variant: defaultVariant,
    default_variant_id:
      (raw.default_variant_id as string | null | undefined) ?? id,
    variants: Array.isArray(raw.variants)
      ? (raw.variants as Variant[])
      : [defaultVariant],
    seller_id:
      (raw.seller_id as string | null | undefined) ??
      (raw.organization_id as string | null | undefined) ??
      null,
    updated_at: String(
      raw.updated_at ?? raw.modified_at ?? raw.created_at ?? new Date().toISOString(),
    ),
  };
}

export interface ClientConfig {
  baseUrl: string;
  publishableKey: string;
  channel?: string;
  fetch?: typeof fetch;
  retry?: boolean | { maxRetries?: number };
}

// Generic API resource proxy so storefront data modules and mocked tests work seamlessly
// while individual endpoints are migrated onto @repalis/client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyMethod = (...args: any[]) => Promise<any>;

export interface Client {
  request: <T = unknown>(
    method: string,
    path: string,
    options?: RequestOptions & { body?: unknown; params?: Record<string, unknown> },
  ) => Promise<T>;
  store: { get: AnyMethod };
  markets: { list: AnyMethod; resolve: AnyMethod; countries: { list: AnyMethod; get: AnyMethod } };
  countries: { list: AnyMethod; get: AnyMethod };
  products: {
    list: (...args: any[]) => Promise<PaginatedResponse<Product>>;
    get: (...args: any[]) => Promise<Product>;
    filters: AnyMethod;
  };
  categories: {
    list: (...args: any[]) => Promise<PaginatedResponse<Category>>;
    get: (...args: any[]) => Promise<Category>;
  };
  collections: {
    list: (...args: any[]) => Promise<PaginatedResponse<Collection>>;
    get: (...args: any[]) => Promise<Collection>;
    products: { list: (...args: any[]) => Promise<PaginatedResponse<Product>> };
  };
  sellers: { list: AnyMethod; get: AnyMethod };
  policies: { list: AnyMethod; get: AnyMethod };
  carts: {
    list: (...args: any[]) => Promise<PaginatedResponse<Cart>>;
    get: (...args: any[]) => Promise<Cart>;
    create: (...args: any[]) => Promise<Cart>;
    update: (...args: any[]) => Promise<Cart>;
    complete: (...args: any[]) => Promise<Order>;
    associate: (...args: any[]) => Promise<Cart>;
    rotateToken: (...args: any[]) => Promise<Cart>;
    addresses: { list: AnyMethod; update: (...args: any[]) => Promise<Cart> };
    items: {
      create: (...args: any[]) => Promise<Cart>;
      update: (...args: any[]) => Promise<Cart>;
      delete: (...args: any[]) => Promise<Cart>;
    };
    fulfillments: { update: (...args: any[]) => Promise<Cart> };
    payments: { create: AnyMethod };
    paymentSessions: { create: AnyMethod; get: AnyMethod; update: AnyMethod; complete: AnyMethod };
    discountCodes: { apply: (...args: any[]) => Promise<Cart>; remove: (...args: any[]) => Promise<Cart> };
    giftCards: { apply: (...args: any[]) => Promise<Cart>; remove: (...args: any[]) => Promise<Cart> };
    storeCredit: { apply: (...args: any[]) => Promise<Cart>; remove: (...args: any[]) => Promise<Cart> };
  };
  orders: {
    get: (...args: any[]) => Promise<Order | OrderGroup>;
    list: (...args: any[]) => Promise<PaginatedResponse<Order>>;
    invoices: { list: AnyMethod };
    invoiceRequests: { list: (...args: any[]) => Promise<PaginatedResponse<InvoiceRequest>>; create: AnyMethod };
    documents: { list: AnyMethod; create: AnyMethod; delete: AnyMethod; upload: AnyMethod };
  };
  auth: {
    start: AnyMethod;
    requestEmailOtp: AnyMethod;
    verifyEmailOtp: AnyMethod;
    complete: AnyMethod;
    login: AnyMethod;
    register: AnyMethod;
    refresh: AnyMethod;
    logout: AnyMethod;
  };
  customer: {
    get: (...args: any[]) => Promise<Customer>;
    update: (...args: any[]) => Promise<Customer>;
    orders: { list: AnyMethod; get: AnyMethod };
    addresses: { list: AnyMethod; get: AnyMethod; create: AnyMethod; update: AnyMethod; delete: AnyMethod };
    creditCards: { list: AnyMethod; delete: AnyMethod };
    giftCards: { list: AnyMethod; get: AnyMethod };
    storeCredits: { list: AnyMethod };
    wishlists: {
      list: (...args: any[]) => Promise<PaginatedResponse<Wishlist>>;
      get: (...args: any[]) => Promise<Wishlist>;
      create: (...args: any[]) => Promise<Wishlist>;
      update: (...args: any[]) => Promise<Wishlist>;
      delete: AnyMethod;
      items: { create: AnyMethod; delete: AnyMethod };
    };
    dataRequests: { list: AnyMethod; create: AnyMethod; confirm: AnyMethod };
    invoices: { list: AnyMethod; request: AnyMethod };
    orderDocuments: { list: AnyMethod; create: AnyMethod; delete: AnyMethod };
    paymentSetupSessions: { create: AnyMethod; complete: AnyMethod };
  };
  newsletter: { subscribe: AnyMethod; verify: AnyMethod; unsubscribe: AnyMethod };
  wishlists: {
    list: (...args: any[]) => Promise<PaginatedResponse<Wishlist>>;
    get: (...args: any[]) => Promise<Wishlist>;
    create: (...args: any[]) => Promise<Wishlist>;
    update: (...args: any[]) => Promise<Wishlist>;
    delete: AnyMethod;
    items: { create: AnyMethod; delete: AnyMethod };
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export function createClient(config: ClientConfig): Client {
  const fetchImpl = config.fetch ?? globalThis.fetch;
  const maxRetries = config.retry === false ? 0 : 2;

  async function request<T = unknown>(
    method: string,
    path: string,
    options: RequestOptions & { body?: unknown; params?: Record<string, unknown> } = {},
  ): Promise<T> {
    const base = config.baseUrl.replace(/\/$/, "");
    const url = new URL(`${base}${path.startsWith("/") ? path : `/${path}`}`);
    if (options.params) {
      for (const [k, v] of Object.entries(options.params)) {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(config.publishableKey ? { Authorization: `Bearer ${config.publishableKey}` } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.locale ? { "Accept-Language": options.locale } : {}),
      ...(options.buyerIp ? { "X-Forwarded-For": options.buyerIp } : {}),
      ...(options.headers ?? {}),
    };

    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetchImpl(url.toString(), {
          method,
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: options.signal,
        });
        if (!res.ok) {
          let errBody: Record<string, unknown> = {};
          try {
            errBody = (await res.json()) as Record<string, unknown>;
          } catch {
            // ignore non-json error body
          }
          const msg =
            (typeof errBody.detail === "string" && errBody.detail) ||
            (typeof errBody.message === "string" && errBody.message) ||
            res.statusText ||
            "Request failed";
          throw new RepalisError(msg, res.status, String(errBody.code ?? "api_error"), errBody);
        }
        if (res.status === 204) return undefined as T;
        return (await res.json()) as T;
      } catch (err) {
        lastError = err;
        if (attempt < maxRetries && (method === "GET" || method === "HEAD")) {
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }

  const emptyPage = (page = 1, limit = 25) => ({
    data: [],
    meta: { page, limit, count: 0, pages: 0 },
  });

  const REPALIS_LOCALES = [
    "en",
    "de",
    "es",
    "fr",
    "hu",
    "it",
    "ja",
    "ko",
    "nl",
    "pl",
    "pt",
    "pt-PT",
    "sv",
    "tr",
    "zh-TW",
  ];

  const REPALIS_MARKETS = [
    {
      id: "mkt_us",
      name: "United States",
      currency: "USD",
      default_locale: "en",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["US"],
      countries: [{ iso: "US", name: "United States", states_required: true, zipcode_required: true }],
      default: true,
    },
    {
      id: "mkt_in",
      name: "India",
      currency: "INR",
      default_locale: "en",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["IN"],
      countries: [{ iso: "IN", name: "India", states_required: true, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_gb",
      name: "United Kingdom",
      currency: "GBP",
      default_locale: "en",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["GB"],
      countries: [{ iso: "GB", name: "United Kingdom", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_eu",
      name: "Europe",
      currency: "EUR",
      default_locale: "de",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["DE", "FR", "ES", "IT", "NL", "PT"],
      countries: [
        { iso: "DE", name: "Germany", states_required: false, zipcode_required: true },
        { iso: "FR", name: "France", states_required: false, zipcode_required: true },
        { iso: "ES", name: "Spain", states_required: false, zipcode_required: true },
        { iso: "IT", name: "Italy", states_required: false, zipcode_required: true },
        { iso: "NL", name: "Netherlands", states_required: false, zipcode_required: true },
        { iso: "PT", name: "Portugal", states_required: false, zipcode_required: true },
      ],
      default: false,
    },
    {
      id: "mkt_pl",
      name: "Poland",
      currency: "PLN",
      default_locale: "pl",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["PL"],
      countries: [{ iso: "PL", name: "Poland", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_hu",
      name: "Hungary",
      currency: "HUF",
      default_locale: "hu",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["HU"],
      countries: [{ iso: "HU", name: "Hungary", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_se",
      name: "Sweden",
      currency: "SEK",
      default_locale: "sv",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["SE"],
      countries: [{ iso: "SE", name: "Sweden", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_jp",
      name: "Japan",
      currency: "JPY",
      default_locale: "ja",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["JP"],
      countries: [{ iso: "JP", name: "Japan", states_required: true, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_kr",
      name: "South Korea",
      currency: "KRW",
      default_locale: "ko",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["KR"],
      countries: [{ iso: "KR", name: "South Korea", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_tr",
      name: "Turkey",
      currency: "TRY",
      default_locale: "tr",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["TR"],
      countries: [{ iso: "TR", name: "Turkey", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_tw",
      name: "Taiwan",
      currency: "TWD",
      default_locale: "zh-TW",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["TW"],
      countries: [{ iso: "TW", name: "Taiwan", states_required: false, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_br",
      name: "Brazil",
      currency: "BRL",
      default_locale: "pt",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["BR"],
      countries: [{ iso: "BR", name: "Brazil", states_required: true, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_ca",
      name: "Canada",
      currency: "CAD",
      default_locale: "en",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["CA"],
      countries: [{ iso: "CA", name: "Canada", states_required: true, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_au",
      name: "Australia",
      currency: "AUD",
      default_locale: "en",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["AU"],
      countries: [{ iso: "AU", name: "Australia", states_required: true, zipcode_required: true }],
      default: false,
    },
    {
      id: "mkt_ch",
      name: "Switzerland",
      currency: "CHF",
      default_locale: "de",
      supported_locales: REPALIS_LOCALES,
      country_codes: ["CH"],
      countries: [{ iso: "CH", name: "Switzerland", states_required: false, zipcode_required: true }],
      default: false,
    },
  ];
  const allCountries = REPALIS_MARKETS.flatMap((m) => m.countries);
  const defaultMarket = REPALIS_MARKETS[0];

  async function fallbackOn404<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof RepalisError && err.status === 404) {
        return fallback;
      }
      throw err;
    }
  }

  return {
    request,
    store: {
      get: (opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", "/v1/storefront/store", opts),
          {
            id: "repalis_marketplace",
            name: "Repalis Marketplace",
            url: "https://marketplace.repalis.com",
            default_currency: "USD",
            default_locale: "en",
            default_country_iso: "US",
            supported_currencies: REPALIS_MARKETS.map((m) => m.currency),
            supported_locales: REPALIS_LOCALES,
          },
        ),
    },
    markets: {
      list: (opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", "/v1/storefront/markets", opts),
          { data: REPALIS_MARKETS, meta: { page: 1, limit: 25, count: REPALIS_MARKETS.length, pages: 1 } },
        ),
      resolve: (country: string, opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", `/v1/storefront/markets/${encodeURIComponent(country)}`, opts),
          REPALIS_MARKETS.find((m) =>
            m.country_codes.includes(country.toUpperCase()),
          ) ?? defaultMarket,
        ),
      countries: {
        list: (opts?: RequestOptions) =>
          fallbackOn404(
            () => request("GET", "/v1/storefront/countries", opts),
            { data: allCountries, meta: { page: 1, limit: 50, count: allCountries.length, pages: 1 } },
          ),
        get: (iso: string, opts?: RequestOptions) =>
          fallbackOn404(
            () => request("GET", `/v1/storefront/countries/${encodeURIComponent(iso)}`, opts),
            allCountries.find((c) => c.iso === iso.toUpperCase()) ?? allCountries[0],
          ),
      },
    },
    countries: {
      list: (opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", "/v1/storefront/countries", opts),
          { data: allCountries, meta: { page: 1, limit: 50, count: allCountries.length, pages: 1 } },
        ),
      get: (iso: string, opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", `/v1/storefront/countries/${encodeURIComponent(iso)}`, opts),
          allCountries.find((c) => c.iso === iso.toUpperCase()) ?? allCountries[0],
        ),
    },
    products: {
      list: async (params?: Record<string, unknown>, opts?: RequestOptions) => {
        const mappedParams: Record<string, unknown> = {};
        if (params?.page !== undefined) mappedParams.page = params.page;
        if (params?.limit !== undefined) mappedParams.limit = params.limit;
        const queryText = params?.q ?? params?.search;
        if (queryText) mappedParams.q = queryText;
        const orgId =
          params?.organization_id ?? params?.seller_id_eq ?? params?.seller_id;
        if (orgId) mappedParams.organization_id = orgId;
        if (params?.organization_slug) {
          mappedParams.organization_slug = params.organization_slug;
        }
        if (params?.sort) {
          mappedParams.sort = params.sort;
        }
        if (params?.billing_type) {
          mappedParams.billing_type = params.billing_type;
        }
        if (params?.free_only) {
          mappedParams.free_only = params.free_only;
        }
        if (params?.min_price !== undefined) {
          mappedParams.min_price = params.min_price;
        }
        if (params?.max_price !== undefined) {
          mappedParams.max_price = params.max_price;
        }

        const res = await request<Record<string, unknown>>(
          "GET",
          "/v1/marketplace/products",
          { ...opts, params: mappedParams },
        );
        if (Array.isArray(res.items)) {
          const pag = (res.pagination as Record<string, number>) ?? {};
          return {
            data: (res.items as Record<string, unknown>[]).map(normalizeRepalisProduct),
            meta: {
              page: Number(params?.page ?? 1),
              limit: Number(params?.limit ?? 25),
              count: pag.total_count ?? res.items.length,
              pages: pag.max_page ?? 1,
            },
          };
        }
        const pageRes = res as unknown as PaginatedResponse<Record<string, unknown>>;
        return {
          ...pageRes,
          data: Array.isArray(pageRes.data)
            ? pageRes.data.map(normalizeRepalisProduct)
            : [],
        };
      },
      get: async (slugOrId: string, params?: Record<string, unknown>, opts?: RequestOptions) => {
        const raw = await request<Record<string, unknown>>(
          "GET",
          `/v1/marketplace/products/${encodeURIComponent(slugOrId)}`,
          { ...opts, params },
        );
        if (!raw.seller && typeof raw.organization_id === "string") {
          try {
            const sellersRes = await request<Record<string, unknown>>(
              "GET",
              "/v1/marketplace/sellers",
              { ...opts, params: { limit: 100 } },
            );
            const items = Array.isArray(sellersRes.items)
              ? (sellersRes.items as Record<string, unknown>[])
              : [];
            const match = items.find((s) => s.id === raw.organization_id);
            if (match) {
              raw.seller = {
                id: String(match.id),
                name: String(match.name ?? ""),
                slug: String(match.slug ?? match.id ?? ""),
              };
            }
          } catch {
            // Non-fatal: product still renders without seller attribution.
          }
        }
        return normalizeRepalisProduct(raw);
      },
      filters: () =>
        Promise.resolve({
          filters: [],
          sort_options: [
            { id: "newest", label: "Newest" },
            { id: "price_asc", label: "Price: Low to High" },
            { id: "price_desc", label: "Price: High to Low" },
            { id: "name_asc", label: "Name: A to Z" },
            { id: "name_desc", label: "Name: Z to A" },
          ],
        }),
    },
    categories: {
      list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", "/v1/storefront/categories", { ...opts, params }),
          emptyPage(),
        ),
      get: (permalink: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
        request("GET", `/v1/storefront/categories/${encodeURIComponent(permalink)}`, { ...opts, params }),
    },
    collections: {
      list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", "/v1/storefront/collections", { ...opts, params }),
          emptyPage(),
        ),
      get: (permalink: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
        request("GET", `/v1/storefront/collections/${encodeURIComponent(permalink)}`, { ...opts, params }),
      products: {
        list: (id: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
          fallbackOn404(
            () => request("GET", `/v1/storefront/collections/${encodeURIComponent(id)}/products`, { ...opts, params }),
            emptyPage(),
          ),
      },
    },
    sellers: {
      list: async (params?: Record<string, unknown>, opts?: RequestOptions) => {
        const res = await request<Record<string, unknown>>(
          "GET",
          "/v1/marketplace/sellers",
          { ...opts, params },
        );
        if (Array.isArray(res.items)) {
          const pag = (res.pagination as Record<string, number>) ?? {};
          return {
            data: res.items,
            meta: {
              page: Number(params?.page ?? 1),
              limit: Number(params?.limit ?? 25),
              count: pag.total_count ?? res.items.length,
              pages: pag.max_page ?? 1,
            },
          };
        }
        return res;
      },
      get: (slug: string, opts?: RequestOptions) =>
        request("GET", `/v1/marketplace/sellers/${encodeURIComponent(slug)}`, opts),
    },
    policies: {
      list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
        fallbackOn404(
          () => request("GET", "/v1/storefront/policies", { ...opts, params }),
          emptyPage(),
        ),
      get: (slug: string, opts?: RequestOptions) =>
        request("GET", `/v1/storefront/policies/${encodeURIComponent(slug)}`, opts),
    },
    carts: {
      list: (opts?: RequestOptions) => request("GET", "/v1/storefront/carts", opts),
      get: (id: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
        request("GET", `/v1/storefront/carts/${encodeURIComponent(id)}`, { ...opts, params }),
      create: (body?: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/storefront/carts", { ...opts, body }),
      update: (id: string, body?: unknown, opts?: RequestOptions) =>
        request("PATCH", `/v1/storefront/carts/${encodeURIComponent(id)}`, { ...opts, body }),
      complete: (id: string, opts?: RequestOptions) =>
        request("POST", `/v1/storefront/carts/${encodeURIComponent(id)}/complete`, opts),
      associate: (id: string, opts?: RequestOptions) =>
        request("POST", `/v1/storefront/carts/${encodeURIComponent(id)}/associate`, opts),
      rotateToken: (id: string, opts?: RequestOptions) =>
        request("POST", `/v1/storefront/carts/${encodeURIComponent(id)}/rotate_token`, opts),
      addresses: {
        list: (id: string, opts?: RequestOptions) =>
          request("GET", `/v1/storefront/carts/${encodeURIComponent(id)}/addresses`, opts),
        update: (id: string, body?: unknown, opts?: RequestOptions) =>
          request("PATCH", `/v1/storefront/carts/${encodeURIComponent(id)}/addresses`, { ...opts, body }),
      },
      items: {
        create: (cartId: string, body?: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/items`, { ...opts, body }),
        update: (cartId: string, itemId: string, body?: unknown, opts?: RequestOptions) =>
          request("PATCH", `/v1/storefront/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(itemId)}`, { ...opts, body }),
        delete: (cartId: string, itemId: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/storefront/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(itemId)}`, opts),
      },
      fulfillments: {
        update: (cartId: string, id: string, body?: unknown, opts?: RequestOptions) =>
          request("PATCH", `/v1/storefront/carts/${encodeURIComponent(cartId)}/fulfillments/${encodeURIComponent(id)}`, { ...opts, body }),
      },
      payments: {
        create: (cartId: string, body?: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/payments`, { ...opts, body }),
      },
      paymentSessions: {
        create: (cartId: string, body?: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/payment_sessions`, { ...opts, body }),
        get: (cartId: string, id: string, opts?: RequestOptions) =>
          request("GET", `/v1/storefront/carts/${encodeURIComponent(cartId)}/payment_sessions/${encodeURIComponent(id)}`, opts),
        update: (cartId: string, id: string, body?: unknown, opts?: RequestOptions) =>
          request("PATCH", `/v1/storefront/carts/${encodeURIComponent(cartId)}/payment_sessions/${encodeURIComponent(id)}`, { ...opts, body }),
        complete: (cartId: string, id: string, body?: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/payment_sessions/${encodeURIComponent(id)}/complete`, { ...opts, body }),
      },
      discountCodes: {
        apply: (cartId: string, code: string, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/discount_codes`, { ...opts, body: { code } }),
        remove: (cartId: string, code: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/storefront/carts/${encodeURIComponent(cartId)}/discount_codes/${encodeURIComponent(code)}`, opts),
      },
      giftCards: {
        apply: (cartId: string, code: string, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/gift_cards`, { ...opts, body: { code } }),
        remove: (cartId: string, id: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/storefront/carts/${encodeURIComponent(cartId)}/gift_cards/${encodeURIComponent(id)}`, opts),
      },
      storeCredit: {
        apply: (cartId: string, amount?: string, opts?: RequestOptions) =>
          request("POST", `/v1/storefront/carts/${encodeURIComponent(cartId)}/store_credit`, { ...opts, body: { amount } }),
        remove: (cartId: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/storefront/carts/${encodeURIComponent(cartId)}/store_credit`, opts),
      },
    },
    orders: {
      get: (id: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
        request("GET", `/v1/customer-portal/orders/${encodeURIComponent(id)}`, { ...opts, params }),
      list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
        request("GET", "/v1/customer-portal/orders", { ...opts, params }),
      invoices: {
        list: (orderId: string, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/invoices`, opts),
      },
      invoiceRequests: {
        list: (orderId: string, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/invoice_requests`, opts),
        create: (orderId: string, body: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/invoice_requests`, { ...opts, body }),
      },
      documents: {
        list: (orderId: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/documents`, { ...opts, params }),
        create: (orderId: string, body: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/documents`, { ...opts, body }),
        delete: (orderId: string, id: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(id)}`, opts),
        upload: (orderId: string, body: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/customer-portal/orders/${encodeURIComponent(orderId)}/documents/upload`, { ...opts, body }),
      },
    },
    auth: {
      start: (body?: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/auth/start", { ...opts, body }),
      requestEmailOtp: (body: { email: string; turnstile_token?: string }, opts?: RequestOptions) =>
        request("POST", "/v1/auth/email-otp/request", { ...opts, body }),
      verifyEmailOtp: (body: { code: string }, opts?: RequestOptions) =>
        request("POST", "/v1/auth/email-otp/verify", { ...opts, body }),
      complete: (opts?: RequestOptions) =>
        request("GET", "/v1/auth/complete", opts),
      login: (body: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/auth/login", { ...opts, body }),
      register: (body: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/auth/register", { ...opts, body }),
      refresh: (body: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/auth/refresh", { ...opts, body }),
      logout: (body: unknown, opts?: RequestOptions) =>
        request("GET", "/v1/auth/logout", opts),
    },
    customer: {
      get: (opts?: RequestOptions) => request("GET", "/v1/customer-portal/customers/me", opts),
      update: (body: unknown, opts?: RequestOptions) =>
        request("PATCH", "/v1/customer-portal/customers/me", { ...opts, body }),
      orders: {
        list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", "/v1/customer-portal/orders", { ...opts, params }),
        get: (id: string, params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/orders/${encodeURIComponent(id)}`, { ...opts, params }),
      },
      addresses: {
        list: (opts?: RequestOptions) => request("GET", "/v1/customer-portal/addresses", opts),
        get: (id: string, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/addresses/${encodeURIComponent(id)}`, opts),
        create: (body: unknown, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/addresses", { ...opts, body }),
        update: (id: string, body: unknown, opts?: RequestOptions) =>
          request("PATCH", `/v1/customer-portal/addresses/${encodeURIComponent(id)}`, { ...opts, body }),
        delete: (id: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/customer-portal/addresses/${encodeURIComponent(id)}`, opts),
      },
      creditCards: {
        list: (opts?: RequestOptions) => request("GET", "/v1/customer-portal/payment-methods", opts),
        delete: (id: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/customer-portal/payment-methods/${encodeURIComponent(id)}`, opts),
      },
      giftCards: {
        list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", "/v1/customer-portal/gift-cards", { ...opts, params }),
        get: (id: string, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/gift-cards/${encodeURIComponent(id)}`, opts),
      },
      storeCredits: {
        list: (opts?: RequestOptions) => request("GET", "/v1/customer-portal/wallets", opts),
      },
      wishlists: {
        list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", "/v1/customer-portal/wishlists", { ...opts, params }),
        get: (id: string, opts?: RequestOptions) =>
          request("GET", `/v1/customer-portal/wishlists/${encodeURIComponent(id)}`, opts),
        create: (body: unknown, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/wishlists", { ...opts, body }),
        update: (id: string, body: unknown, opts?: RequestOptions) =>
          request("PATCH", `/v1/customer-portal/wishlists/${encodeURIComponent(id)}`, { ...opts, body }),
        delete: (id: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/customer-portal/wishlists/${encodeURIComponent(id)}`, opts),
        items: {
          create: (wishlistId: string, body: unknown, opts?: RequestOptions) =>
            request("POST", `/v1/customer-portal/wishlists/${encodeURIComponent(wishlistId)}/items`, { ...opts, body }),
          delete: (wishlistId: string, itemId: string, opts?: RequestOptions) =>
            request("DELETE", `/v1/customer-portal/wishlists/${encodeURIComponent(wishlistId)}/items/${encodeURIComponent(itemId)}`, opts),
        },
      },
      dataRequests: {
        list: (opts?: RequestOptions) => request("GET", "/v1/customer-portal/data-requests", opts),
        create: (body: unknown, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/data-requests", { ...opts, body }),
        confirm: (token: string, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/data-requests/confirm", { ...opts, body: { token } }),
      },
      invoices: {
        list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", "/v1/customer-portal/invoices", { ...opts, params }),
        request: (body: unknown, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/invoices", { ...opts, body }),
      },
      orderDocuments: {
        list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
          request("GET", "/v1/customer-portal/order-documents", { ...opts, params }),
        create: (body: unknown, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/order-documents", { ...opts, body }),
        delete: (id: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/customer-portal/order-documents/${encodeURIComponent(id)}`, opts),
      },
      paymentSetupSessions: {
        create: (body?: unknown, opts?: RequestOptions) =>
          request("POST", "/v1/customer-portal/payment-setup-sessions", { ...opts, body }),
        complete: (id: string, opts?: RequestOptions) =>
          request("POST", `/v1/customer-portal/payment-setup-sessions/${encodeURIComponent(id)}/complete`, opts),
      },
    },
    newsletter: {
      subscribe: (body: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/storefront/newsletter/subscribe", { ...opts, body }),
      verify: (token: string, opts?: RequestOptions) =>
        request("POST", "/v1/storefront/newsletter/verify", { ...opts, body: { token } }),
      unsubscribe: (body: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/storefront/newsletter/unsubscribe", { ...opts, body }),
    },
    wishlists: {
      list: (params?: Record<string, unknown>, opts?: RequestOptions) =>
        request("GET", "/v1/customer-portal/wishlists", { ...opts, params }),
      get: (id: string, opts?: RequestOptions) =>
        request("GET", `/v1/customer-portal/wishlists/${encodeURIComponent(id)}`, opts),
      create: (body: unknown, opts?: RequestOptions) =>
        request("POST", "/v1/customer-portal/wishlists", { ...opts, body }),
      update: (id: string, body: unknown, opts?: RequestOptions) =>
        request("PATCH", `/v1/customer-portal/wishlists/${encodeURIComponent(id)}`, { ...opts, body }),
      delete: (id: string, opts?: RequestOptions) =>
        request("DELETE", `/v1/customer-portal/wishlists/${encodeURIComponent(id)}`, opts),
      items: {
        create: (wishlistId: string, body: unknown, opts?: RequestOptions) =>
          request("POST", `/v1/customer-portal/wishlists/${encodeURIComponent(wishlistId)}/items`, { ...opts, body }),
        delete: (wishlistId: string, itemId: string, opts?: RequestOptions) =>
          request("DELETE", `/v1/customer-portal/wishlists/${encodeURIComponent(wishlistId)}/items/${encodeURIComponent(itemId)}`, opts),
      },
    },
  };
}
