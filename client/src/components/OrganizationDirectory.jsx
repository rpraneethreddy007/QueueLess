import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPublicOrganizations } from "../lib/api.js";

const PAGE_SIZE = 12;

export default function OrganizationDirectory() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);

  const [organizations, setOrganizations] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  // Fetch organizations whenever a filter or page changes.
  useEffect(() => {
    const controller = new AbortController();

    async function loadOrganizations() {
      setLoading(true);
      setError("");

      try {
        const response = await getPublicOrganizations({
          search,
          category,
          page,
          limit: PAGE_SIZE,
          signal: controller.signal,
        });

        setOrganizations(response.data.organizations);
        setPagination(response.data.pagination);
      } catch (err) {
        // Ignore requests cancelled because a newer search was started.
        if (err.name === "AbortError") {
          return;
        }

        setError(err.message || "Unable to load organizations.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadOrganizations();

    return () => {
      controller.abort();
    };
  }, [search, category, page, retryCount]);

  function handleSearchChange(event) {
    setSearch(event.target.value);
    setPage(1);
  }

  function handleCategoryChange(event) {
    setCategory(event.target.value);
    setPage(1);
  }

  function handleRetry() {
    setRetryCount((count) => count + 1);
  }

  return (
    <section
      id="organizations"
      className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24"
    >
      {/* Section heading */}
      <div className="max-w-2xl">
        <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
          Explore
        </p>

        <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Find an organization
        </h2>

        <p className="mt-4 leading-7 text-slate-600">
          Discover approved organizations and explore the services they offer.
          You can browse without signing in.
        </p>
      </div>

      {/* Search and category filters */}
      <div className="mt-9 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="organization-search"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Search organization
          </label>

          <input
            id="organization-search"
            type="search"
            value={search}
            onChange={handleSearchChange}
            placeholder="Enter organization name"
            maxLength={100}
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label
            htmlFor="organization-category"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Filter by category
          </label>

          <input
            id="organization-category"
            type="text"
            value={category}
            onChange={handleCategoryChange}
            placeholder="e.g. Healthcare"
            maxLength={80}
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      {/* Result count */}
      <div className="mt-8 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">
          Available organizations
        </h3>

        {!loading && !error && pagination && (
          <p className="text-sm text-slate-500">
            {pagination.total}{" "}
            {pagination.total === 1 ? "organization" : "organizations"}
          </p>
        )}
      </div>

      {/* Loading state */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="animate-pulse rounded-2xl border border-slate-200 p-6"
            >
              <div className="h-5 w-2/3 rounded bg-slate-200" />
              <div className="mt-4 h-4 w-1/3 rounded bg-slate-200" />
              <div className="mt-6 h-4 w-full rounded bg-slate-200" />
              <div className="mt-2 h-4 w-4/5 rounded bg-slate-200" />
            </div>
          ))}
          <span className="sr-only">Loading organizations...</span>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6"
        >
          <h3 className="font-semibold text-red-800">
            Unable to load organizations
          </h3>

          <p className="mt-2 text-sm text-red-700">{error}</p>

          <button
            type="button"
            onClick={handleRetry}
            className="mt-5 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
          >
            Try again
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && organizations.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
          <h3 className="text-lg font-semibold text-slate-800">
            No organizations found
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            Try another organization name or category.
          </p>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setCategory("");
              setPage(1);
            }}
            className="mt-5 font-semibold text-blue-600 hover:text-blue-700"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Organization cards */}
      {!loading && !error && organizations.length > 0 && (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {organizations.map((organization) => (
            <article
              key={organization.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg"
            >
              <div>
                <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {organization.category}
                </span>

                <h4 className="mt-4 text-xl font-bold text-slate-900">
                  {organization.name}
                </h4>

                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {organization.description || "No description available."}
                </p>
              </div>

              <div className="mt-auto border-t border-slate-100 pt-4">
                <p className="text-sm text-slate-500">
                  <span className="font-medium text-slate-700">Address:</span>{" "}
                  {organization.addressText || "Not provided"}
                </p>

                <Link
                  to={`/organizations/${encodeURIComponent(organization.slug)}`}
                  className="mt-5 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                >
                  View details
                  <span aria-hidden="true" className="ml-2">
                    →
                  </span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Server-side pagination */}
      {!loading && !error && pagination && pagination.totalPages > 1 && (
        <nav
          aria-label="Organization pages"
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>

          <span className="text-sm text-slate-600">
            Page {pagination.page} of {pagination.totalPages}
          </span>

          <button
            type="button"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((current) => current + 1)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
