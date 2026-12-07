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
import { formatDateTime, formatNumber } from "../utils/formatters";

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

  if (loading) return <LoadingState message="Aggregating supply-chain metrics from backend..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;
  if (!data) return null;

  const { kpis, charts, high_priority_alerts, ai_recommendations, recent_activities, database_backend } = data;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="agri-card overflow-hidden">
        <div className="grid items-center gap-6 md:grid-cols-3">
          <div className="p-6 md:col-span-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3E9] px-3 py-1 text-xs font-semibold text-[#174D35]">
              <span>Live Supply-Chain Intelligence</span>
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
              <button onClick={loadData} className="agri-btn-secondary">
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

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Registered Farmers"
          value={formatNumber(kpis.total_farmers)}
          subtitle="Active Tamil Nadu farm network"
          icon={Users}
          tone="green"
        />
        <StatCard
          title="Available Produce"
          value={`${formatNumber(kpis.total_available_produce_kg)} kg`}
          subtitle="Ready or buffered in storage"
          icon={Package}
          tone="deep"
        />
        <StatCard
          title="Expected Harvest"
          value={`${formatNumber(kpis.expected_harvest_kg)} kg`}
          subtitle="Upcoming scheduled crop yields"
          icon={Sprout}
          tone="green"
        />
        <StatCard
          title="Active Buyer Requests"
          value={formatNumber(kpis.active_buyer_requests)}
          subtitle="Open or matched commercial bids"
          icon={Store}
          tone="orange"
        />
        <StatCard
          title="High Spoilage Risk"
          value={`${formatNumber(kpis.high_spoilage_risk_kg)} kg`}
          subtitle={`${kpis.high_spoilage_lots} lot(s) needing urgent action`}
          icon={AlertTriangle}
          tone="peach"
        />
        <StatCard
          title="Available Storage"
          value={`${formatNumber(kpis.available_storage_kg)} kg`}
          subtitle={`Out of ${formatNumber(kpis.total_storage_kg)} kg capacity`}
          icon={Warehouse}
          tone="green"
        />
        <StatCard
          title="Active Vehicles"
          value={`${kpis.active_vehicles} / ${kpis.total_vehicles}`}
          subtitle="Available or assigned fleet"
          icon={Truck}
          tone="deep"
        />
        <StatCard
          title="Completed Deliveries"
          value={formatNumber(kpis.completed_deliveries)}
          subtitle={`${kpis.total_deliveries} total logged dispatches`}
          icon={CheckCircle2}
          tone="green"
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

      {/* Bottom Grid: Alerts, AI Recommendations, Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* High-Priority Alerts */}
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

        {/* AI Recommendations */}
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

        {/* Recent Activities */}
        <div className="agri-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#25332B]">Recent Activities</h3>
            <button
              onClick={() => navigate("/activity-logs")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E7D4F] hover:underline"
            >
              Audit log <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {recent_activities.slice(0, 5).map((act) => (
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
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
