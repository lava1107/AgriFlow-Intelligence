import React, { useCallback, useEffect, useState } from "react";
import { Activity, AlertCircle, ShieldAlert, ThermometerSun } from "lucide-react";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatDate } from "../utils/formatters";

export default function QualitySpoilagePage() {
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [latestResult, setLatestResult] = useState(null);

  const [form, setForm] = useState({
    crop_name: "Tomatoes",
    harvest_date: new Date().toISOString().slice(0, 10),
    quantity_kg: "1000",
    storage_temp_c: "28",
    humidity_pct: "75",
    transport_delay_hours: "3",
    quality_condition: "Good",
    storage_condition: "Ambient Shed",
  });

  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getQualityAssessments();
      setAssessments(res);
      if (res.length > 0 && !latestResult) {
        setLatestResult(res[0]);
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

  const handleEvaluate = async (e) => {
    e.preventDefault();
    if (Number(form.quantity_kg) <= 0) {
      showToast("Quantity must be greater than 0.", "error");
      return;
    }
    setEvaluating(true);
    try {
      const res = await api.evaluateQuality({
        ...form,
        quantity_kg: Number(form.quantity_kg),
        storage_temp_c: Number(form.storage_temp_c),
        humidity_pct: Number(form.humidity_pct),
        transport_delay_hours: Number(form.transport_delay_hours),
        save_record: true,
      });
      setLatestResult(res);
      showToast(`Spoilage Risk Assessed: ${res.risk_category} (${res.risk_score}/100)`, res.risk_category === "High" ? "warning" : "success");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setEvaluating(false);
    }
  };

  const columns = [
    { key: "crop_name", label: "Crop", render: (r) => <span className="font-semibold text-[#174D35]">{r.crop_name}</span> },
    { key: "quantity_kg", label: "Qty (kg)" },
    { key: "env", label: "Storage Conditions", render: (r) => `${r.storage_temp_c}°C / ${r.humidity_pct}% RH • ${r.storage_condition}` },
    { key: "transport_delay_hours", label: "Delay (hrs)" },
    { key: "risk_score", label: "Risk Score", render: (r) => <span className="font-bold">{r.risk_score} / 100</span> },
    { key: "risk_category", label: "Risk Category", render: (r) => <StatusBadge status={r.risk_category} /> },
    { key: "handling_priority", label: "Priority", render: (r) => <StatusBadge status={r.handling_priority} /> },
    { key: "harvest_date", label: "Harvest Date", render: (r) => formatDate(r.harvest_date) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-bold text-[#174D35]">Quality & Spoilage Intelligence</h2>
        <p className="text-sm text-[#66736B]">
          Evaluate condition-based post-harvest spoilage risk and receive handling priority recommendations.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Input Calculator */}
        <form onSubmit={handleEvaluate} className="agri-card space-y-4 p-5 lg:col-span-2">
          <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-[#25332B]">
            <ThermometerSun className="h-4 w-4 text-[#2E7D4F]" /> Spoilage Risk Analyzer
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Crop Name</label>
              <select
                className="agri-input"
                value={form.crop_name}
                onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              >
                <option value="Tomatoes">Tomatoes</option>
                <option value="Spinach">Spinach</option>
                <option value="Bananas">Bananas</option>
                <option value="Mangoes">Mangoes</option>
                <option value="Okra">Okra</option>
                <option value="Onions">Onions</option>
                <option value="Potatoes">Potatoes</option>
                <option value="Turmeric">Turmeric</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Harvest Date</label>
              <input
                type="date"
                required
                className="agri-input"
                value={form.harvest_date}
                onChange={(e) => setForm({ ...form, harvest_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Quantity (kg)</label>
              <input
                type="number"
                required
                min="1"
                className="agri-input"
                value={form.quantity_kg}
                onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Storage Temp (°C)</label>
              <input
                type="number"
                step="0.5"
                required
                className="agri-input"
                value={form.storage_temp_c}
                onChange={(e) => setForm({ ...form, storage_temp_c: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Humidity (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                required
                className="agri-input"
                value={form.humidity_pct}
                onChange={(e) => setForm({ ...form, humidity_pct: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Transport Delay (hrs)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                className="agri-input"
                value={form.transport_delay_hours}
                onChange={(e) => setForm({ ...form, transport_delay_hours: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Quality Condition</label>
              <select
                className="agri-input"
                value={form.quality_condition}
                onChange={(e) => setForm({ ...form, quality_condition: e.target.value })}
              >
                <option value="Good">Good</option>
                <option value="Moderate">Moderate</option>
                <option value="Bruised">Bruised</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Storage Condition</label>
              <select
                className="agri-input"
                value={form.storage_condition}
                onChange={(e) => setForm({ ...form, storage_condition: e.target.value })}
              >
                <option value="Cold Storage">Cold Storage</option>
                <option value="Ventilated Crate">Ventilated Crate</option>
                <option value="Ambient Shed">Ambient Shed</option>
                <option value="Open Sun">Open Sun</option>
              </select>
            </div>
          </div>

          <button type="submit" disabled={evaluating} className="agri-btn-primary w-full">
            <Activity className="h-4 w-4" />
            {evaluating ? "Analyzing Risk..." : "Analyze Spoilage Risk"}
          </button>
        </form>

        {/* Latest Assessment Card */}
        <div className="agri-card flex flex-col justify-between p-6 lg:col-span-3">
          {latestResult ? (
            <>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#66736B]">
                      Assessment Result — {latestResult.crop_name}
                    </span>
                    <div className="mt-1 flex items-center gap-3">
                      <span className="font-heading text-4xl font-bold text-[#174D35]">
                        {latestResult.risk_score}
                        <span className="text-lg font-normal text-[#66736B]">/100</span>
                      </span>
                      <StatusBadge status={latestResult.risk_category} label={`${latestResult.risk_category} Risk`} />
                      <StatusBadge status={latestResult.handling_priority} label={`${latestResult.handling_priority} Priority`} />
                    </div>
                  </div>
                </div>

                {/* Risk Progress Bar */}
                <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#EEF3EF]">
                  <div
                    className={`h-full transition-all ${
                      latestResult.risk_category === "High"
                        ? "bg-[#D9534F]"
                        : latestResult.risk_category === "Medium"
                        ? "bg-[#F29A38]"
                        : "bg-[#2E7D4F]"
                    }`}
                    style={{ width: `${Math.min(100, latestResult.risk_score)}%` }}
                  />
                </div>

                <div className="mt-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#66736B]">
                    Main Factors Affecting Risk
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {(latestResult.factors || []).map((f, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-[#25332B]">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F29A38]" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 rounded-xl border border-[#2E7D4F]/25 bg-[#E8F3E9]/65 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#174D35]">Suggested Next Action</p>
                  <p className="mt-1 text-sm font-medium text-[#25332B]">{latestResult.suggested_action}</p>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#FFF2C6]/65 px-3.5 py-2.5 text-xs text-[#704400]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{latestResult.model_layer_note}</span>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#66736B]">Submit conditions on the left to compute spoilage risk.</p>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}
      {loading ? (
        <LoadingState message="Loading assessment logs..." />
      ) : (
        <div>
          <h3 className="mb-3 font-heading text-base font-semibold text-[#174D35]">
            Recorded Quality & Spoilage Assessments
          </h3>
          <DataTable
            columns={columns}
            rows={assessments}
            searchableFields={["crop_name", "risk_category", "storage_condition"]}
            searchPlaceholder="Filter assessments by crop or risk..."
          />
        </div>
      )}
    </div>
  );
}
