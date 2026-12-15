import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Sprout,
  ShieldAlert,
  Handshake,
  Truck,
  Warehouse,
  BrainCircuit,
  Store,
  History,
  Menu,
  X,
  Play,
  LogOut,
  Leaf,
  UserCheck,
  ShieldCheck,
} from "lucide-react";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";

const ALL_NAV_ITEMS = [
  { to: "/", label: "Dashboard", adminLabel: "Executive Dashboard", farmerLabel: "Farmer Dashboard", buyerLabel: "Buyer Dashboard", icon: LayoutDashboard, end: true, roles: ["admin", "farmer", "buyer"] },
  { to: "/judge-demo", label: "Judge Demo Mode", icon: Play, highlight: true, roles: ["admin"] },
  { to: "/decision-center", label: "AI Decision Center", icon: BrainCircuit, roles: ["admin"] },
  { to: "/my-profile", label: "My Profile & Produce", icon: UserCheck, roles: ["farmer"] },
  { to: "/farmers", label: "Farmers", icon: Users, roles: ["admin"] },
  { to: "/harvest-intelligence", label: "Harvest Intelligence", farmerLabel: "My Harvests", icon: Sprout, roles: ["admin", "farmer"] },
  { to: "/quality-spoilage", label: "Quality & Spoilage", farmerLabel: "My Spoilage Risk", icon: ShieldAlert, roles: ["admin", "farmer"] },
  { to: "/market-matching", label: "Market Matching", buyerLabel: "Available Produce & Matches", farmerLabel: "My Buyer Offers", icon: Handshake, roles: ["admin", "farmer", "buyer"] },
  { to: "/logistics", label: "Adaptive Logistics", farmerLabel: "My Deliveries", buyerLabel: "Delivery Tracking", icon: Truck, roles: ["admin", "farmer", "buyer"] },
  { to: "/storage", label: "Smart Storage", icon: Warehouse, roles: ["admin"] },
  { to: "/buyers", label: "Buyers & Demand", buyerLabel: "My Procurement Requests", icon: Store, roles: ["admin", "buyer"] },
  { to: "/activity-logs", label: "Activity Logs", icon: History, roles: ["admin"] },
  { to: "/users", label: "Users & Roles", icon: ShieldCheck, roles: ["admin"] },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleRunDemo = async () => {
    setRunningDemo(true);
    try {
      const demoRes = await api.runTomatoDemo();
      showToast("1,000 kg Madurai Tomato Judge Demo ready!", "success");
      navigate("/judge-demo", {
        state: { demoState: demoRes, demoNonce: Date.now() },
      });
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setRunningDemo(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#FFFDF8] text-[#25332B]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#E5ECE6] bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#EEF3EF] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E7D4F] text-white shadow-sm">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <span className="block font-heading text-base font-bold leading-tight text-[#174D35]">
                AgriFlow
              </span>
              <span className="block text-[11px] font-medium text-[#66736B]">
                Intelligence Platform
              </span>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-[#66736B] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {ALL_NAV_ITEMS.filter((item) => item.roles.includes(user?.role)).map((item) => {
            const Icon = item.icon;
            const itemLabel =
              user?.role === "admin"
                ? item.adminLabel || item.label
                : user?.role === "farmer"
                ? item.farmerLabel || item.label
                : user?.role === "buyer"
                ? item.buyerLabel || item.label
                : item.label;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-[#2E7D4F] text-white shadow-sm"
                      : item.highlight
                      ? "bg-[#E8F3E9]/70 text-[#174D35] hover:bg-[#E8F3E9]"
                      : "text-[#66736B] hover:bg-[#F3F8F4] hover:text-[#174D35]"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{itemLabel}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#EEF3EF] p-4">
          <div className="rounded-xl bg-[#E8F3E9] p-3">
            <p className="text-xs font-semibold text-[#174D35]">ADAPTIX Prototype</p>
            <p className="mt-0.5 text-[11px] text-[#2E7D4F]">
              Explainable deterministic AI + simulated South India logistics network.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5ECE6] bg-[#FFFDF8]/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-[#D4E0D7] bg-white p-2 text-[#25332B] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-heading text-base font-semibold text-[#174D35] sm:text-lg">
                AgriFlow Intelligence
              </h1>
              <p className="hidden text-xs text-[#66736B] sm:block">
                Predictive Harvest • Spoilage Risk • Market Matching • Adaptive Logistics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {user?.role === "admin" && (
              <button
                onClick={handleRunDemo}
                disabled={runningDemo}
                className="agri-btn-warning text-xs sm:text-sm"
              >
                <Play className="h-4 w-4" />
                {runningDemo ? "Starting Demo..." : "Start Judge Demo"}
              </button>
            )}

            <div className="flex items-center gap-2.5 rounded-xl border border-[#E5ECE6] bg-white px-3 py-1.5">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-[#25332B]">{user?.full_name}</p>
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#2E7D4F]">
                  {user?.role} • @{user?.username}
                </p>
              </div>
              <span className="rounded-md bg-[#E8F3E9] px-2 py-0.5 text-[10px] font-bold uppercase text-[#174D35] sm:hidden">
                {user?.role}
              </span>
              <button
                onClick={() => {
                  signOut();
                  showToast("Signed out safely.", "info");
                  navigate("/login", { replace: true });
                }}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#66736B] transition hover:bg-[#FCE8DC] hover:text-[#A83226]"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden md:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
