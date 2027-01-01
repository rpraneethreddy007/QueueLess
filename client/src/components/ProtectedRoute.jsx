import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";

export default function ProtectedRoute() {
  const { loading, isAuthenticated, authError } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Loading your session...
      </main>
    );
  }

  if (authError) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-white">
        <h1 className="text-xl font-semibold">
          Unable to connect to QueueLess
        </h1>

        <p className="text-slate-400">{authError}</p>

        <button
          onClick={() => window.location.reload()}
          className="rounded-lg bg-blue-600 px-5 py-2"
        >
          Retry
        </button>
      </main>
    );
  }

  if (!isAuthenticated) {
    // Preserve the exact internal destination, including invitation token.
    // LoginPage will validate this destination before navigating to it.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
