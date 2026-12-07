import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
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
import LoginPage from "./pages/LoginPage";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<DashboardLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="farmers" element={<FarmersPage />} />
              <Route path="farmers/:id" element={<FarmerProfilePage />} />
              <Route path="harvest-intelligence" element={<HarvestIntelligencePage />} />
              <Route path="quality-spoilage" element={<QualitySpoilagePage />} />
              <Route path="market-matching" element={<MarketMatchingPage />} />
              <Route path="logistics" element={<AdaptiveLogisticsPage />} />
              <Route path="storage" element={<StorageManagementPage />} />
              <Route path="decision-center" element={<DecisionCenterPage />} />
              <Route path="judge-demo" element={<JudgeDemoPage />} />
              <Route path="buyers" element={<BuyersPage />} />
              <Route path="activity-logs" element={<ActivityLogsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
