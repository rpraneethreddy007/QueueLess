import { Navigate, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import { useAuth } from "./context/useAuth.js";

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
      <h1 className="text-3xl font-bold">QueueLess Dashboard</h1>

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
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
