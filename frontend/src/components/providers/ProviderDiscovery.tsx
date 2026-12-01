"use client";

import { useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

import ProviderCard from "./ProviderCard";

import type {
  ProviderCategoriesResponse,
  ProviderDiscoveryMeta,
  ProviderDiscoveryProfile,
  ProviderDiscoveryResponse,
  ProviderServiceCategory,
} from "@/types/providers";

type SortOption = "newest" | "rating";

function isValidMeta(
  meta: ProviderDiscoveryMeta | undefined,
): meta is ProviderDiscoveryMeta {
  if (!meta) return false;

  if (
    !Number.isSafeInteger(meta.page) ||
    meta.page < 1 ||
    !Number.isSafeInteger(meta.limit) ||
    meta.limit !== 12 ||
    !Number.isSafeInteger(meta.total) ||
    meta.total < 0 ||
    !Number.isSafeInteger(meta.totalPages) ||
    meta.totalPages < 0
  ) {
    return false;
  }

  const expectedTotalPages = Math.ceil(
    meta.total / meta.limit,
  );

  return meta.totalPages === expectedTotalPages;
}


export default function ProviderDiscovery() {
  const [providers, setProviders] = useState<
    ProviderDiscoveryProfile[]
  >([]);

  const [categories, setCategories] = useState<
    ProviderServiceCategory[]
  >([]);

  const [meta, setMeta] = useState<ProviderDiscoveryMeta | null>(
    null,
  );

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [categoriesError, setCategoriesError] = useState<
    string | null
  >(null);

  const [retryKey, setRetryKey] = useState(0);

  // Debounce search input to avoid making a request for every keystroke.
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 350);

    return () => clearTimeout(timeout);
  }, [search]);

  // Load available service categories.
  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      setCategoriesLoading(true);
      setCategoriesError(null);

      try {
        const response = await fetch(
          "/api/providers/categories",
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          },
        );

        const result =
          (await response.json()) as ProviderCategoriesResponse;

        if (!response.ok || !result.success) {
          throw new Error(
            result.error?.message ??
              result.message ??
              "Unable to load service categories.",
          );
        }

        setCategories(result.data ?? []);
      } catch (err) {
        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setCategoriesError(
          err instanceof Error
            ? err.message
            : "Unable to load service categories.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setCategoriesLoading(false);
        }
      }
    }

    void loadCategories();

    return () => controller.abort();
  }, [retryKey]);

  // Load providers whenever search, category, sorting or page changes.
  useEffect(() => {
    const controller = new AbortController();

    async function loadProviders() {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        page: String(page),
        limit: "12",
        sortBy,
      });

      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }

      if (selectedCategory) {
        params.set("categoryId", selectedCategory);
      }

      try {
        const response = await fetch(
          `/api/providers/list?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          },
        );

        const result =
          (await response.json()) as ProviderDiscoveryResponse;

        if (!response.ok || !result.success) {
          throw new Error(
            result.error?.message ??
              result.message ??
              "Unable to load providers.",
          );
        }

        const fetchedProviders = result.data ?? [];

        setProviders(fetchedProviders);
        setMeta(
          isValidMeta(result.meta)
            ? result.meta
            : null,
        );
      } catch (err) {
        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading providers.",
        );

        setProviders([]);
        setMeta(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadProviders();

    return () => controller.abort();
  }, [debouncedSearch, selectedCategory, sortBy, page, retryKey]);

  function handleRetry() {
    setRetryKey((current) => current + 1);
  }

  function handleSearchChange(value: string) {
    setSearch(value);
    setPage(1);
  }

  function handleCategoryChange(categoryId: string) {
    setSelectedCategory(categoryId);
    setPage(1);
  }

  function handleSortChange(value: SortOption) {
    setSortBy(value);
    setPage(1);
  }

  function handleClearFilters() {
    setSearch("");
    setSelectedCategory("");
    setPage(1);
  }

  // Safely derive pagination information from server metadata.
  const totalResults = meta?.total;
  const totalPages = meta?.totalPages ?? 0;
  const currentPage = meta?.page ?? page;

  return (
    <section className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-2xl font-bold text-foreground">
            Find a service provider
          </h2>

          <Badge variant="success">
            Marketplace
          </Badge>
        </div>

        <p className="mt-2 text-sm text-surface-muted-text">
          Discover professionals offering services for your
          home and everyday needs.
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <label
          htmlFor="provider-search"
          className="mb-2 block text-sm font-semibold text-foreground"
        >
          Search providers
        </label>

        <input
          id="provider-search"
          type="search"
          value={search}
          onChange={(event) =>
            handleSearchChange(event.target.value)
          }
          placeholder="Search by provider name or service..."
          maxLength={100}
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-foreground outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        />
      </div>

      {/* Categories */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Browse by category
        </h3>

        {categoriesLoading ? (
          <p className="text-sm text-surface-muted-text">
            Loading categories...
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCategoryChange("")}
              aria-pressed={selectedCategory === ""}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                selectedCategory === ""
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-border bg-surface text-foreground hover:border-brand-500"
              }`}
            >
              All services
            </button>

            {categories.map((category) => {
              const selected =
                selectedCategory === category.id;

              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() =>
                    handleCategoryChange(
                      selected ? "" : category.id,
                    )
                  }
                  aria-pressed={selected}
                  className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                    selected
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-border bg-surface text-foreground hover:border-brand-500"
                  }`}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        )}

        {categoriesError && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-error">
              {categoriesError}
            </p>

            <Button
              type="button"
              variant="secondary"
              onClick={handleRetry}
            >
              Retry
            </Button>
          </div>
        )}
      </div>

      {/* Provider results */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-heading text-xl font-bold text-foreground">
              Available providers
            </h3>

            {!loading && !error && (
              <p className="text-sm text-surface-muted-text">
                  {totalResults !== undefined ? (
                    <>
                      {totalResults}{" "}
                      {totalResults === 1
                        ? "provider found"
                        : "providers found"}
                    </>
                  ) : (
                    <>
                      Showing {providers.length}{" "}
                      {providers.length === 1
                        ? "provider"
                        : "providers"}
                    </>
                  )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {selectedCategory && (
              <button
                type="button"
                onClick={() => handleCategoryChange("")}
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                Clear category
              </button>
            )}

            <div>
              <label
                htmlFor="provider-sort"
                className="sr-only"
              >
                Sort providers
              </label>

              <select
                id="provider-sort"
                value={sortBy}
                onChange={(event) =>
                  handleSortChange(
                    event.target.value as SortOption,
                  )
                }
                className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="newest">
                  Newest
                </option>

                <option value="rating">
                  Highest Rated
                </option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading providers"
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <Card key={index}>
                <div className="animate-pulse space-y-4">
                  <div className="h-5 w-2/3 rounded bg-surface-muted" />
                  <div className="h-4 w-1/3 rounded bg-surface-muted" />
                  <div className="h-4 w-full rounded bg-surface-muted" />
                  <div className="h-4 w-5/6 rounded bg-surface-muted" />
                  <div className="h-4 w-1/2 rounded bg-surface-muted" />
                </div>
              </Card>
            ))}
          </div>
        ) : error ? (
          <Card>
            <div className="space-y-3">
              <h4 className="font-semibold text-foreground">
                Unable to load providers
              </h4>

              <p className="text-sm text-error">
                {error}
              </p>

              <Button
                type="button"
                onClick={handleRetry}
              >
                Try again
              </Button>
            </div>
          </Card>
        ) : providers.length === 0 ? (
          <Card>
            <div className="space-y-2 py-4 text-center">
              <h4 className="font-heading text-lg font-bold text-foreground">
                No providers found
              </h4>

              <p className="text-sm text-surface-muted-text">
                {debouncedSearch || selectedCategory
                  ? "Try changing your search or selecting another category."
                  : "There are currently no providers available. Please check again later."}
              </p>

              {(search || selectedCategory) && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {providers.map((provider) => (
                <ProviderCard
                  key={provider.id}
                  provider={provider}
                />
              ))}
            </div>

            {/* Pagination */}
            {meta !== null && totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={currentPage <= 1 || loading}
                  onClick={() =>
                    setPage((current) =>
                      Math.max(1, current - 1),
                    )
                  }
                >
                  Previous
                </Button>

                <p
                  className="text-sm text-surface-muted-text"
                  aria-live="polite"
                >
                  Page {currentPage} of {totalPages}
                </p>

                <Button
                  type="button"
                  variant="secondary"
                  disabled={
                    currentPage >= totalPages || loading
                  }
                  onClick={() =>
                    setPage((current) =>
                      Math.min(totalPages, current + 1),
                    )
                  }
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}