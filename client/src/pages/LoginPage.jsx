import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";

// Only allow internal application paths.
// Never redirect to an external URL supplied through navigation state.
function getSafeReturnPath(from) {
  if (
    !from ||
    typeof from.pathname !== "string" ||
    !from.pathname.startsWith("/") ||
    from.pathname.startsWith("//")
  ) {
    return "/dashboard";
  }

  return `${from.pathname}${from.search || ""}${from.hash || ""}`;
}

export default function LoginPage() {
  const { login, loading, isAuthenticated, authError } = useAuth();

  const location = useLocation();
  const navigate = useNavigate();

  const returnPath = getSafeReturnPath(location.state?.from);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Checking your session...
      </main>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={returnPath} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting) return;

    setError("");
    setSubmitting(true);

    try {
      await login(email.trim(), password);

      // Return to the protected page that originally required login.
      navigate(returnPath, { replace: true });
    } catch (err) {
      setError(err.message || "Unable to log in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          ← Back to Home
        </Link>

        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight">QueueLess</h1>

          <p className="mt-2 text-sm text-slate-400">
            Your queue, without the wait.
          </p>
        </div>

        <div className="mb-6">
          <h2 className="text-xl font-semibold">Welcome back</h2>

          <p className="mt-1 text-sm text-slate-400">
            Sign in to your account.
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-300"
          >
            Authentication service is unavailable: {authError}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-700 bg-red-950/40 p-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              Email address
            </label>

            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              Password
            </label>

            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || Boolean(authError)}
            className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-400">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-semibold text-blue-400 hover:text-blue-300"
          >
            Create an account
          </Link>
        </p>

        <p className="mt-6 text-center text-xs text-slate-500">
          Secure authentication powered by QueueLess.
        </p>
      </section>
    </main>
  );
}
