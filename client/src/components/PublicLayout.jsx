import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";

export default function PublicLayout() {
  const { isAuthenticated, isPlatformAdmin } = useAuth();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Public navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
              Q
            </span>

            <span className="text-xl font-bold tracking-tight">QueueLess</span>
          </Link>

          <nav aria-label="Main navigation" className="flex items-center gap-5">
            <Link
              to="/"
              className="hidden text-sm font-medium text-slate-600 transition hover:text-blue-600 sm:block"
            >
              Home
            </Link>

            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <Link
                  to="/organizations/apply"
                  className="text-sm font-semibold text-slate-600 transition hover:text-blue-600"
                >
                  Register organization
                </Link>

                <Link
                  to="/dashboard"
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Dashboard
                </Link>
              </div>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Sign in
              </Link>
            )}

            {isPlatformAdmin && (
              <Link
                to="/admin"
                className="text-sm font-semibold text-blue-600 transition hover:text-blue-700"
              >
                Admin
              </Link>
            )}
          </nav>
        </div>
      </header>

      {/* Individual public pages render here */}
      <Outlet />

      {/* Shared footer */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-8 text-sm text-slate-500 sm:px-8">
          <p className="font-semibold text-slate-800">QueueLess</p>
          <p>Your queue, without the wait.</p>
          <p className="mt-2">
            © {new Date().getFullYear()} QueueLess. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
