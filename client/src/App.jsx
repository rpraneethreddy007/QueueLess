import { Link, Navigate, Outlet, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute.jsx";
import PublicLayout from "./components/PublicLayout.jsx";

import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import OrganizationDetailsPage from "./pages/OrganizationDetailsPage.jsx";
import OrganizationApplicationPage from "./pages/OrganizationApplicationPage.jsx";
import AdminDashboardPage from "./pages/AdminDashboardPage.jsx";

import { useAuth } from "./context/useAuth.js";


function PlatformAdminRoute() {
  const { isPlatformAdmin } = useAuth();

  if (!isPlatformAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function DashboardPage() {
  const { user, memberships, logout } = useAuth();

  async function handleLogout() {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">QueueLess Dashboard</h1>

        <Link
          to="/"
          className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          ← Back to Home
        </Link>
      </div>

      <p className="mt-4 text-slate-300">Welcome, {user.fullName}</p>

      <p className="mt-2 text-slate-400">{user.email}</p>

      <p className="mt-4 text-slate-400">
        Active organization memberships: {memberships.length}
      </p>

      <button
        onClick={handleLogout}
        className="mt-8 rounded-lg bg-red-600 px-5 py-2 font-semibold hover:bg-red-500"
      >
        Logout
      </button>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Public pages */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/organizations/:slug"
          element={<OrganizationDetailsPage />}
        />
      </Route>

      {/* Authentication */}
      <Route path="/login" element={<LoginPage />} />

      {/* Protected pages */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route
          path="/organizations/apply"
          element={<OrganizationApplicationPage />}
        />

        <Route element={<PlatformAdminRoute />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
        </Route>
      </Route>

      {/* Unknown routes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
