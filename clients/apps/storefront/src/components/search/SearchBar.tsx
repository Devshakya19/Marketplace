"use client";

import type { Category, Collection, Product, Seller } from "@/lib/repalis/sdk";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { iconButtonClass } from "@/components/ui/close-icon";
import { ArrowRight, Clock, Search, X } from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import { useAuth } from "@/contexts/AuthContext";
import { useStore } from "@/contexts/StoreContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { trackQuickSearch, trackSelectItem } from "@/lib/analytics/gtm";
import {
  EMPTY_QUICK_SEARCH_RESULTS,
  fetchQuickSearch,
  QUICK_SEARCH_MAX_AGE,
  QUICK_SEARCH_MIN_LENGTH,
  type QuickSearchResults,
  quickSearchUrl,
} from "@/lib/utils/quick-search";

interface SearchBarProps {
  basePath: string;
  onNavigate?: () => void;
  /** Shown below the field while there is no result list to show. */
  suggestions?: ReactNode;
}

/** One selectable row, flattened across groups for keyboard navigation. */
type Suggestion =
  | { kind: "product"; item: Product; position: number }
  | { kind: "category"; item: Category }
  | { kind: "collection"; item: Collection }
  | { kind: "seller"; item: Seller };

/** Pause after the last keystroke before a request goes out. */
const DEBOUNCE_MS = 150;
/** Recent queries kept in memory so backspacing and reopening are instant. */
const RESULT_CACHE_SIZE = 30;
const RECENT_SEARCHES_KEY = "repalis_recent_searches";
const MAX_RECENT_SEARCHES = 5;

function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (!clean || typeof window === "undefined") return [];
  const next = [
    clean,
    ...readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function renderHighlightedText(text: string, query: string): ReactNode {
  const clean = query.trim();
  if (!clean) return text;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    part.toLowerCase() === clean.toLowerCase() ? (
      <mark key={`${idx}-${part}`} className="rounded-xs bg-foreground/10 px-0.5 font-medium text-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/**
 * Module-level so it survives the SearchBar remount each time the overlay
 * opens. Keyed by request URL, which carries the query, country and locale.
 * Holds guest results only: a signed-in customer's results are narrowed to
 * their catalogs and priced for them, and the route marks them `no-store`.
 * Entries expire with the route's browser cache, so results stay as fresh.
 */
const resultCache = new Map<
  string,
  { results: QuickSearchResults; expiresAt: number }
>();

function cachedResults(key: string): QuickSearchResults | undefined {
  const entry = resultCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    resultCache.delete(key);
    return undefined;
  }
  return entry.results;
}

function rememberResults(key: string, results: QuickSearchResults): void {
  resultCache.delete(key);
  resultCache.set(key, {
    results,
    expiresAt: Date.now() + QUICK_SEARCH_MAX_AGE * 1000,
  });
  if (resultCache.size > RESULT_CACHE_SIZE) {
    const oldest = resultCache.keys().next().value;
    if (oldest !== undefined) resultCache.delete(oldest);
  }
}

function toSuggestions(results: QuickSearchResults): Suggestion[] {
  return [
    ...results.products.map(
      (item, position): Suggestion => ({ kind: "product", item, position }),
    ),
    ...results.categories.map(
      (item): Suggestion => ({ kind: "category", item }),
    ),
    ...results.collections.map(
      (item): Suggestion => ({ kind: "collection", item }),
    ),
    ...results.sellers.map((item): Suggestion => ({ kind: "seller", item })),
  ];
}

function suggestionHref(suggestion: Suggestion, basePath: string): string {
  switch (suggestion.kind) {
    case "product":
      return `${basePath}/products/${suggestion.item.slug}`;
    case "category":
      return `${basePath}/c/${suggestion.item.permalink}`;
    case "collection":
      return `${basePath}/collections/${suggestion.item.permalink}`;
    case "seller":
      return `${basePath}/sellers/${suggestion.item.slug}`;
  }
}

export function SearchBar({
  basePath,
  onNavigate,
  suggestions: idleContent,
}: SearchBarProps) {
  const router = useRouter();
  const { country, locale, currency } = useStore();
  const { user, loading: authLoading } = useAuth();
  // Who the search runs as: the request carries the session cookie. null
  // while auth is still loading and the session is unknown.
  const sessionKey = authLoading ? null : (user?.id ?? "guest");
  // Only a settled guest session reads and writes the result cache.
  const cachesResults = sessionKey === "guest";
  const t = useTranslations("products");
  const ts = useTranslations("search");
  const formatMoney = useFormatMoney();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<QuickSearchResults>(
    EMPTY_QUICK_SEARCH_RESULTS,
  );
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRecentSearches(readRecentSearches());
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const blurTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Every keystroke takes a sequence number. GET requests run in parallel, so
  // responses can arrive out of order: one is shown only if it is newer than
  // what is on screen, and loading ends when the latest query answers.
  const latestSeqRef = useRef(0);
  const shownSeqRef = useRef(0);

  // The last settled session, and the last sequence number issued under the
  // session before it.
  const settledSessionRef = useRef(sessionKey);
  const sessionStartSeqRef = useRef(0);
  // A search went out while auth was still loading. Such a request may have
  // carried an expired token and been answered as a guest.
  const searchedWhileLoadingRef = useRef(false);
  // The session changed while the list was closed: the query on screen has
  // no results for the current session yet, so opening the list searches it.
  const staleQueryRef = useRef(false);

  const suggestions = toSuggestions(results);

  const showResults = (
    seq: number,
    searchQuery: string,
    response: QuickSearchResults,
  ) => {
    if (seq <= shownSeqRef.current) return;
    shownSeqRef.current = seq;
    setResults(response);
    // A row picked from the previous list may not exist in this one.
    setSelectedIndex(-1);
    if (seq !== latestSeqRef.current) return;
    setLoading(false);
    if (response.products.length > 0) {
      trackQuickSearch(response.products, searchQuery, currency);
    }
  };

  const fetchSuggestions = async (
    seq: number,
    searchQuery: string,
    cacheKey: string | null,
  ): Promise<void> => {
    try {
      const { results: response, cacheable } = await fetchQuickSearch(
        searchQuery,
        { country, locale },
      );
      // A session change since the request went out superseded it (see the
      // session effect below): its results belong to the previous session.
      if (seq <= sessionStartSeqRef.current) return;
      // The route decides from the cookie it actually received, which can be
      // ahead of the auth context (a sign-in in another tab).
      if (cacheKey && cacheable) rememberResults(cacheKey, response);
      showResults(seq, searchQuery, response);
    } catch (error) {
      if (seq !== latestSeqRef.current) return;
      console.error("Search failed:", error);
      showResults(seq, searchQuery, EMPTY_QUICK_SEARCH_RESULTS);
    }
  };

  // Debounced search — called from the onChange handler.
  const handleQueryChange = (value: string): void => {
    setQuery(value);
    setIsOpen(true);
    staleQueryRef.current = false;
    search(value);
  };

  /** Starts the search for a query, superseding any earlier one. */
  const search = (value: string): void => {
    setSelectedIndex(-1);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    latestSeqRef.current += 1;
    const seq = latestSeqRef.current;

    if (value.trim().length < QUICK_SEARCH_MIN_LENGTH) {
      // Drop answers still in flight for longer queries.
      shownSeqRef.current = seq;
      setResults(EMPTY_QUICK_SEARCH_RESULTS);
      setLoading(false);
      return;
    }

    const cacheKey = cachesResults
      ? quickSearchUrl(value, { country, locale })
      : null;
    const cached = cacheKey ? cachedResults(cacheKey) : undefined;
    if (cached) {
      showResults(seq, value, cached);
      return;
    }

    if (sessionKey === null) searchedWhileLoadingRef.current = true;
    // Previous results stay on screen until the new ones arrive.
    setLoading(true);
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(seq, value, cacheKey);
    }, DEBOUNCE_MS);
  };

  // A sign-in, sign-out or account switch: the results on screen and any
  // request in flight belong to the previous session, so drop them, and if
  // the list is open search the current query again as the new session.
  // Auth settling for the first time counts as a switch when it settles as a
  // customer or a search went out while it loaded: that request may have
  // carried an expired token and been answered as a guest. Syncs with the
  // auth session, which changes outside this component (the account menu,
  // an expired session).
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on session changes only; query, isOpen and search are read at that moment
  useEffect(() => {
    if (sessionKey === null) return;
    const previous = settledSessionRef.current;
    settledSessionRef.current = sessionKey;
    if (previous === sessionKey) return;
    if (previous === null) {
      const searchedWhileLoading = searchedWhileLoadingRef.current;
      searchedWhileLoadingRef.current = false;
      if (!searchedWhileLoading && sessionKey === "guest") return;
    }

    sessionStartSeqRef.current = latestSeqRef.current;
    shownSeqRef.current = latestSeqRef.current;
    setResults(EMPTY_QUICK_SEARCH_RESULTS);
    if (isOpen) {
      search(query);
      return;
    }
    // Closed: nothing to show, so don't search now; stop what was pending
    // and search when the list opens again.
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSelectedIndex(-1);
    setLoading(false);
    staleQueryRef.current = true;
  }, [sessionKey]);

  // Opening the list after a session change searches the query on screen,
  // which has no results for the current session yet.
  const handleFocus = (): void => {
    setIsOpen(true);
    if (!staleQueryRef.current) return;
    staleQueryRef.current = false;
    search(query);
  };

  const viewAllResults = () => {
    const clean = query.trim();
    if (clean) {
      setRecentSearches(saveRecentSearch(clean));
    }
    router.push(`${basePath}/products?q=${encodeURIComponent(clean)}`);
    setIsOpen(false);
    inputRef.current?.blur();
    onNavigate?.();
  };

  // Handle form submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) viewAllResults();
  };

  // Handle suggestion click
  const handleSuggestionClick = (suggestion: Suggestion) => {
    if (query.trim()) {
      setRecentSearches(saveRecentSearch(query.trim()));
    }
    if (suggestion.kind === "product") {
      trackSelectItem(
        suggestion.item,
        "quick-search",
        "Quick Search",
        suggestion.position,
        currency,
      );
    }
    router.push(suggestionHref(suggestion, basePath));
    setIsOpen(false);
    setQuery("");
    onNavigate?.();
  };

  // Close suggestions on blur — delayed to allow click on suggestions. Focus
  // moving to the submit button or the results keeps them open.
  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if (
      event.relatedTarget instanceof Node &&
      rootRef.current?.contains(event.relatedTarget)
    ) {
      return;
    }
    blurTimeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 200);
  };

  // Cancel blur timeout when interacting with suggestions
  const handleSuggestionsMouseDown = () => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
    }
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen || suggestions.length === 0) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < suggestions.length - 1 ? prev + 1 : prev,
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case "Enter":
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          e.preventDefault();
          handleSuggestionClick(suggestions[selectedIndex]);
        }
        break;
      case "Escape":
        setIsOpen(false);
        break;
    }
  };

  const trimmedQuery = query.trim();
  const showSuggestions =
    isOpen &&
    (suggestions.length > 0 ||
      loading ||
      trimmedQuery.length >= QUICK_SEARCH_MIN_LENGTH);
  const showIdlePanel =
    isOpen && !showSuggestions && trimmedQuery.length < QUICK_SEARCH_MIN_LENGTH;

  const renderOption = (
    suggestion: Suggestion,
    content: React.ReactNode,
  ): React.JSX.Element => {
    const index = suggestions.indexOf(suggestion);
    const selected = index === selectedIndex;
    return suggestion.kind === "product" ? (
      <li
        key={`${suggestion.kind}-${suggestion.item.id}`}
        id={`search-option-${index}`}
        role="option"
        aria-selected={selected}
        tabIndex={-1}
        className="border-b border-border last:border-b-0"
      >
        <button
          type="button"
          onClick={() => handleSuggestionClick(suggestion)}
          tabIndex={-1}
          className={`group flex w-full cursor-pointer items-start gap-4 py-4 text-left transition hover:text-muted-foreground ${
            selected ? "text-muted-foreground" : "text-foreground"
          }`}
        >
          {content}
        </button>
      </li>
    ) : (
      <li
        key={`${suggestion.kind}-${suggestion.item.id}`}
        id={`search-option-${index}`}
        role="option"
        aria-selected={selected}
        tabIndex={-1}
      >
        <button
          type="button"
          onClick={() => handleSuggestionClick(suggestion)}
          tabIndex={-1}
          className={`inline-flex min-h-9 cursor-pointer items-center rounded-full border px-4 text-sm font-light text-foreground transition-colors motion-reduce:transition-none ${
            selected
              ? "border-foreground"
              : "border-border hover:border-foreground/40"
          }`}
        >
          {content}
        </button>
      </li>
    );
  };

  const renderGroup = (
    kind: Suggestion["kind"],
    heading: string,
    render: (suggestion: Suggestion) => React.JSX.Element,
  ): React.JSX.Element | null => {
    const group = suggestions.filter((s) => s.kind === kind);
    if (group.length === 0) return null;
    const headingId = `search-group-${kind}`;
    return (
      // biome-ignore lint/a11y/useSemanticElements: ARIA listbox groups have no native element
      <ul
        role="group"
        aria-labelledby={headingId}
        className={kind === "product" ? "" : "flex flex-wrap gap-2"}
      >
        <li
          id={headingId}
          role="presentation"
          className={`w-full text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground ${
            kind === "product" ? "pb-0" : "pb-2"
          }`}
        >
          {heading}
        </li>
        {group.map(render)}
      </ul>
    );
  };

  const renderNameOption = (s: Suggestion): React.JSX.Element =>
    renderOption(s, renderHighlightedText(s.item.name, trimmedQuery));

  const handleClear = () => {
    setQuery("");
    setResults(EMPTY_QUICK_SEARCH_RESULTS);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative w-full">
      <form onSubmit={handleSubmit}>
        <div className="flex h-10 items-center gap-2 rounded-full border border-border bg-muted/60 px-3.5 text-foreground transition-colors hover:not-focus-within:border-foreground/30 focus-within:border-foreground focus-within:bg-background focus-within:ring-2 focus-within:ring-ring/20 motion-reduce:transition-none">
          <Search
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            placeholder={t("search")}
            role="combobox"
            aria-expanded={showSuggestions || showIdlePanel}
            aria-controls="search-suggestions"
            aria-activedescendant={
              selectedIndex >= 0 ? `search-option-${selectedIndex}` : undefined
            }
            aria-autocomplete="list"
            aria-label={t("search")}
            className="min-w-0 flex-1 border-none bg-transparent text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query.length > 0 ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
              {trimmedQuery.length > 0 && (
                <button
                  type="submit"
                  aria-label={ts("viewSearchResults")}
                  className={iconButtonClass}
                >
                  <ArrowRight aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
          ) : (
            <kbd className="hidden shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground sm:inline-block">
              Ctrl K
            </kbd>
          )}
        </div>
      </form>

      {showIdlePanel && (
        <div
          className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-full min-w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-background p-4 shadow-xl sm:w-[24rem]"
          onMouseDown={handleSuggestionsMouseDown}
        >
          <div className="space-y-4">
            {recentSearches.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Recent searches
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        handleQueryChange(term);
                        inputRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-normal text-foreground transition-colors hover:border-foreground/40 hover:bg-muted"
                    >
                      <Clock size={12} className="text-muted-foreground" />
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Quick filters
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "All products", href: `${basePath}/products` },
                  {
                    label: "Free",
                    href: `${basePath}/products?free_only=true`,
                  },
                  {
                    label: "Subscriptions",
                    href: `${basePath}/products?billing_type=recurring`,
                  },
                  {
                    label: "One-time",
                    href: `${basePath}/products?billing_type=one_time`,
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      router.push(chip.href);
                    }}
                    className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs font-normal text-foreground transition-colors hover:border-foreground/40 hover:bg-muted/50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {showSuggestions && (
        <div
          className="absolute top-[calc(100%+0.5rem)] right-0 z-50 max-h-[min(70vh,34rem)] w-full min-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-background p-5 shadow-xl sm:w-[26rem]"
          onMouseDown={handleSuggestionsMouseDown}
        >
          <div className="space-y-6">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {ts("resultsFor", { query: trimmedQuery })}
              </p>
              {loading && (
                <p className="text-xs font-light text-muted-foreground">
                  {t("searching")}
                </p>
              )}
            </div>

            {suggestions.length > 0 ? (
              <div className="space-y-4">
                <div
                  id="search-suggestions"
                  role="listbox"
                  aria-label={t("search")}
                  aria-busy={loading}
                  className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}
                >
                  {renderGroup("product", t("searchGroupProducts"), (s) =>
                    renderOption(
                      s,
                      s.kind === "product" ? (
                        <>
                          <div className="relative aspect-square w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                            <ProductImage
                              src={s.item.thumbnail_url}
                              alt={s.item.name}
                              fill
                              sizes="3.5rem"
                              className="object-cover object-center transition duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
                              iconClassName="h-4 w-4"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="line-clamp-2 text-sm font-normal">
                              {renderHighlightedText(s.item.name, trimmedQuery)}
                            </p>
                            {s.item.price?.amount && (
                              <p className="text-body font-light">
                                {formatMoney(
                                  s.item.price.amount,
                                  s.item.price.currency,
                                  { unitPrice: true },
                                )}
                              </p>
                            )}
                          </div>
                        </>
                      ) : null,
                    ),
                  )}
                  {renderGroup(
                    "category",
                    t("searchGroupCategories"),
                    renderNameOption,
                  )}
                  {renderGroup(
                    "collection",
                    t("searchGroupCollections"),
                    renderNameOption,
                  )}
                  {renderGroup(
                    "seller",
                    t("searchGroupSellers"),
                    renderNameOption,
                  )}
                </div>
                {/* The results page lists products only */}
                {trimmedQuery && results.products.length > 0 && (
                  <button
                    type="button"
                    onClick={viewAllResults}
                    className="inline-flex cursor-pointer items-center gap-2 text-body font-light text-foreground underline decoration-1 underline-offset-4 transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span>
                      {t("viewAllResultsFor", { query: trimmedQuery })}
                    </span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>
            ) : loading ? (
              <div className="space-y-4" aria-hidden="true">
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="flex gap-4 border-b border-border py-4 last:border-b-0"
                  >
                    <div className="aspect-square w-20 animate-pulse bg-muted motion-reduce:animate-none" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-3 w-4/5 animate-pulse bg-muted motion-reduce:animate-none" />
                      <div className="h-3 w-3/5 animate-pulse bg-muted motion-reduce:animate-none" />
                      <div className="h-4 w-16 animate-pulse bg-muted motion-reduce:animate-none" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm font-light text-muted-foreground">
                {t("noSearchResults")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
