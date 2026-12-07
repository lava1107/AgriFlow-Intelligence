import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Plus, Sprout, TrendingUp } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatDate, formatNumber } from "../utils/formatters";

export default function HarvestIntelligencePage() {
  const [intel, setIntel] = useState(null);
  const [farmers, setFarmers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    farmer_id: "",
    crop_name: "Tomatoes",
    crop_type: "Vegetable",
    variety: "PKM-1",
    location: "Madurai",
    planted_area_acres: "2.0",
    expected_harvest_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    estimated_harvest_qty_kg: "1000",
    current_available_qty_kg: "250",
    status: "growing",
  });

  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [intelRes, farmersRes] = await Promise.all([
        api.getHarvestIntelligence(),
        api.getFarmers(),
      ]);
      setIntel(intelRes);
      setFarmers(farmersRes);
      if (farmersRes.length > 0 && !form.farmer_id) {
        setForm((prev) => ({ ...prev, farmer_id: String(farmersRes[0].id) }));
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.farmer_id || Number(form.estimated_harvest_qty_kg) < 0) {
      showToast("Select a farmer and enter valid quantities.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await api.createCrop({
        ...form,
        farmer_id: Number(form.farmer_id),
        planted_area_acres: Number(form.planted_area_acres),
        estimated_harvest_qty_kg: Number(form.estimated_harvest_qty_kg),
        current_available_qty_kg: Number(form.current_available_qty_kg),
      });
      showToast(`Registered ${form.crop_name} harvest forecast.`, "success");
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState message="Running harvest supply & demand intelligence..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;
  if (!intel) return null;

  const summaryCols = [
    { key: "crop_name", label: "Crop", render: (r) => <span className="font-semibold text-[#174D35]">{r.crop_name}</span> },
    { key: "expected_harvest_kg", label: "Expected Harvest", render: (r) => `${formatNumber(r.expected_harvest_kg)} kg` },
    { key: "current_available_kg", label: "Available Now", render: (r) => `${formatNumber(r.current_available_kg)} kg` },
    { key: "buyer_demand_kg", label: "Buyer Demand", render: (r) => `${formatNumber(r.buyer_demand_kg)} kg` },
    {
      key: "imbalance_kg",
      label: "Net Gap",
      render: (r) => (
        <span className={`font-semibold ${r.imbalance_kg < 0 ? "text-[#A83226]" : "text-[#2E7D4F]"}`}>
          {r.imbalance_kg > 0 ? "+" : ""}
          {formatNumber(r.imbalance_kg)} kg
        </span>
      ),
    },
    { key: "status", label: "Balance Status", render: (r) => <StatusBadge status={r.status} /> },
    {
      key: "forecast",
      label: "Baseline Forecast (Illustrative)",
      render: (r) => (
        <div className="text-xs">
          <span className="font-semibold">{formatNumber(r.forecast?.predicted_lot_kg)} kg/lot</span>
          <span className="block text-[#66736B]">
            {r.forecast?.confidence ? `Confidence: ${(r.forecast.confidence * 100).toFixed(0)}%` : "Baseline Sum"}
          </span>
        </div>
      ),
    },
  ];

  const timelineCols = [
    { key: "crop_name", label: "Crop", render: (r) => <span className="font-semibold">{r.crop_name}</span> },
    { key: "farmer_name", label: "Farmer" },
    { key: "location", label: "Location" },
    { key: "expected_harvest_date", label: "Expected Date", render: (r) => formatDate(r.expected_harvest_date) },
    { key: "estimated_harvest_qty_kg", label: "Est. Harvest", render: (r) => `${formatNumber(r.estimated_harvest_qty_kg)} kg` },
    { key: "current_available_qty_kg", label: "Available", render: (r) => `${formatNumber(r.current_available_qty_kg)} kg` },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">Harvest Intelligence Engine</h2>
          <p className="text-sm text-[#66736B]">
            Forecast expected supply, detect demand-supply imbalances, and monitor upcoming harvests.
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className="agri-btn-primary">
          <Plus className="h-4 w-4" /> Register Crop Harvest
        </button>
      </div>

      {/* Transparency Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#F29A38]/35 bg-[#FFF2C6]/65 px-4 py-3 text-xs text-[#704400]">
        <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>Prototype Forecast Note:</strong> {intel.disclaimer}
        </span>
      </div>

      {/* Surplus / Shortage Alerts */}
      {intel.alerts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {intel.alerts.map((al, i) => (
            <div key={i} className="flex items-start gap-3 rounded-2xl border border-[#E06452]/25 bg-[#FCE8DC]/55 p-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#A83226]" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#A83226]">{al.alert_type}</p>
                <p className="mt-0.5 text-sm font-medium text-[#25332B]">{al.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Forecast Chart */}
      <div className="agri-card p-5">
        <h3 className="font-heading text-base font-semibold text-[#25332B]">
          Crop-wise Supply Forecast vs. Active Buyer Demand
        </h3>
        <p className="mb-4 text-xs text-[#66736B]">Expected Harvest + Current Inventory compared to open buyer bids</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={intel.crop_summaries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF3EF" />
              <XAxis dataKey="crop_name" tick={{ fontSize: 12, fill: "#66736B" }} />
              <YAxis tick={{ fontSize: 12, fill: "#66736B" }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="total_supply_kg" name="Total Supply (kg)" fill="#2E7D4F" radius={[6, 6, 0, 0]} />
              <Bar dataKey="buyer_demand_kg" name="Buyer Demand (kg)" fill="#F29A38" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Crop Summaries Table */}
      <div>
        <h3 className="mb-3 font-heading text-base font-semibold text-[#174D35]">
          Crop Supply-Demand Intelligence Matrix
        </h3>
        <DataTable
          columns={summaryCols}
          rows={intel.crop_summaries}
          searchableFields={["crop_name", "status"]}
          searchPlaceholder="Filter crop forecasts..."
        />
      </div>

      {/* Upcoming Harvests Timeline */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
          <Sprout className="h-4 w-4" /> Expected Harvest Timeline
        </h3>
        <DataTable
          columns={timelineCols}
          rows={intel.upcoming_harvests}
          searchableFields={["crop_name", "farmer_name", "location"]}
          searchPlaceholder="Search upcoming harvests..."
        />
      </div>

      <Modal open={modalOpen} title="Register Crop & Expected Harvest" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Farmer *</label>
              <select
                required
                className="agri-input"
                value={form.farmer_id}
                onChange={(e) => setForm({ ...form, farmer_id: e.target.value })}
              >
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.district})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Crop Name *</label>
              <input
                required
                className="agri-input"
                value={form.crop_name}
                onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Crop Type *</label>
              <select
                className="agri-input"
                value={form.crop_type}
                onChange={(e) => setForm({ ...form, crop_type: e.target.value })}
              >
                <option value="Vegetable">Vegetable</option>
                <option value="Fruit">Fruit</option>
                <option value="Spice">Spice</option>
                <option value="Grain">Grain</option>
                <option value="Pulse">Pulse</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Crop Location *</label>
              <input
                required
                className="agri-input"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Expected Harvest Date *</label>
              <input
                required
                type="date"
                className="agri-input"
                value={form.expected_harvest_date}
                onChange={(e) => setForm({ ...form, expected_harvest_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Estimated Harvest Qty (kg) *</label>
              <input
                required
                type="number"
                min="1"
                className="agri-input"
                value={form.estimated_harvest_qty_kg}
                onChange={(e) => setForm({ ...form, estimated_harvest_qty_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Current Available Qty (kg)</label>
              <input
                type="number"
                min="0"
                className="agri-input"
                value={form.current_available_qty_kg}
                onChange={(e) => setForm({ ...form, current_available_qty_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Planted Area (acres)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                className="agri-input"
                value={form.planted_area_acres}
                onChange={(e) => setForm({ ...form, planted_area_acres: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="agri-btn-primary">
              {submitting ? "Registering..." : "Save Crop Forecast"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
