import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Package,
  Sprout,
  Store,
  AlertTriangle,
  Warehouse,
  Truck,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  BrainCircuit,
  Play,
  Handshake,
  IndianRupee,
  ClipboardList,
  Clock,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from "recharts";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { formatCurrency, formatDateTime, formatNumber } from "../utils/formatters";

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getDashboardOverview();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingState message="Aggregating role-scoped metrics from backend..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;
  if (!data) return null;

  if (data.role === "farmer") {
    return <FarmerDashboard data={data} navigate={navigate} onRefresh={loadData} />;
  }
  if (data.role === "buyer") {
    return <BuyerDashboard data={data} navigate={navigate} onRefresh={loadData} />;
  }
  return <AdminDashboard data={data} navigate={navigate} onRefresh={loadData} />;
}

function AdminDashboard({ data, navigate, onRefresh }) {
  const { kpis, charts, high_priority_alerts, ai_recommendations, recent_activities, database_backend } = data;

  return (
    <div className="space-y-6">
      <div className="agri-card overflow-hidden">
        <div className="grid items-center gap-6 md:grid-cols-3">
          <div className="p-6 md:col-span-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3E9] px-3 py-1 text-xs font-semibold text-[#174D35]">
              <span>Executive Admin Intelligence</span>
              <span>•</span>
              <span className="uppercase">{database_backend || "sqlite"} DB</span>
            </div>
            <h2 className="mt-3 font-heading text-2xl font-bold text-[#174D35]">
              Predictive & Adaptive Agricultural Coordination
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#66736B]">
              Connecting farmers, collection hubs, cold storage, transporters, and buyers with explainable
              spoilage risk scoring, net-return matching, and real-time disruption recovery.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={() => navigate("/judge-demo")} className="agri-btn-warning">
                <Play className="h-4 w-4" /> Start Judge Demo
              </button>
              <button onClick={() => navigate("/decision-center")} className="agri-btn-primary">
                <BrainCircuit className="h-4 w-4" /> Open AI Decision Center
              </button>
              <button onClick={onRefresh} className="agri-btn-secondary">
                <RefreshCw className="h-4 w-4" /> Refresh Metrics
              </button>
            </div>
          </div>
          <div className="relative h-48 w-full md:h-full">
            <img
              src="/images/farm-harvest.jpg"
              alt="Fresh ripe tomatoes harvested in South India"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* 8 Clickable Admin KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Registered Farmers"
          value={formatNumber(kpis.total_farmers)}
          subtitle="Active Tamil Nadu farm network"
          icon={Users}
          tone="green"
          onClick={() => navigate("/farmers")}
        />
        <StatCard
          title="Available Produce"
          value={`${formatNumber(kpis.total_available_produce_kg)} kg`}
          subtitle="Ready or buffered in storage"
          icon={Package}
          tone="deep"
          onClick={() => navigate("/market-matching")}
        />
        <StatCard
          title="Expected Harvest"
          value={`${formatNumber(kpis.expected_harvest_kg)} kg`}
          subtitle="Upcoming scheduled crop yields"
          icon={Sprout}
          tone="green"
          onClick={() => navigate("/harvest-intelligence")}
        />
        <StatCard
          title="Active Buyer Requests"
          value={formatNumber(kpis.active_buyer_requests)}
          subtitle="Open or matched commercial bids"
          icon={Store}
          tone="orange"
          onClick={() => navigate("/buyers")}
        />
        <StatCard
          title="High Spoilage Risk"
          value={`${formatNumber(kpis.high_spoilage_risk_kg)} kg`}
          subtitle={`${kpis.high_spoilage_lots} lot(s) needing urgent action`}
          icon={AlertTriangle}
          tone="peach"
          onClick={() => navigate("/quality-spoilage")}
        />
        <StatCard
          title="Available Storage"
          value={`${formatNumber(kpis.available_storage_kg)} kg`}
          subtitle={`Out of ${formatNumber(kpis.total_storage_kg)} kg capacity`}
          icon={Warehouse}
          tone="green"
          onClick={() => navigate("/storage")}
        />
        <StatCard
          title="Active Vehicles"
          value={`${kpis.active_vehicles} / ${kpis.total_vehicles}`}
          subtitle="Available or assigned fleet"
          icon={Truck}
          tone="deep"
          onClick={() => navigate("/logistics")}
        />
        <StatCard
          title="Completed Deliveries"
          value={formatNumber(kpis.completed_deliveries)}
          subtitle={`${kpis.total_deliveries} total logged dispatches`}
          icon={CheckCircle2}
          tone="green"
          onClick={() => navigate("/logistics")}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            Crop-wise Available Quantity (kg)
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Live inventory across active lots</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.crop_wise_available}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Bar dataKey="available_kg" name="Available (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            Expected Supply vs. Buyer Demand (kg)
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Surplus and shortage visibility per crop</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.harvest_vs_demand}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="supply_kg" name="Supply (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
                <Bar dataKey="demand_kg" name="Buyer Demand (kg)" fill="#F29A38" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            Spoilage Risk Distribution
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Condition-scored active produce lots</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.spoilage_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={4}
                >
                  {charts.spoilage_distribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            Monthly Supply-Chain Activity
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Recorded harvests vs. buyer demand</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthly_activity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Area type="monotone" dataKey="harvested_kg" name="Harvested (kg)" stroke="#2E7D4F" fill="#E8F3E9" />
                <Area type="monotone" dataKey="demand_kg" name="Demand (kg)" stroke="#F29A38" fill="#FFF2C6" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            Produce by Location (kg)
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Regional supply hub concentration</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.location_distribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#66736B" }} />
                <YAxis dataKey="location" type="category" width={85} tick={{ fontSize: 12, fill: "#25332B" }} />
                <Tooltip />
                <Bar dataKey="quantity_kg" name="Available (kg)" fill="#174D35" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">High-Priority Alerts</h3>
            <span className="rounded-full bg-[#FCE8DC] px-2.5 py-0.5 text-xs font-semibold text-[#A83226]">
              {high_priority_alerts.length} Active
            </span>
          </div>
          <div className="space-y-3">
            {high_priority_alerts.length === 0 ? (
              <p className="text-sm text-[#66736B]">All supply-chain parameters are currently nominal.</p>
            ) : (
              high_priority_alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-xl border p-3.5 ${
                    al.severity === "critical"
                      ? "border-[#E06452]/30 bg-[#FCE8DC]/50"
                      : "border-[#F29A38]/30 bg-[#FFF2C6]/60"
                  }`}
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-[#A83226]">{al.type}</p>
                  <p className="mt-1 text-sm font-semibold text-[#25332B]">{al.title}</p>
                  <p className="mt-1 text-xs text-[#66736B]">{al.message}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">AI Recommendations</h3>
            <button
              onClick={() => navigate("/decision-center")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E7D4F] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {ai_recommendations.slice(0, 3).map((rec) => (
              <div key={rec.id} className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#174D35]">{rec.recommendation_code}</span>
                  <StatusBadge status={rec.approval_status} />
                </div>
                <p className="mt-1.5 text-sm font-medium text-[#25332B]">{rec.recommended_action}</p>
                <p className="mt-1 text-xs text-[#2E7D4F]">{rec.expected_benefit}</p>
              </div>
            ))}
          </div>
        </div>

        <RecentActivityPanel
          title="Recent Activities"
          activities={recent_activities}
          actionLabel="Audit log"
          onAction={() => navigate("/activity-logs")}
        />
      </div>
    </div>
  );
}

function FarmerDashboard({ data, navigate, onRefresh }) {
  const { owner_profile, kpis, charts, spoilage_alerts = [], top_matches = [], active_deliveries = [], recent_activities = [], database_backend } = data;

  return (
    <div className="space-y-6">
      <div className="agri-card overflow-hidden">
        <div className="grid items-center gap-6 md:grid-cols-3">
          <div className="p-6 md:col-span-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3E9] px-3 py-1 text-xs font-semibold text-[#174D35]">
              <span>Farmer Operations Portal</span>
              {owner_profile && (
                <>
                  <span>•</span>
                  <span>{owner_profile.farmer_code} • {owner_profile.location}</span>
                </>
              )}
              <span>•</span>
              <span className="uppercase">{database_backend || "sqlite"} DB</span>
            </div>
            <h2 className="mt-3 font-heading text-2xl font-bold text-[#174D35]">
              Welcome back, {owner_profile?.name || "Farmer"}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#66736B]">
              Track your produce lots, harvest schedules, spoilage risks, buyer net-return offers, and live dispatches.
              {owner_profile?.main_crops ? ` Registered crops: ${owner_profile.main_crops}.` : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={() => navigate("/my-profile")} className="agri-btn-primary">
                <Users className="h-4 w-4" /> My Profile & Produce
              </button>
              <button onClick={() => navigate("/market-matching")} className="agri-btn-warning">
                <Handshake className="h-4 w-4" /> View Buyer Offers
              </button>
              <button onClick={onRefresh} className="agri-btn-secondary">
                <RefreshCw className="h-4 w-4" /> Refresh
              </button>
            </div>
          </div>
          <div className="relative h-48 w-full md:h-full">
            <img
              src="/images/farm-harvest.jpg"
              alt="Fresh farm harvest produce"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Farmer Role-Specific KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="My Available Produce"
          value={`${formatNumber(kpis.my_available_produce_kg)} kg`}
          subtitle={`${kpis.my_available_lots} active produce lot(s)`}
          icon={Package}
          tone="deep"
          onClick={() => navigate("/my-profile")}
        />
        <StatCard
          title="My Expected Harvest"
          value={`${formatNumber(kpis.my_expected_harvest_kg)} kg`}
          subtitle={`${kpis.my_crop_count} registered crop cycle(s)`}
          icon={Sprout}
          tone="green"
          onClick={() => navigate("/harvest-intelligence")}
        />
        <StatCard
          title="My Active Buyer Matches"
          value={formatNumber(kpis.my_active_matches)}
          subtitle="Recommended & accepted buyer offers"
          icon={Handshake}
          tone="orange"
          onClick={() => navigate("/market-matching")}
        />
        <StatCard
          title="My Estimated Net Returns"
          value={formatCurrency(kpis.my_estimated_net_returns)}
          subtitle="Calculated after estimated transport cost"
          icon={IndianRupee}
          tone="green"
          onClick={() => navigate("/market-matching")}
        />
        <StatCard
          title="My Quality & Spoilage Alerts"
          value={formatNumber(kpis.my_spoilage_alerts)}
          subtitle={`${formatNumber(kpis.my_high_risk_kg)} kg at high spoilage risk`}
          icon={AlertTriangle}
          tone="peach"
          onClick={() => navigate("/quality-spoilage")}
        />
        <StatCard
          title="My Active Deliveries"
          value={formatNumber(kpis.my_active_deliveries)}
          subtitle={`${kpis.my_completed_deliveries} completed delivery record(s)`}
          icon={Truck}
          tone="deep"
          onClick={() => navigate("/logistics")}
        />
      </div>

      {/* Farmer Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">My Crop-wise Available Produce</h3>
          <p className="mb-4 text-xs text-[#66736B]">Live stock across your farm lots (kg)</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.crop_wise_available}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Bar dataKey="available_kg" name="Available (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">My Expected Supply vs. Demand</h3>
          <p className="mb-4 text-xs text-[#66736B]">Your crop forecasts vs. open buyer demand</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.harvest_vs_demand}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="supply_kg" name="My Supply (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
                <Bar dataKey="demand_kg" name="Buyer Demand (kg)" fill="#F29A38" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">My Spoilage Risk Status</h3>
          <p className="mb-4 text-xs text-[#66736B]">Risk breakdown of your inventory</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.spoilage_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={4}
                >
                  {charts.spoilage_distribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Farmer Detail Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">My Quality & Spoilage Alerts</h3>
            <button onClick={() => navigate("/quality-spoilage")} className="text-xs font-semibold text-[#2E7D4F] hover:underline">
              Inspect
            </button>
          </div>
          <div className="space-y-3">
            {spoilage_alerts.length === 0 ? (
              <p className="text-sm text-[#66736B]">No high or medium spoilage alerts on your lots.</p>
            ) : (
              spoilage_alerts.map((al, idx) => (
                <div key={al.id || al.lot_code || idx} className="rounded-xl border border-[#F29A38]/30 bg-[#FFF2C6]/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#25332B]">
                      {al.crop_name} ({formatNumber(al.quantity_kg)} kg)
                    </span>
                    <StatusBadge status={al.risk_category} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    Score: {al.risk_score}/100 • {al.suggested_action}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">My Buyer Offers & Net Returns</h3>
            <button onClick={() => navigate("/market-matching")} className="text-xs font-semibold text-[#2E7D4F] hover:underline">
              Manage
            </button>
          </div>
          <div className="space-y-3">
            {top_matches.length === 0 ? (
              <p className="text-sm text-[#66736B]">No active buyer offers matched yet.</p>
            ) : (
              top_matches.map((m) => (
                <div key={m.id} className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#174D35]">{m.buyer_name}</span>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {m.crop_name} • {formatNumber(m.matched_quantity_kg)} kg @ ₹{m.offered_price_per_kg}/kg
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#2E7D4F]">
                    Est. Net Return: {formatCurrency(m.estimated_net_return)} (Score {m.match_score})
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="agri-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-base font-semibold text-[#25332B]">My Active Deliveries</h3>
              <button onClick={() => navigate("/logistics")} className="text-xs font-semibold text-[#2E7D4F] hover:underline">
                Track
              </button>
            </div>
            <div className="space-y-2.5">
              {active_deliveries.length === 0 ? (
                <p className="text-sm text-[#66736B]">No active dispatches in transit.</p>
              ) : (
                active_deliveries.map((d) => (
                  <div key={d.id} className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#174D35]">{d.assignment_code}</span>
                      <StatusBadge status={d.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#25332B]">
                      {d.origin} → {d.destination} ({formatNumber(d.assigned_quantity_kg)} kg)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#66736B]">Vehicle: {d.vehicle_number || "Assigned in Logistics"}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <RecentActivityPanel title="My Recent Activities" activities={recent_activities} />
        </div>
      </div>
    </div>
  );
}

function BuyerDashboard({ data, navigate, onRefresh }) {
  const { owner_profile, kpis, charts, my_matches = [], active_deliveries = [], recent_activities = [], database_backend } = data;

  return (
    <div className="space-y-6">
      <div className="agri-card overflow-hidden">
        <div className="grid items-center gap-6 md:grid-cols-3">
          <div className="p-6 md:col-span-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3E9] px-3 py-1 text-xs font-semibold text-[#174D35]">
              <span>Buyer Procurement Portal</span>
              {owner_profile && (
                <>
                  <span>•</span>
                  <span>{owner_profile.buyer_code} • {owner_profile.location}</span>
                </>
              )}
              <span>•</span>
              <span className="uppercase">{database_backend || "sqlite"} DB</span>
            </div>
            <h2 className="mt-3 font-heading text-2xl font-bold text-[#174D35]">
              {owner_profile?.name || "Buyer Procurement Dashboard"}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#66736B]">
              Browse available regional produce lots, manage your procurement requests, review matched farmer offers,
              and monitor live deliveries.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={() => navigate("/buyers")} className="agri-btn-primary">
                <ClipboardList className="h-4 w-4" /> My Procurement Requests
              </button>
              <button onClick={() => navigate("/market-matching")} className="agri-btn-warning">
                <Handshake className="h-4 w-4" /> Available Produce & Matches
              </button>
              <button onClick={onRefresh} className="agri-btn-secondary">
                <RefreshCw className="h-4 w-4" /> Refresh
              </button>
            </div>
          </div>
          <div className="relative h-48 w-full md:h-full">
            <img
              src="/images/farm-harvest.jpg"
              alt="Fresh agricultural produce supply"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Buyer Role-Specific KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="My Active Procurement Requests"
          value={formatNumber(kpis.my_active_requests)}
          subtitle={`${formatNumber(kpis.my_requested_kg)} kg total requested volume`}
          icon={ClipboardList}
          tone="orange"
          onClick={() => navigate("/buyers")}
        />
        <StatCard
          title="Available Produce"
          value={`${formatNumber(kpis.available_produce_kg)} kg`}
          subtitle={`${kpis.available_lots_count} regional lot(s) ready for sourcing`}
          icon={Package}
          tone="deep"
          onClick={() => navigate("/market-matching")}
        />
        <StatCard
          title="My Confirmed Matches"
          value={formatNumber(kpis.my_confirmed_matches)}
          subtitle="Accepted produce allocations"
          icon={CheckCircle2}
          tone="green"
          onClick={() => navigate("/market-matching")}
        />
        <StatCard
          title="My Pending Orders"
          value={formatNumber(kpis.my_pending_orders)}
          subtitle="Matches awaiting confirmation or dispatch"
          icon={Clock}
          tone="orange"
          onClick={() => navigate("/market-matching")}
        />
        <StatCard
          title="My Active Deliveries"
          value={formatNumber(kpis.my_active_deliveries)}
          subtitle={`${kpis.my_completed_deliveries} completed delivery record(s)`}
          icon={Truck}
          tone="deep"
          onClick={() => navigate("/logistics")}
        />
        <StatCard
          title="Completed Deliveries"
          value={formatNumber(kpis.my_completed_deliveries)}
          subtitle="Fulfilled buyer dispatches"
          icon={Store}
          tone="green"
          onClick={() => navigate("/logistics")}
        />
      </div>

      {/* Buyer Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            Available Regional Produce by Crop (kg)
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Live supply available for procurement</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.crop_wise_available}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Bar dataKey="available_kg" name="Available (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="agri-card p-5">
          <h3 className="font-heading text-base font-semibold text-[#25332B]">
            My Procurement Requests vs. Matched Volume (kg)
          </h3>
          <p className="mb-4 text-xs text-[#66736B]">Fulfillment progress per requested crop</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.requests_vs_matched}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: "#66736B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="requested_kg" name="Requested (kg)" fill="#F29A38" radius={[6, 6, 0, 0]} />
                <Bar dataKey="matched_kg" name="Matched (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Buyer Detail Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">My Farmer Produce Matches</h3>
            <button onClick={() => navigate("/market-matching")} className="text-xs font-semibold text-[#2E7D4F] hover:underline">
              View All
            </button>
          </div>
          <div className="space-y-3">
            {my_matches.length === 0 ? (
              <p className="text-sm text-[#66736B]">No matches linked to your procurement requests yet.</p>
            ) : (
              my_matches.map((m) => (
                <div key={m.id} className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#174D35]">
                      {m.crop_name} — {m.farmer_name}
                    </span>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {formatNumber(m.matched_quantity_kg)} kg @ ₹{m.offered_price_per_kg}/kg • Score {m.match_score}
                  </p>
                  <p className="mt-0.5 text-xs text-[#2E7D4F]">
                    Est. Transport: {formatCurrency(m.estimated_transport_cost)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">My Active Deliveries</h3>
            <button onClick={() => navigate("/logistics")} className="text-xs font-semibold text-[#2E7D4F] hover:underline">
              Logistics
            </button>
          </div>
          <div className="space-y-3">
            {active_deliveries.length === 0 ? (
              <p className="text-sm text-[#66736B]">No active inbound deliveries assigned yet.</p>
            ) : (
              active_deliveries.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#174D35]">{d.assignment_code}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#25332B]">
                    {d.origin} → {d.destination} ({formatNumber(d.assigned_quantity_kg)} kg)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#66736B]">
                    Vehicle: {d.vehicle_code} • Est. Cost: {formatCurrency(d.estimated_cost)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <RecentActivityPanel title="My Recent Activities" activities={recent_activities} />
      </div>
    </div>
  );
}

function RecentActivityPanel({ title, activities, actionLabel, onAction }) {
  return (
    <div className="agri-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-heading text-base font-semibold text-[#25332B]">{title}</h3>
        {actionLabel && onAction && (
          <button
            onClick={onAction}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E7D4F] hover:underline"
          >
            {actionLabel} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="space-y-3">
        {activities.length === 0 ? (
          <p className="text-sm text-[#66736B]">No recent activity recorded for this account.</p>
        ) : (
          activities.slice(0, 5).map((act) => (
            <div key={act.id} className="flex items-start gap-3 border-b border-[#EEF3EF] pb-2.5 last:border-0">
              <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2E7D4F]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#25332B]">{act.action}</span>
                  <span className="text-[11px] text-[#66736B]">{formatDateTime(act.created_at)}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#66736B]" title={act.details}>
                  {act.details}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
