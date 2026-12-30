import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  getPublicOrganizationBySlug,
  getPublicOrganizationServices,
} from "../lib/api.js";

export default function OrganizationDetailsPage() {
  const { slug } = useParams();

  const [organization, setOrganization] = useState(null);
  const [services, setServices] = useState([]);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  // Load organization details and its active services.
  useEffect(() => {
    const controller = new AbortController();

    async function loadOrganization() {
      setLoading(true);
      setNotFound(false);
      setError("");

      try {
        // Fetch both public resources for the selected organization.
        const [organizationResponse, servicesResponse] = await Promise.all([
          getPublicOrganizationBySlug(slug, controller.signal),
          getPublicOrganizationServices(slug, controller.signal),
        ]);

        setOrganization(organizationResponse.data);
        setServices(servicesResponse.data.services);
      } catch (err) {
        // Ignore requests cancelled because the page changed.
        if (err.name === "AbortError") {
          return;
        }

        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message || "Unable to load organization details.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadOrganization();

    return () => {
      controller.abort();
    };
  }, [slug, retryCount]);

  function handleRetry() {
    setRetryCount((count) => count + 1);
  }

  // Loading state.
  if (loading) {
    return (
      <main
        className="mx-auto min-h-[60vh] max-w-7xl px-5 py-20 sm:px-8"
        role="status"
        aria-live="polite"
      >
        <p className="text-slate-600">Loading organization details...</p>
      </main>
    );
  }

  // Organization does not exist or is not publicly approved.
  if (notFound) {
    return (
      <main className="mx-auto min-h-[60vh] max-w-7xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-2xl font-bold text-slate-900">
            Organization not found
          </h1>

          <p className="mt-3 leading-7 text-slate-600">
            This organization is unavailable or does not exist.
          </p>

          <Link
            to="/"
            className="mt-6 inline-flex rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
          >
            Back to organizations
          </Link>
        </div>
      </main>
    );
  }

  // Other API or network errors.
  if (error) {
    return (
      <main className="mx-auto min-h-[60vh] max-w-7xl px-5 py-20 sm:px-8">
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-2xl border border-red-200 bg-red-50 p-8"
        >
          <h1 className="text-xl font-bold text-red-800">
            Unable to load organization
          </h1>

          <p className="mt-3 text-sm leading-6 text-red-700">{error}</p>

          <button
            type="button"
            onClick={handleRetry}
            className="mt-6 rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white transition hover:bg-red-700"
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
      {/* Back navigation */}
      <Link
        to="/"
        className="inline-flex items-center text-sm font-semibold text-blue-600 transition hover:text-blue-700"
      >
        <span aria-hidden="true" className="mr-2">
          ←
        </span>
        Back to organizations
      </Link>

      {/* Organization information */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
        <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          {organization.category}
        </span>

        <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {organization.name}
        </h1>

        <p className="mt-5 max-w-3xl leading-7 text-slate-600">
          {organization.description || "No description available."}
        </p>

        <div className="mt-8 border-t border-slate-100 pt-6">
          <h2 className="text-sm font-semibold text-slate-900">Address</h2>

          <p className="mt-2 text-sm text-slate-600">
            {organization.addressText || "Not provided"}
          </p>
        </div>
      </section>

      {/* Organization services */}
      <section className="mt-14">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
            Services
          </p>

          <h2 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
            Available services
          </h2>

          <p className="mt-3 leading-7 text-slate-600">
            Explore the active services offered by this organization.
          </p>
        </div>

        {services.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
            <h3 className="text-lg font-semibold text-slate-800">
              No active services available
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              This organization has not made any active services available yet.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <article
                key={service.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg"
              >
                <h3 className="text-xl font-bold text-slate-900">
                  {service.name}
                </h3>

                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {service.description || "No description available."}
                </p>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <p className="text-sm text-slate-600">
                    <span className="font-semibold text-slate-800">
                      Base duration:
                    </span>{" "}
                    {service.baseDurationMinutes} minutes
                  </p>

                  {service.customerInstructions && (
                    <div className="mt-4">
                      <p className="text-sm font-semibold text-slate-800">
                        Instructions
                      </p>

                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        {service.customerInstructions}
                      </p>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {service.allowCustomerCancel && (
                      <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                        Cancellation allowed
                      </span>
                    )}

                    {service.estimateEnabled && (
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                        Waiting estimate enabled
                      </span>
                    )}

                    {service.publicDisplayEnabled && (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                        Public display enabled
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
