import { useOutletContext } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";

function formatApprovalStatus(status) {
  switch (status) {
    case "APPROVED":
      return "Approved";
    case "PENDING_APPROVAL":
      return "Pending approval";
    case "REJECTED":
      return "Rejected";
    default:
      return status || "Unknown";
  }
}

function StatusBadge({ status }) {
  const styles = {
    APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    PENDING_APPROVAL: "bg-amber-50 text-amber-700 ring-amber-600/20",
    REJECTED: "bg-red-50 text-red-700 ring-red-600/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
        styles[status] || "bg-slate-100 text-slate-700 ring-slate-500/20"
      }`}
    >
      {formatApprovalStatus(status)}
    </span>
  );
}

function MetricCard({ label, value, description }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>

      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
        {value ?? 0}
      </p>

      <p className="mt-2 text-xs text-slate-500">{description}</p>
    </article>
  );
}

function DashboardOverviewPage() {
  const { user } = useAuth();

  const { organization, membership, loading, error } = useOutletContext();

  if (loading) {
    return (
      <div className="flex min-h-80 items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />

          <p className="mt-4 text-sm font-medium text-slate-600">
            Loading organization overview...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <section className="rounded-xl border border-red-200 bg-white p-6">
        <h1 className="text-lg font-bold text-slate-900">
          Unable to load organization overview
        </h1>

        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>

        <p className="mt-3 text-sm text-slate-500">
          Refresh the page or try again later. If the problem continues, check
          that the backend server is running.
        </p>
      </section>
    );
  }

  if (!organization || !membership) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-lg font-bold text-slate-900">
          Organization information unavailable
        </h1>

        <p className="mt-2 text-sm text-slate-600">
          We could not retrieve the selected organization's information.
        </p>
      </section>
    );
  }

  const counts = organization.counts || {};
  const approvalStatus = organization.approvalStatus;
  const isPending = approvalStatus === "PENDING_APPROVAL";
  const isRejected = approvalStatus === "REJECTED";

  const metrics = [
    {
      label: "Total services",
      value: counts.services,
      description: "Services registered in this organization",
    },
    {
      label: "Active services",
      value: counts.activeServices,
      description: "Services currently activated",
    },
    {
      label: "Total counters",
      value: counts.counters,
      description: "Counters configured across services",
    },
    {
      label: "Active staff",
      value: counts.activeStaff,
      description: "Staff members with active membership",
    },
  ];

  if (membership.role === "OWNER") {
    metrics.push({
      label: "Pending invitations",
      value: counts.pendingInvitations,
      description: "Staff invitations awaiting acceptance",
    });
  }

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-700">
            Workspace overview
          </p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Welcome, {user?.fullName || "there"}
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Here's an overview of your organization's QueueLess workspace.
          </p>
        </div>

        <StatusBadge status={approvalStatus} />
      </section>

      {/* Pending organization notice */}
      {isPending && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-lg text-amber-700" aria-hidden="true">
              !
            </span>

            <div>
              <h2 className="font-semibold text-amber-900">
                Organization approval is pending
              </h2>

              <p className="mt-1 text-sm leading-6 text-amber-800">
                Your organization application is awaiting platform administrator
                approval. You can view this overview, but organization
                management features remain unavailable until approval.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Rejected organization notice */}
      {isRejected && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h2 className="font-semibold text-red-900">
            Organization application rejected
          </h2>

          <p className="mt-1 text-sm leading-6 text-red-800">
            {organization.rejectionReason ||
              "The organization application was rejected."}
          </p>
        </section>
      )}

      {/* Organization metrics */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            Organization summary
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Current configuration and membership statistics.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {metrics.map((metric) => (
            <MetricCard
              key={metric.label}
              label={metric.label}
              value={metric.value}
              description={metric.description}
            />
          ))}
        </div>
      </section>

      {/* Organization information */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">
            Organization information
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Basic details associated with this organization.
          </p>
        </div>

        <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Organization name
            </dt>

            <dd className="mt-1.5 text-sm font-semibold text-slate-900">
              {organization.name || "Not provided"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Category
            </dt>

            <dd className="mt-1.5 text-sm text-slate-800">
              {organization.category || "Not provided"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Public contact email
            </dt>

            <dd className="mt-1.5 break-all text-sm text-slate-800">
              {organization.contactEmail || "Not provided"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Timezone
            </dt>

            <dd className="mt-1.5 text-sm text-slate-800">
              {organization.timezone || "Not provided"}
            </dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Address
            </dt>

            <dd className="mt-1.5 text-sm leading-6 text-slate-800">
              {organization.addressText || "Not provided"}
            </dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Description
            </dt>

            <dd className="mt-1.5 text-sm leading-6 text-slate-800">
              {organization.description || "No description provided."}
            </dd>
          </div>
        </dl>
      </section>

      {/* Role information */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900">
          Your workspace access
        </h2>

        <p className="mt-2 text-sm leading-6 text-slate-600">
          You are accessing this organization as{" "}
          <span className="font-semibold text-slate-900">
            {membership.role}
          </span>
          .
          {membership.role === "STAFF"
            ? " Staff management and organization configuration are restricted to owners."
            : " Organization management features will be available here as their respective dashboard pages are implemented."}
        </p>
      </section>
    </div>
  );
}

export default DashboardOverviewPage;
