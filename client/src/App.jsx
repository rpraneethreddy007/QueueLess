import { Navigate, Outlet, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute.jsx";
import PublicLayout from "./components/PublicLayout.jsx";
import DashboardLayout from "./components/DashboardLayout.jsx";

import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import VerifyEmailPage from "./pages/VerifyEmailPage.jsx";
import AcceptInvitationPage from "./pages/AcceptInvitationPage.jsx";

import OrganizationDetailsPage from "./pages/OrganizationDetailsPage.jsx";
import OrganizationApplicationPage from "./pages/OrganizationApplicationPage.jsx";
import OrganizationSettingsPage from "./pages/OrganizationSettingsPage.jsx";
import AdminDashboardPage from "./pages/AdminDashboardPage.jsx";
import DashboardOverviewPage from "./pages/DashboardOverviewPage.jsx";
import ServicesPage from "./pages/ServicesPage.jsx";
import CountersPage from "./pages/CountersPage.jsx";
import OperatingHoursPage from "./pages/OperatingHoursPage.jsx";
import StaffPage from "./pages/StaffPage.jsx";

import { useAuth } from "./context/useAuth.js";

function PlatformAdminRoute() {
  const { isPlatformAdmin } = useAuth();

  if (!isPlatformAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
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

      {/* Authentication and onboarding pages */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Public route that handles authentication internally.
          It must remain outside ProtectedRoute so it can preserve the
          invitation URL and redirect unauthenticated visitors to login. */}
      <Route path="/invitations/accept" element={<AcceptInvitationPage />} />

      {/* Protected pages */}
      <Route element={<ProtectedRoute />}>
        {/* Organization dashboard */}
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardOverviewPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="counters" element={<CountersPage />} />
          <Route path="operating-hours" element={<OperatingHoursPage />} />
          <Route path="staff" element={<StaffPage />} />
          <Route path="settings" element={<OrganizationSettingsPage />} />
        </Route>

        <Route
          path="/organizations/apply"
          element={<OrganizationApplicationPage />}
        />

        {/* Platform administrator */}
        <Route element={<PlatformAdminRoute />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
        </Route>
      </Route>

      {/* Unknown routes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
