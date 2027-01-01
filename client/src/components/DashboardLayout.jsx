import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

import { getOrganizationOverview } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";

function getInitials(fullName, email) {
  if (fullName?.trim()) {
    return fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  return email?.[0]?.toUpperCase() || "U";
}

function DashboardLayout() {
  const { user, memberships, logout } = useAuth();
  const navigate = useNavigate();

  const activeMemberships = useMemo(
    () =>
      memberships.filter(
        (membership) => membership.membershipStatus === "ACTIVE",
      ),
    [memberships],
  );

  const [selectedOrganizationId, setSelectedOrganizationId] = useState(
    () =>
      memberships.find((membership) => membership.membershipStatus === "ACTIVE")
        ?.organizationId || "",
  );

  const selectedMembership =
    activeMemberships.find(
      (membership) => membership.organizationId === selectedOrganizationId,
    ) || activeMemberships[0];

  const selectedOrganizationIdForRequest = selectedMembership?.organizationId;

  const [organization, setOrganization] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState(null);
  const organizationRequestVersion = useRef(0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(null);
  const [logoutLoading, setLogoutLoading] = useState(false);

 useEffect(() => {
   if (!selectedOrganizationIdForRequest) {
     return undefined;
   }

   const controller = new AbortController();
   const requestVersion = ++organizationRequestVersion.current;

   getOrganizationOverview(selectedOrganizationIdForRequest, controller.signal)
     .then((result) => {
       if (
         !controller.signal.aborted &&
         requestVersion === organizationRequestVersion.current
       ) {
         setOrganization(result);
         setOverviewError(null);
         setOverviewLoading(false);
       }
     })
     .catch((requestError) => {
       if (
         !controller.signal.aborted &&
         requestVersion === organizationRequestVersion.current &&
         requestError.name !== "AbortError"
       ) {
         setOrganization(null);
         setOverviewError(requestError.message);
         setOverviewLoading(false);
       }
     });

   return () => {
     controller.abort();
   };
 }, [selectedOrganizationIdForRequest]);


  async function refreshOrganization() {
    if (!selectedOrganizationIdForRequest) {
      return;
    }

    const organizationId = selectedOrganizationIdForRequest;
    const requestVersion = ++organizationRequestVersion.current;

    setOverviewLoading(true);
    setOverviewError(null);

    try {
      const result = await getOrganizationOverview(organizationId);

      if (requestVersion === organizationRequestVersion.current) {
        setOrganization(result);
        setOverviewError(null);
      }
    } catch (requestError) {
      if (requestVersion === organizationRequestVersion.current) {
        setOverviewError(requestError.message);
      }

      throw requestError;
    } finally {
      if (requestVersion === organizationRequestVersion.current) {
        setOverviewLoading(false);
      }
    }
  }

  function handleOrganizationChange(event) {
    setSelectedOrganizationId(event.target.value);
    setOrganization(null);
    setOverviewError(null);
    setOverviewLoading(true);
  }

  async function handleLogout() {
    setLogoutError(null);
    setLogoutLoading(true);

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message || "Unable to log out.");
    } finally {
      setLogoutLoading(false);
    }
  }

  const organizationName =
    organization?.name ||
    selectedMembership?.organizationName ||
    "Select organization";

  const userName = user?.fullName || user?.email || "User";

  if (activeMemberships.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-2xl text-blue-700">
            Q
          </div>

          <h1 className="mt-5 text-2xl font-bold text-slate-900">
            No active organization
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            Your account does not currently have an active organization
            membership. You can apply to register an organization or return to
            the public website.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/organizations/apply"
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              Apply for an organization
            </Link>

            <Link
              to="/"
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Public website
            </Link>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={logoutLoading}
            className="mt-6 text-sm font-semibold text-slate-500 transition hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {logoutLoading ? "Logging out..." : "Log out"}
          </button>

          {logoutError && (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {logoutError}
            </p>
          )}
        </div>
      </main>
    );
  }

  const isOverviewLoading =
    overviewLoading || organization?.id !== selectedOrganizationIdForRequest;

  const canManageOrganization =
    selectedMembership?.role === "OWNER" &&
    organization?.approvalStatus === "APPROVED";

  const canViewOrganizationSettings = selectedMembership?.role === "OWNER";

  const navigationLinkClass = ({ isActive }) =>
    `mt-2 flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition ${
      isActive
        ? "bg-blue-600 text-white shadow-sm"
        : "text-slate-300 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-slate-950 text-white transition-transform duration-200 lg:sticky lg:inset-y-auto lg:top-0 lg:h-screen lg:self-start lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center border-b border-white/10 px-6">
          <Link
            to="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold">
              Q
            </div>

            <div>
              <p className="text-lg font-bold tracking-tight">QueueLess</p>
              <p className="text-xs text-slate-400">Business workspace</p>
            </div>
          </Link>
        </div>

        <div className="border-b border-white/10 px-5 py-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Organization
          </p>

          {activeMemberships.length > 1 ? (
            <select
              value={selectedMembership.organizationId}
              onChange={handleOrganizationChange}
              aria-label="Select organization"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm font-medium text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
            >
              {activeMemberships.map((membership) => (
                <option
                  key={membership.organizationId}
                  value={membership.organizationId}
                >
                  {membership.organizationName}
                </option>
              ))}
            </select>
          ) : (
            <p className="truncate text-sm font-semibold text-white">
              {organizationName}
            </p>
          )}

          <p className="mt-2 text-xs text-slate-400">
            {selectedMembership?.role || "Member"}
          </p>
        </div>

        <nav className="flex-1 px-4 py-6">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Workspace
          </p>

          <NavLink
            to="/dashboard"
            end
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition ${
                isActive
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`
            }
          >
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-xs"
            >
              O
            </span>
            Overview
          </NavLink>

          {canViewOrganizationSettings && (
            <NavLink
              to="/dashboard/settings"
              onClick={() => setMobileMenuOpen(false)}
              className={navigationLinkClass}
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-xs"
              >
                G
              </span>
              Organization Settings
            </NavLink>
          )}

          {canManageOrganization && (
            <>
              <NavLink
                to="/dashboard/services"
                onClick={() => setMobileMenuOpen(false)}
                className={navigationLinkClass}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-xs"
                >
                  S
                </span>
                Services
              </NavLink>

              <NavLink
                to="/dashboard/counters"
                onClick={() => setMobileMenuOpen(false)}
                className={navigationLinkClass}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-xs"
                >
                  C
                </span>
                Counters
              </NavLink>

              <NavLink
                to="/dashboard/operating-hours"
                onClick={() => setMobileMenuOpen(false)}
                className={navigationLinkClass}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-xs"
                >
                  H
                </span>
                Operating Hours
              </NavLink>

              <NavLink
                to="/dashboard/staff"
                onClick={() => setMobileMenuOpen(false)}
                className={navigationLinkClass}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-xs"
                >
                  T
                </span>
                Staff
              </NavLink>
            </>
          )}
        </nav>

        <div className="border-t border-white/10 p-4">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <span aria-hidden="true">↗</span>
            Public website
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={logoutLoading}
            className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-300 transition hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true">↪</span>
            {logoutLoading ? "Logging out..." : "Log out"}
          </button>

          {logoutError && (
            <p className="mt-2 px-3 text-xs text-red-300" role="alert">
              {logoutError}
            </p>
          )}
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-20 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-50 lg:hidden"
            >
              <span className="text-xl" aria-hidden="true">
                ☰
              </span>
            </button>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {organizationName}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Business dashboard
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-sm font-semibold text-slate-800">
                {userName}
              </p>
              <p className="text-xs text-slate-500">
                {selectedMembership?.role || "Member"}
              </p>
            </div>

            <div
              className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800"
              aria-label={`User initials: ${getInitials(
                user?.fullName,
                user?.email,
              )}`}
            >
              {getInitials(user?.fullName, user?.email)}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet
              context={{
                organization,
                membership: selectedMembership,
                loading: isOverviewLoading,
                error: overviewError,
                refreshOrganization,
              }}
            />
          </div>
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
