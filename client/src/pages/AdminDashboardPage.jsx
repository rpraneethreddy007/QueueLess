import { useCallback, useEffect, useState } from "react";

import {
  decideOrganizationApplication,
  getPendingOrganizationApplications,
} from "../lib/api.js";

export default function AdminDashboardPage() {
  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [processingId, setProcessingId] = useState(null);

  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  // Fetch applications whenever the requested page changes.
  const fetchApplications = useCallback(async () => {
    return getPendingOrganizationApplications(
      pagination.page,
      pagination.limit,
    );
  }, [pagination.page, pagination.limit]);

  useEffect(() => {
    let isActive = true;

    async function fetchData() {
      try {
        const result = await fetchApplications();

        if (!isActive) return;

        setApplications(result.applications);
        setPagination(result.pagination);
        setError("");
      } catch (requestError) {
        if (!isActive) return;

        setError(requestError.message || "Failed to load applications.");
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    fetchData();

    return () => {
      isActive = false;
    };
  }, [fetchApplications]);

  // Handle approval or rejection.
  async function handleDecision(organizationId, decision, reason = null) {
    setProcessingId(organizationId);
    setActionError("");

    try {
      await decideOrganizationApplication(organizationId, decision, reason);

      setRejectingId(null);
      setRejectionReason("");
      setLoading(true);

      const result = await fetchApplications();

      // If the current page became empty, move to the previous page.
      if (result.applications.length === 0 && pagination.page > 1) {
        setPagination((current) => ({
          ...current,
          page: current.page - 1,
        }));

        return;
      }

      // Update the displayed applications after the decision.
      setApplications(result.applications);
      setPagination(result.pagination);
      setError("");
    } catch (requestError) {
      setActionError(
        requestError.message || "Unable to process this application.",
      );
    } finally {
      setProcessingId(null);
      setLoading(false);
    }
    }



    async function handleRetry() {
      setLoading(true);
      setError("");

      try {
        const result = await fetchApplications();

        setApplications(result.applications);
        setPagination(result.pagination);
      } catch (requestError) {
        setError(requestError.message || "Failed to load applications.");
      } finally {
        setLoading(false);
      }
    }

  function handleApprove(application) {
    const confirmed = window.confirm(
      `Are you sure you want to approve "${application.name}"?`,
    );

    if (confirmed) {
      handleDecision(application.id, "APPROVE");
    }
  }

  function handleReject(applicationId) {
    handleDecision(applicationId, "REJECT", rejectionReason.trim() || null);
    }



  function changePage(nextPage) {
    if (nextPage < 1 || nextPage > pagination.totalPages || loading) {
      return;
    }
    setLoading(true);
    setPagination((current) => ({
      ...current,
      page: nextPage,
    }));
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">
            QueueLess Administration
          </p>

          <h1 className="mt-2 text-3xl font-bold">Organization Applications</h1>

          <p className="mt-2 text-slate-600">
            Review and manage organization registration requests.
          </p>
        </header>

        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Pending applications</p>

          <p className="mt-1 text-3xl font-bold">{pagination.total}</p>
        </section>

        {actionError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-white p-8 text-center text-slate-500">
            Loading applications...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
            <p className="text-red-600">{error}</p>

            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700"
            >
              Retry
            </button>
          </div>
        ) : applications.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <h2 className="text-xl font-semibold">No pending applications</h2>

            <p className="mt-2 text-slate-500">
              There are currently no organization applications waiting for
              review.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {applications.map((application) => (
              <article
                key={application.id}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">{application.name}</h2>

                    <p className="mt-1 text-sm font-medium text-blue-600">
                      {application.category}
                    </p>
                  </div>

                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                    Pending approval
                  </span>
                </div>

                <div className="mt-5 space-y-2 text-sm text-slate-600">
                  <p>
                    <span className="font-semibold text-slate-800">Slug:</span>{" "}
                    {application.slug}
                  </p>

                  {application.description && (
                    <p>
                      <span className="font-semibold text-slate-800">
                        Description:
                      </span>{" "}
                      {application.description}
                    </p>
                  )}

                  {application.addressText && (
                    <p>
                      <span className="font-semibold text-slate-800">
                        Address:
                      </span>{" "}
                      {application.addressText}
                    </p>
                  )}

                  {application.contactEmail && (
                    <p>
                      <span className="font-semibold text-slate-800">
                        Contact email:
                      </span>{" "}
                      {application.contactEmail}
                    </p>
                  )}

                  {application.applicantName && (
                    <p>
                      <span className="font-semibold text-slate-800">
                        Applicant:
                      </span>{" "}
                      {application.applicantName}
                    </p>
                  )}

                  {application.applicantEmail && (
                    <p>
                      <span className="font-semibold text-slate-800">
                        Applicant email:
                      </span>{" "}
                      {application.applicantEmail}
                    </p>
                  )}

                  <p>
                    <span className="font-semibold text-slate-800">
                      Submitted:
                    </span>{" "}
                    {new Date(application.createdAt).toLocaleString()}
                  </p>
                </div>

                {rejectingId === application.id ? (
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <label
                      htmlFor={`rejection-${application.id}`}
                      className="mb-2 block text-sm font-semibold"
                    >
                      Rejection reason (optional)
                    </label>

                    <textarea
                      id={`rejection-${application.id}`}
                      value={rejectionReason}
                      onChange={(event) =>
                        setRejectionReason(event.target.value)
                      }
                      maxLength={1000}
                      rows={3}
                      placeholder="Explain why this application is being rejected..."
                      className="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />

                    <div className="mt-3 flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={processingId === application.id}
                        onClick={() => handleReject(application.id)}
                        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {processingId === application.id
                          ? "Processing..."
                          : "Confirm rejection"}
                      </button>

                      <button
                        type="button"
                        disabled={processingId === application.id}
                        onClick={() => {
                          setRejectingId(null);
                          setRejectionReason("");
                        }}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
                    <button
                      type="button"
                      disabled={processingId === application.id}
                      onClick={() => handleApprove(application)}
                      className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Approve
                    </button>

                    <button
                      type="button"
                      disabled={processingId === application.id}
                      onClick={() => {
                        setRejectingId(application.id);
                        setRejectionReason("");
                        setActionError("");
                      }}
                      className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {!loading && !error && pagination.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => changePage(pagination.page - 1)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <p className="text-sm text-slate-600">
              Page {pagination.page} of {pagination.totalPages}
            </p>

            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => changePage(pagination.page + 1)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
