import { useCallback, useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import {
  createOrganizationStaffInvitation,
  getOrganizationStaffInvitations,
  resendOrganizationStaffInvitation,
  revokeOrganizationStaffInvitation,
} from "../lib/api.js";

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getStatusClass(status) {
  const classes = {
    PENDING: "bg-blue-50 text-blue-700",
    ACCEPTED: "bg-emerald-50 text-emerald-700",
    REVOKED: "bg-slate-100 text-slate-600",
    EXPIRED: "bg-amber-50 text-amber-700",
  };

  return classes[status] || "bg-slate-100 text-slate-600";
}

function getInvitationErrorMessage(error) {
  const messages = {
    VALIDATION_ERROR: "Enter a valid email address.",
    USER_ALREADY_ORGANIZATION_MEMBER:
      "This user is already an active member of this organization.",
    INVITATION_ALREADY_EXISTS:
      "A pending invitation already exists for this email address.",
    INVITATION_DELIVERY_NOT_CONFIGURED:
      "Invitation delivery is not configured in this environment.",
    INVITATION_NOT_FOUND: "The invitation could not be found.",
    INVITATION_ALREADY_ACCEPTED: "This invitation has already been accepted.",
    INVITATION_ALREADY_REVOKED: "This invitation has already been revoked.",
    INVITATION_EXPIRED:
      "This invitation has expired. Use the resend action instead.",
    INVITATION_NOT_REVOCABLE: "This invitation can no longer be revoked.",
    INVITATION_STILL_PENDING:
      "This invitation is still pending. Revoke it before replacing it.",
  };

  return messages[error.code] || error.message || "Something went wrong.";
}

function StaffPage() {
  const { organization, membership, loading } = useOutletContext();

  const organizationId = organization?.id;

  const [invitations, setInvitations] = useState([]);
  const [loadedOrganizationId, setLoadedOrganizationId] = useState(null);
  const [email, setEmail] = useState("");
  const [developmentInviteUrl, setDevelopmentInviteUrl] = useState("");
  const [pageLoading, setPageLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionId, setActionId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const requestVersion = useRef(0);

  const canManageStaff =
    membership?.role === "OWNER" && organization?.approvalStatus === "APPROVED";

  // Do not display data fetched for a previously selected organization.
  const showingCurrentOrganization =
    Boolean(organizationId) && loadedOrganizationId === organizationId;

  const loadInvitations = useCallback(
    async (signal) => {
      if (!organizationId || !canManageStaff) {
        setInvitations([]);
        setLoadedOrganizationId(null);
        setPageLoading(false);
        return;
      }

      const currentVersion = ++requestVersion.current;

      setPageLoading(true);
      setError("");

      try {
        const result = await getOrganizationStaffInvitations(
          organizationId,
          signal,
        );

        if (!signal?.aborted && currentVersion === requestVersion.current) {
          setInvitations(Array.isArray(result) ? result : []);
        }
      } catch (loadError) {
        if (
          !signal?.aborted &&
          loadError.name !== "AbortError" &&
          currentVersion === requestVersion.current
        ) {
          setInvitations([]);
          setError(getInvitationErrorMessage(loadError));
        }
      } finally {
        if (!signal?.aborted && currentVersion === requestVersion.current) {
          setLoadedOrganizationId(organizationId);
          setPageLoading(false);
        }
      }
    },
    [organizationId, canManageStaff],
  );

  useEffect(() => {
    if (loading || !organizationId || !canManageStaff) {
      return undefined;
    }

    const controller = new AbortController();
    const currentVersion = ++requestVersion.current;

    const fetchInvitations = async () => {
      setError("");

      try {
        const result = await getOrganizationStaffInvitations(
          organizationId,
          controller.signal,
        );

        if (
          !controller.signal.aborted &&
          currentVersion === requestVersion.current
        ) {
          setInvitations(Array.isArray(result) ? result : []);
        }
      } catch (loadError) {
        if (
          !controller.signal.aborted &&
          loadError.name !== "AbortError" &&
          currentVersion === requestVersion.current
        ) {
          setError(getInvitationErrorMessage(loadError));
        }
      } finally {
        if (
          !controller.signal.aborted &&
          currentVersion === requestVersion.current
        ) {
          setLoadedOrganizationId(organizationId);
          setPageLoading(false);
        }
      }
    };

    fetchInvitations();

    return () => {
      controller.abort();
      requestVersion.current += 1;
    };
  }, [loading, organizationId, canManageStaff]);

  async function handleCreateInvitation(event) {
    event.preventDefault();

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setError("Enter the staff member's email address.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    setDevelopmentInviteUrl("");

    try {
      const result = await createOrganizationStaffInvitation(
        organizationId,
        normalizedEmail,
      );

      setEmail("");
      setDevelopmentInviteUrl(result.developmentInviteUrl || "");
      setSuccess(`Invitation created for ${result.invitation.email}.`);

      await loadInvitations();
    } catch (createError) {
      setError(getInvitationErrorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(invitationId) {
    const confirmed = window.confirm("Revoke this pending staff invitation?");

    if (!confirmed) return;

    setActionId(invitationId);
    setError("");
    setSuccess("");
    setDevelopmentInviteUrl("");

    try {
      await revokeOrganizationStaffInvitation(organizationId, invitationId);

      setSuccess("Invitation revoked successfully.");
      await loadInvitations();
    } catch (revokeError) {
      setError(getInvitationErrorMessage(revokeError));
    } finally {
      setActionId("");
    }
  }

  async function handleResend(invitationId) {
    setActionId(invitationId);
    setError("");
    setSuccess("");
    setDevelopmentInviteUrl("");

    try {
      const result = await resendOrganizationStaffInvitation(
        organizationId,
        invitationId,
      );

      setDevelopmentInviteUrl(result.developmentInviteUrl || "");
      setSuccess(
        `A new invitation was created for ${result.invitation.email}.`,
      );

      await loadInvitations();
    } catch (resendError) {
      setError(getInvitationErrorMessage(resendError));
    } finally {
      setActionId("");
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading organization...
      </div>
    );
  }

  if (!canManageStaff) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold text-slate-900">
          Staff management unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Only the owner of an approved organization can manage staff
          invitations.
        </p>
      </section>
    );
  }

  const invitationsLoading = pageLoading || !showingCurrentOrganization;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-blue-700">
          Organization management
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Staff
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Invite staff members and manage their invitation status. Staff can be
          assigned to counters from the Counters page.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Invite a staff member
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Invitations are valid for seven days. The invited person must use an
          account with the same email address.
        </p>

        <form
          onSubmit={handleCreateInvitation}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <label className="sr-only" htmlFor="staff-email">
            Staff email address
          </label>

          <input
            id="staff-email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="staff@example.com"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Sending..." : "Create invitation"}
          </button>
        </form>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {success}
        </div>
      )}

      {developmentInviteUrl && (
        <section className="rounded-xl border border-blue-200 bg-blue-50 p-5">
          <h2 className="font-semibold text-blue-900">
            Development invitation link
          </h2>
          <p className="mt-1 text-sm text-blue-800">
            This link was explicitly returned by the backend. Share it with the
            invited person for local development testing.
          </p>

          <input
            readOnly
            aria-label="Development invitation URL"
            value={developmentInviteUrl}
            onFocus={(event) => event.target.select()}
            className="mt-3 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-800"
          />
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Invitations
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {invitationsLoading
                ? "Loading invitations"
                : `${invitations.length} invitation${invitations.length === 1 ? "" : "s"}`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadInvitations()}
            disabled={invitationsLoading}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {invitationsLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {invitationsLoading ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Loading invitations...
          </div>
        ) : invitations.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h3 className="font-semibold text-slate-800">No invitations yet</h3>
            <p className="mt-2 text-sm text-slate-500">
              Create an invitation to add a staff member.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {invitations.map((invitation) => (
              <article
                key={invitation.id}
                className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="break-all text-sm font-semibold text-slate-900">
                      {invitation.email}
                    </h3>

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusClass(invitation.status)}`}
                    >
                      {invitation.status}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>Role: {invitation.role}</span>
                    <span>Created: {formatDate(invitation.createdAt)}</span>
                    <span>Expires: {formatDate(invitation.expiresAt)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {invitation.status === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(invitation.id)}
                      disabled={actionId === invitation.id}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      {actionId === invitation.id ? "Please wait..." : "Revoke"}
                    </button>
                  )}

                  {(invitation.status === "EXPIRED" ||
                    invitation.status === "REVOKED") && (
                    <button
                      type="button"
                      onClick={() => handleResend(invitation.id)}
                      disabled={actionId === invitation.id}
                      className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-50"
                    >
                      {actionId === invitation.id ? "Please wait..." : "Resend"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default StaffPage;
