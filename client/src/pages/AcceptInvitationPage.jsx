import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";
import { acceptStaffInvitation } from "../lib/api.js";

function getInvitationErrorMessage(error, userEmail) {
  switch (error.code) {
    case "INVITATION_INVALID":
    case "VALIDATION_ERROR":
      return "This invitation link is invalid. Ask the organization owner to send you a new invitation.";

    case "INVITATION_EXPIRED":
      return "This invitation has expired. Ask the organization owner to resend it.";

    case "INVITATION_REVOKED":
      return "This invitation was revoked by the organization owner. Ask them to send a new invitation.";

    case "INVITATION_ALREADY_ACCEPTED":
      return "This invitation has already been accepted. Try signing in with your account.";

    case "INVITATION_EMAIL_MISMATCH":
      return `This invitation was sent to a different email address. You are currently signed in as ${userEmail || "another account"}. Sign out and sign in using the invited email address.`;

    case "ORGANIZATION_NOT_FOUND":
      return "The organization associated with this invitation is no longer available.";

    case "ORGANIZATION_NOT_APPROVED":
      return "This organization has not been approved yet. Contact the organization owner.";

    case "USER_ALREADY_ORGANIZATION_MEMBER":
      return "Your account is already an active member of this organization.";

    case "OWNER_MEMBERSHIP_EXISTS":
      return "Your account already has an owner role in this organization. This staff invitation cannot be accepted.";

    default:
      return (
        error.message || "Unable to accept this invitation. Please try again."
      );
  }
}

export default function AcceptInvitationPage() {
  const { loading, isAuthenticated, authError, user, refreshUser } = useAuth();
  const location = useLocation();

  const token = new URLSearchParams(location.search).get("token") || "";
  const isValidToken = /^[a-f0-9]{64}$/.test(token);

  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [refreshWarning, setRefreshWarning] = useState("");

  // Wait for AuthProvider to finish restoring the session before deciding
  // whether the visitor needs to sign in.
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
        <p role="status">Checking your session...</p>
      </main>
    );
  }

  // Preserve the complete invitation URL, including its token, through login.
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  async function handleAccept() {
    setError("");
    setRefreshWarning("");
    setSubmitting(true);

    try {
      await acceptStaffInvitation(token);
      setAccepted(true);

      // Acceptance is already committed by the server. Refresh the session
      // separately so the newly-created STAFF membership appears in the UI.
      try {
        await refreshUser();
      } catch {
        setRefreshWarning(
          "Your invitation was accepted, but your account information could not be refreshed. Sign out and sign in again to load your updated membership.",
        );
      }
    } catch (err) {
      setError(getInvitationErrorMessage(err, user?.email));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <Link
          to="/"
          className="mb-6 inline-flex text-sm text-slate-400 transition hover:text-white"
        >
          ← Back to Home
        </Link>

        <h1 className="text-3xl font-bold tracking-tight">QueueLess</h1>

        {accepted ? (
          <div className="mt-8">
            <h2 className="text-xl font-semibold">Invitation accepted</h2>

            <p className="mt-3 text-sm leading-6 text-slate-300">
              You have successfully joined the organization as a staff member.
            </p>

            {refreshWarning && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-300"
              >
                {refreshWarning}
              </div>
            )}

            <Link
              to="/dashboard"
              className="mt-6 block w-full rounded-lg bg-blue-600 px-4 py-3 text-center font-semibold text-white transition hover:bg-blue-500"
            >
              Go to dashboard
            </Link>
          </div>
        ) : (
          <div className="mt-8">
            <h2 className="text-xl font-semibold">Accept staff invitation</h2>

            <p className="mt-3 text-sm leading-6 text-slate-400">
              You are signed in as{" "}
              <strong className="text-slate-200">
                {user?.email || "your account"}
              </strong>
              . Accept the invitation to join the organization as a staff
              member.
            </p>

            {!isValidToken ? (
              <div
                role="alert"
                className="mt-6 rounded-lg border border-red-700 bg-red-950/40 p-4 text-sm text-red-300"
              >
                This invitation link is missing a valid token or is malformed.
                Ask the organization owner to send you a new invitation.
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAccept}
                disabled={submitting || Boolean(authError)}
                className="mt-6 w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Accepting invitation..." : "Accept invitation"}
              </button>
            )}

            {authError && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-300"
              >
                Authentication service is unavailable: {authError}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-700 bg-red-950/40 p-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <p className="mt-6 text-center text-xs leading-5 text-slate-500">
              If this invitation was sent to another email address, sign out and
              sign in with the invited email address before accepting it.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
