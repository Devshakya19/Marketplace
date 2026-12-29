export const CountryCode = {
  US: "US", CA: "CA", GB: "GB", DE: "DE", FR: "FR", ES: "ES", IT: "IT",
  NL: "NL", PL: "PL", IN: "IN", AU: "AU", JP: "JP", BR: "BR", MX: "MX",
  AR: "AR", CL: "CL", CO: "CO", PE: "PE",
  SE: "SE", NO: "NO", DK: "DK", FI: "FI", CH: "CH", AT: "AT", BE: "BE",
  IE: "IE", PT: "PT", NZ: "NZ", SG: "SG", KR: "KR", AE: "AE", SA: "SA",
  ZA: "ZA", CZ: "CZ", HU: "HU", RO: "RO", GR: "GR", TR: "TR", IL: "IL",
} as const;
export type CountryCode = (typeof CountryCode)[keyof typeof CountryCode] | (string & {});

export const CurrencyCode = {
  USD: "USD", EUR: "EUR", GBP: "GBP", CAD: "CAD", AUD: "AUD", JPY: "JPY",
  INR: "INR", PLN: "PLN", CHF: "CHF", SEK: "SEK", NOK: "NOK", DKK: "DKK",
  BRL: "BRL", MXN: "MXN", SGD: "SGD", NZD: "NZD", KRW: "KRW",
} as const;
export type CurrencyCode = (typeof CurrencyCode)[keyof typeof CurrencyCode] | (string & {});

export const LocaleCode = {
  en: "en", "en-GB": "en-GB", "en-US": "en-US", de: "de", es: "es", "es-MX": "es-MX",
  fr: "fr", "fr-CA": "fr-CA", it: "it", nl: "nl", pl: "pl",
  pt: "pt", "pt-BR": "pt-BR", ja: "ja", ko: "ko", zh: "zh", "zh-CN": "zh-CN", "zh-TW": "zh-TW",
  hi: "hi", ar: "ar", cs: "cs", da: "da", fi: "fi", el: "el", he: "he",
  hu: "hu", id: "id", ms: "ms", nb: "nb", ro: "ro", ru: "ru", sv: "sv",
  th: "th", tr: "tr", uk: "uk", vi: "vi",
} as const;
export type LocaleCode = (typeof LocaleCode)[keyof typeof LocaleCode] | (string & {});

export type StockAvailability = "in_stock" | "out_of_stock";
export interface AvailabilityFilter {
  id: string;
  type: "availability";
  name: string;
  label: string;
  options: Array<{ id: StockAvailability; name: string; label: string; count: number }>;
}
export type OrderPaymentStatus = "paid" | "balance_due" | "credit_owed" | "failed" | "void" | string;
export type OrderFulfillmentStatus = "shipped" | "partial" | "ready" | "backorder" | "canceled" | string;
export type FulfillmentStatus = "pending" | "ready" | "shipped" | "canceled" | string;
export type GiftCardStatus = "active" | "redeemed" | "expired" | "canceled" | string;
export type ProductSort = string;
export type SellerSort = string;

export interface RequestOptions {
  token?: string;
  spreeToken?: string;
  locale?: LocaleCode;
  currency?: CurrencyCode;
  country?: CountryCode;
  buyerIp?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  count: number;
  pages: number;
  from?: number;
  to?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface Price {
  id?: string;
  amount: string | null;
  amount_in_cents?: number | null;
  compare_at_amount_in_cents?: number | null;
  price_list_id?: string | null;
  currency: CurrencyCode | null;
  compare_at_amount?: string | null;
  display_amount?: string | null;
  display_compare_at_amount?: string | null;
}

export interface Media {
  id: string;
  url?: string;
  original_url?: string;
  thumbnail_url?: string | null;
  alt?: string | null;
  position?: number;
  media_type?: string;
  width?: number;
  height?: number;
  variant_ids: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface OptionValue {
  id: string;
  name: string;
  label: string;
  presentation?: string;
  position: number;
  option_type_id: string;
  option_type_name: string;
  option_type_label: string;
  color_code: string | null;
  image_url?: string | null;
}

export interface OptionType {
  id: string;
  name: string;
  label: string;
  presentation?: string;
  position?: number;
  kind?: string;
  option_values?: OptionValue[];
}

export interface CustomField {
  id?: string;
  name?: string;
  key: string;
  full_key?: string;
  label: string;
  value?: unknown;
  field_type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface CustomFieldDefinition {
  id: string;
  name?: string;
  namespace: string;
  key: string;
  full_key: string;
  label: string;
  field_type: string;
  resource_type?: string;
  required?: boolean;
  validations: {
    required?: boolean;
    min?: number | null;
    max?: number | null;
    regex?: string | null;
    multiple?: boolean;
    choices: Array<{ value: string; label: string }>;
  };
  options?: Array<{ label: string; value: string }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Variant {
  id: string;
  sku?: string | null;
  price?: Price | null;
  original_price?: Price | null;
  purchasable: boolean;
  in_stock: boolean;
  backorderable?: boolean;
  available?: boolean;
  options_text: string;
  option_values: OptionValue[];
  media?: Media[];
  thumbnail_url?: string | null;
  is_master?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  description_html: string | null;
  meta_description: string | null;
  meta_title: string | null;
  meta_keywords: string | null;
  price?: Price | null;
  original_price?: Price | null;
  purchasable: boolean;
  in_stock: boolean;
  gift_card?: boolean;
  sku?: string | null;
  thumbnail_url?: string | null;
  media?: Media[];
  default_variant?: Variant | null;
  default_variant_id?: string | null;
  variants?: Variant[];
  option_types?: OptionType[];
  categories?: Category[];
  custom_fields?: CustomField[];
  seller_id?: string | null;
  seller?: Seller | null;
  tags?: string[];
  updated_at: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface OptionFilter {
  id: string;
  type?: string;
  name: string;
  label: string;
  kind?: string;
  options: Array<{ id: string; name: string; label: string; count: number; color_code?: string | null; image_url?: string | null }>;
}

export interface PriceRangeFilter {
  min: string;
  max: string;
  currency: CurrencyCode;
}

export interface ProductFiltersResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filters: Array<Record<string, any>>;
  option_types?: OptionFilter[];
  price_range?: PriceRangeFilter;
  sort_options: Array<{ id: string; label?: string | null }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface ProductListParams {
  page?: number;
  limit?: number;
  q?: string;
  sort?: ProductSort;
  expand?: string[];
  fields?: string[];
  category_id?: string;
  collection_id?: string;
  seller_id?: string;
  availability?: AvailabilityFilter;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Category {
  id: string;
  name: string;
  permalink: string;
  description: string;
  description_html: string;
  meta_title: string | null;
  meta_description: string | null;
  meta_keywords: string | null;
  image_url: string | null;
  square_image_url: string | null;
  parent_id?: string | null;
  children?: Category[];
  ancestors?: Category[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface CategoryListParams {
  page?: number;
  limit?: number;
  expand?: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Collection {
  id: string;
  name: string;
  permalink: string;
  description: string | null;
  description_html?: string | null;
  image_url: string | null;
  image_alt: string | null;
  meta_title: string | null;
  meta_description: string | null;
  custom_fields?: CustomField[];
  products?: Product[];
  updated_at?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface CollectionListParams {
  page?: number;
  limit?: number;
  expand?: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Seller {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  meta_description: string | null;
  logo_url?: string | null;
  banner_url?: string | null;
  email?: string | null;
  website_url?: string | null;
  country?: CountryCode | null;
  policies?: Policy[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface SellerFilters {
  q?: string;
  country?: CountryCode;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Policy {
  id: string;
  name: string;
  slug: string;
  body: string | null;
  body_html: string | null;
  updated_at: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface State {
  id?: string;
  name: string;
  abbr: string;
}

export interface Country {
  iso: CountryCode;
  iso3?: string;
  name: string;
  states_required?: boolean;
  zipcode_required?: boolean;
  states?: State[];
}

export interface Market {
  id: string;
  name: string;
  currency: CurrencyCode;
  default_locale: LocaleCode;
  supported_locales: LocaleCode[];
  country_codes?: CountryCode[];
  countries: Country[];
  default?: boolean;
}

export interface Store {
  id: string;
  name: string;
  url?: string;
  description?: string | null;
  storefront_url?: string | null;
  logo_url?: string | null;
  favicon_url?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  meta_keywords?: string | null;
  default_currency?: CurrencyCode;
  default_locale?: LocaleCode;
  default_country_iso?: CountryCode;
  supported_currencies?: CurrencyCode[];
  supported_locales?: LocaleCode[];
  support_email?: string | null;
  social_links?: Record<string, string | null>;
  server_side_key?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Address {
  id: string;
  owner?: { id: string; type: string; name?: string | null; [key: string]: unknown } | null;
  first_name: string | null;
  last_name: string | null;
  firstname?: string;
  lastname?: string;
  full_name?: string;
  company: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  postal_code: string | null;
  zipcode?: string;
  phone: string | null;
  state_name: string | null;
  state_code: string | null;
  state_abbr?: string | null;
  country_code: CountryCode;
  country_iso?: CountryCode;
  country_name?: string;
  quick_checkout?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export type AddressCreateParams = Partial<Omit<Address, "id">> & { country_code?: CountryCode; country_iso?: CountryCode };
export type AddressUpdateParams = Partial<AddressCreateParams>;
export type CartAddressParams = AddressCreateParams;

export interface LineItem {
  id: string;
  name: string;
  slug: string;
  quantity: number;
  price: string | null;
  total: string | null;
  currency: CurrencyCode;
  options_text?: string;
  option_values: OptionValue[];
  variant_id: string;
  product_id: string;
  thumbnail_url?: string | null;
  gift_card_recipient?: GiftCardRecipientParams | null;
  gift_cards?: GiftCard[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface StockLocation {
  id: string;
  name: string;
  address1?: string | null;
  city?: string | null;
  state_abbr?: string | null;
  zipcode?: string | null;
  country_iso?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface DeliveryRate {
  id: string;
  name: string;
  cost: string;
  selected: boolean;
  delivery_method_id: string;
  delivery_method?: { id: string; name: string; code?: string; pickup?: boolean };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Fulfillment {
  id: string;
  number?: string;
  fulfillment_type?: string;
  status: FulfillmentStatus;
  cost?: string | null;
  tracking?: string | null;
  tracking_url?: string | null;
  delivery_method?: { id: string; name: string; code?: string; pickup?: boolean } | null;
  delivery_rates: DeliveryRate[];
  stock_location?: StockLocation | null;
  items?: LineItem[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface PaymentSource {
  id?: string;
  type?: string;
  brand?: string | null;
  last4?: string | null;
  month?: number | null;
  year?: number | null;
  name?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: string;
  description?: string | null;
  public_metadata?: Record<string, unknown>;
  public_preferences: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Payment {
  id: string;
  amount: string;
  currency: CurrencyCode;
  state: string;
  status: string;
  payment_method: PaymentMethod;
  payment_method_id?: string;
  source: PaymentSource | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Cart {
  id: string;
  number?: string;
  current_step?: string;
  token: string;
  email?: string | null;
  currency: CurrencyCode;
  locale?: LocaleCode;
  channel_id?: string | null;
  item_count: number;
  total_quantity: number;
  item_total: string;
  delivery_total?: string | null;
  discount_total?: string | null;
  tax_total?: string | null;
  store_credit_total?: string | null;
  gift_card_total?: string | null;
  total: string;
  display_total: string | null;
  amount_due?: string | null;
  discount_total_amount?: string | null;
  additional_tax_total?: string | null;
  fee_total?: string | null;
  po_number?: string | null;
  po_number_required?: boolean;
  company_id?: string | null;
  company_name?: string | null;
  agent_name?: string | null;
  shipping_eq_billing_address?: boolean;
  market_id?: string | null;
  items: LineItem[];
  fulfillments: Fulfillment[];
  payment_methods: PaymentMethod[];
  payments: Payment[];
  applied_promotions: Array<{ id: string; name: string; code?: string | null; amount?: string | null; [key: string]: unknown }>;
  discounts?: Array<{ id: string; name: string; code?: string | null; amount?: string | null; [key: string]: unknown }>;
  gift_card?: GiftCard | null;
  gift_cards?: GiftCard[];
  shipping_address: Address | null;
  billing_address: Address | null;
  completed_at?: string | null;
  custom_fields?: CustomField[];
  requirements: Array<{ code: string; step: string; field: string; message: string; line_item_id?: string | null }>;
}

export interface CreateCartParams {
  currency?: CurrencyCode;
  locale?: LocaleCode;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Order {
  id: string;
  number: string;
  email: string | null;
  currency: CurrencyCode;
  locale?: LocaleCode;
  item_total: string;
  display_item_total?: string | null;
  delivery_total: string | null;
  discount_total: string | null;
  tax_total: string | null;
  store_credit_total?: string | null;
  gift_card_total?: string | null;
  amount_due?: string | null;
  total: string;
  display_total?: string | null;
  payment_status: OrderPaymentStatus;
  fulfillment_status: OrderFulfillmentStatus | null;
  completed_at: string | null;
  created_at?: string;
  company_id?: string | null;
  company_name?: string | null;
  customer_note?: string | null;
  po_number?: string | null;
  fees?: Array<{ label: string; amount: string | null; kind?: string; [key: string]: unknown }>;
  items: LineItem[];
  fulfillments: Fulfillment[];
  payments: Payment[];
  discounts?: Array<{ id: string; name: string; code?: string | null; amount?: string | null; [key: string]: unknown }>;
  shipping_address: Address | null;
  billing_address: Address | null;
  seller?: Seller | null;
}

export interface OrderGroup {
  id: string;
  number: string;
  email: string | null;
  currency: CurrencyCode;
  item_total: string;
  delivery_total?: string | null;
  discount_total?: string | null;
  tax_total?: string | null;
  store_credit_total?: string | null;
  gift_card_total?: string | null;
  amount_due?: string | null;
  total: string;
  payment_status: OrderPaymentStatus;
  fulfillment_status: OrderFulfillmentStatus | null;
  completed_at: string | null;
  payments?: Payment[];
  orders: Order[];
  shipping_address: Address | null;
  billing_address: Address | null;
}

export interface OrderListParams {
  page?: number;
  limit?: number;
  expand?: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export function isOrderGroup(value: Order | OrderGroup): value is OrderGroup {
  return "orders" in value && Array.isArray(value.orders);
}

export interface Customer {
  id: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  accepts_email_marketing?: boolean;
  customer_groups?: Array<{ id: string; name: string }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface CreditCard {
  id: string;
  brand: string;
  last4: string;
  month: number;
  year: number;
  name: string | null;
  default: boolean;
  created_at: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface GiftCardRecipientParams {
  email?: string;
  name?: string;
  message?: string;
  send_at?: string | null;
  recipient_email?: string;
  recipient_name?: string;
  recipient_message?: string;
}

export interface GiftCard {
  id: string;
  code: string;
  amount: string;
  amount_used?: string;
  amount_remaining?: string;
  currency: CurrencyCode;
  status: GiftCardStatus;
  expires_at?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface StoreCredit {
  id: string;
  amount: string;
  amount_used?: string;
  amount_remaining?: string;
  currency: CurrencyCode;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Invoice {
  id: string;
  number?: string;
  status?: string;
  pdf_url?: string | null;
  created_at?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface InvoiceRequest {
  id: string;
  status?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface OrderDocument {
  id: string;
  name?: string;
  kind?: string;
  url?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface DataRequest {
  id: string;
  kind: string;
  status: string;
  created_at?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Company {
  id: string;
  name: string;
  tax_id?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface WishlistItem {
  id: string;
  variant_id: string;
  product?: Product;
  variant?: Variant;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface Wishlist {
  id: string;
  name: string;
  is_default?: boolean;
  items?: WishlistItem[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}
