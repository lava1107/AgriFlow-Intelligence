import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ToastProvider } from "./contexts/ToastContext";
import DashboardLayout from "./layouts/DashboardLayout";
import DashboardPage from "./pages/DashboardPage";
import FarmersPage from "./pages/FarmersPage";
import FarmerProfilePage from "./pages/FarmerProfilePage";
import HarvestIntelligencePage from "./pages/HarvestIntelligencePage";
import QualitySpoilagePage from "./pages/QualitySpoilagePage";
import MarketMatchingPage from "./pages/MarketMatchingPage";
import AdaptiveLogisticsPage from "./pages/AdaptiveLogisticsPage";
import StorageManagementPage from "./pages/StorageManagementPage";
import DecisionCenterPage from "./pages/DecisionCenterPage";
import JudgeDemoPage from "./pages/JudgeDemoPage";
import BuyersPage from "./pages/BuyersPage";
import ActivityLogsPage from "./pages/ActivityLogsPage";
import UsersPage from "./pages/UsersPage";
import LoginPage from "./pages/LoginPage";
import { ErrorBanner, LoadingState } from "./components/FeedbackStates";

function RequireAuth({ children }) {
  const { user, authLoading } = useAuth();
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF8]">
        <LoadingState message="Verifying AgriFlow session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RoleRoute({ allowedRoles, children }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-[#F5C6A8] bg-[#FCE8DC]/70 p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#A83226]/10 text-[#A83226]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="font-heading text-xl font-bold text-[#25332B]">Access Restricted</h2>
        <p className="mt-2 text-sm text-[#66736B]">
          Your signed-in role (<span className="font-semibold uppercase text-[#174D35]">{user.role}</span>) does not
          have permission to view this page. Backend API access is also restricted by role-based access control.
        </p>
        <a href="/" className="agri-btn-primary mt-5 inline-flex">
          <ArrowLeft className="h-4 w-4" />
          Return to My Dashboard
        </a>
      </div>
    );
  }
  return children;
}

function MyFarmerProfileRedirect() {
  const { user } = useAuth();
  if (user?.farmer_id) {
    return <Navigate to={`/farmers/${user.farmer_id}`} replace />;
  }
  return <Navigate to="/farmers" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <DashboardLayout />
                </RequireAuth>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route
                path="my-profile"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer"]}>
                    <MyFarmerProfileRedirect />
                  </RoleRoute>
                }
              />
              <Route
                path="farmers"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer"]}>
                    <FarmersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="farmers/:id"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer"]}>
                    <FarmerProfilePage />
                  </RoleRoute>
                }
              />
              <Route
                path="harvest-intelligence"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer"]}>
                    <HarvestIntelligencePage />
                  </RoleRoute>
                }
              />
              <Route
                path="quality-spoilage"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer"]}>
                    <QualitySpoilagePage />
                  </RoleRoute>
                }
              />
              <Route
                path="market-matching"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer", "buyer"]}>
                    <MarketMatchingPage />
                  </RoleRoute>
                }
              />
              <Route
                path="logistics"
                element={
                  <RoleRoute allowedRoles={["admin", "farmer", "buyer"]}>
                    <AdaptiveLogisticsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="storage"
                element={
                  <RoleRoute allowedRoles={["admin"]}>
                    <StorageManagementPage />
                  </RoleRoute>
                }
              />
              <Route
                path="decision-center"
                element={
                  <RoleRoute allowedRoles={["admin"]}>
                    <DecisionCenterPage />
                  </RoleRoute>
                }
              />
              <Route
                path="judge-demo"
                element={
                  <RoleRoute allowedRoles={["admin"]}>
                    <JudgeDemoPage />
                  </RoleRoute>
                }
              />
              <Route
                path="buyers"
                element={
                  <RoleRoute allowedRoles={["admin", "buyer"]}>
                    <BuyersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="activity-logs"
                element={
                  <RoleRoute allowedRoles={["admin"]}>
                    <ActivityLogsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="users"
                element={
                  <RoleRoute allowedRoles={["admin"]}>
                    <UsersPage />
                  </RoleRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
