import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  Check,
  CheckCircle2,
  Handshake,
  Info,
  Play,
  RotateCcw,
  ShieldAlert,
  Sprout,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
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
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency, formatDate, formatNumber } from "../utils/formatters";

const STAGES = [
  { id: 1, short: "1. Farmer Lot", title: "Farmer Registers 1,000 kg Tomatoes" },
  { id: 2, short: "2. Spoilage Risk", title: "Quality & Spoilage-Risk Assessment" },
  { id: 3, short: "3. Buyer Match", title: "Buyer Matching & Net Return Comparison" },
  { id: 4, short: "4. Logistics & Storage", title: "Recommended Logistics & Storage Plan" },
  { id: 5, short: "5. AI Decision", title: "AI Decision Center & Human Approval" },
  { id: 6, short: "6. Buyer Cancel", title: "Disruption 1: Buyer Cancellation Adaptation" },
  { id: 7, short: "7. Vehicle & Summary", title: "Disruption 2: Vehicle Reassignment & Plan Summary" },
];

export default function JudgeDemoPage() {
  const [stage, setStage] = useState(1);
  const [demoData, setDemoData] = useState(null);
  const [buyerCancelData, setBuyerCancelData] = useState(null);
  const [vehicleDisruptData, setVehicleDisruptData] = useState(null);
  const [approvalStatus, setApprovalStatus] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const location = useLocation();
  const { showToast } = useToast();
  const initNonceRef = useRef(null);

  const initOrResetDemo = useCallback(async (preloaded = null) => {
    setLoading(!preloaded);
    setBusy(true);
    setError("");
    try {
      const res = preloaded || (await api.runTomatoDemo());
      setDemoData(res);
      setBuyerCancelData(null);
      setVehicleDisruptData(null);
      setApprovalStatus(res.recommendation?.approval_status || "pending");
      setStage(1);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const nonce = location.state?.demoNonce || "initial";
    if (initNonceRef.current === nonce) return;
    initNonceRef.current = nonce;
    if (location.state?.demoState) {
      initOrResetDemo(location.state.demoState);
    } else {
      initOrResetDemo(null);
    }
  }, [location.state?.demoNonce, location.state?.demoState, initOrResetDemo]);

  const handleApprove = async (status) => {
    if (!demoData?.recommendation?.id) return;
    setBusy(true);
    try {
      const updated = await api.approveDecision(demoData.recommendation.id, {
        status,
        approved_by: "Hackathon Judge",
      });
      setApprovalStatus(updated.approval_status);
      showToast(`Original plan ${status} by human reviewer.`, status === "approved" ? "success" : "warning");
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateBuyerCancel = async () => {
    setBusy(true);
    try {
      const res = await api.simulateDemoBuyerCancellation();
      setBuyerCancelData(res);
      showToast("Simulated buyer cancellation: AI re-ranked remaining buyers!", "warning");
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateVehicleUnavail = async () => {
    setBusy(true);
    try {
      const res = await api.simulateDemoVehicleUnavailability();
      setVehicleDisruptData(res);
      showToast(`Vehicle disruption recovered: reassigned to ${res.new_vehicle?.vehicle_number}.`, "warning");
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState message="Preparing 1,000 kg Madurai Tomato Judge Demo..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => initOrResetDemo(null)} />;
  if (!demoData) return null;

  const { farmer, inventory, quality_assessment, buyer_matches, logistics_preview, storage_recommendations, recommendation } = demoData;
  const origTopMatch = buyer_matches?.[0];
  const origVehicle = logistics_preview?.recommended;
  const topStorage = storage_recommendations?.[0];

  const matchChartData = (buyer_matches || []).map((m) => ({
    name: m.buyer_name.split(" ").slice(0, 2).join(" "),
    gross: Math.round(m.offered_price_per_kg * m.matched_qty_kg),
    costs: Math.round(m.estimated_transport_cost + m.other_costs),
    net_return: Math.round(m.estimated_net_return),
  }));

  const updatedMatchChartData = (buyerCancelData?.updated_matches || []).map((m) => ({
    name: m.buyer_name.split(" ").slice(0, 2).join(" "),
    net_return: Math.round(m.estimated_net_return),
    transport_cost: Math.round(m.estimated_transport_cost),
  }));

  const adaptiveBuyer = buyerCancelData?.updated_matches?.[0] || origTopMatch;
  const adaptiveVehicle = vehicleDisruptData?.new_vehicle || buyerCancelData?.recommended_vehicle || origVehicle;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="agri-card border-[#2E7D4F]/30 bg-gradient-to-r from-[#E8F3E9]/80 via-[#FFFDF8] to-[#FFF2C6]/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#174D35] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                Guided Judge Demo Mode (3–5 Min)
              </span>
              <span className="rounded-full bg-[#FFF2C6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5300]">
                Live Backend Data • Simulated Transit & Telemetry
              </span>
            </div>
            <h2 className="mt-2 font-heading text-xl font-bold text-[#174D35] sm:text-2xl">
              {demoData.scenario_title}
            </h2>
          </div>
          <button
            onClick={() => initOrResetDemo(null)}
            disabled={busy}
            className="agri-btn-secondary text-xs"
          >
            <RotateCcw className="h-4 w-4" /> Reset Demo Scenario
          </button>
        </div>

        {/* 7-Stage Progress Stepper */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {STAGES.map((s) => {
            const active = stage === s.id;
            const done = stage > s.id;
            return (
              <button
                key={s.id}
                onClick={() => setStage(s.id)}
                className={`rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition ${
                  active
                    ? "border-[#2E7D4F] bg-[#2E7D4F] text-white shadow-sm"
                    : done
                    ? "border-[#2E7D4F]/30 bg-[#E8F3E9] text-[#174D35]"
                    : "border-[#E5ECE6] bg-white text-[#66736B] hover:bg-[#F3F8F4]"
                }`}
              >
                <span className="block truncate font-semibold">{s.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Content Card */}
      <div className="agri-card p-6 transition-all duration-200">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3EF] pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#2E7D4F]">
              Stage {stage} of {STAGES.length}
            </span>
            <h3 className="font-heading text-xl font-bold text-[#25332B]">
              {STAGES[stage - 1].title}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setStage((s) => Math.max(1, s - 1))}
              disabled={stage === 1}
              className="agri-btn-secondary text-xs"
            >
              <ArrowLeft className="h-4 w-4" /> Previous
            </button>
            <button
              onClick={() => setStage((s) => Math.min(STAGES.length, s + 1))}
              disabled={stage === STAGES.length}
              className="agri-btn-primary text-xs"
            >
              Next Stage <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* STAGE 1: Farmer Registers 1,000 kg Tomatoes */}
        {stage === 1 && (
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="rounded-xl bg-[#FAFDFB] border border-[#E5ECE6] p-4">
                  <span className="text-xs text-[#66736B]">Farmer</span>
                  <p className="mt-1 font-heading text-base font-bold text-[#174D35]">{farmer.name}</p>
                  <p className="text-xs text-[#66736B]">{farmer.farmer_code} • {farmer.location}</p>
                </div>
                <div className="rounded-xl bg-[#E8F3E9]/65 border border-[#2E7D4F]/20 p-4">
                  <span className="text-xs text-[#66736B]">Registered Lot</span>
                  <p className="mt-1 font-heading text-base font-bold text-[#174D35]">
                    {formatNumber(inventory.available_qty_kg)} kg {inventory.crop_name}
                  </p>
                  <p className="text-xs text-[#2E7D4F]">{inventory.lot_code} • {inventory.quality_grade}</p>
                </div>
                <div className="rounded-xl bg-[#FFF2C6]/65 border border-[#F29A38]/30 p-4">
                  <span className="text-xs text-[#66736B]">Storage Environment</span>
                  <p className="mt-1 font-heading text-base font-bold text-[#8A5300]">
                    {inventory.storage_temp_c}°C • {inventory.humidity_pct}% RH
                  </p>
                  <p className="text-xs text-[#8A5300]">{inventory.storage_condition}</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5ECE6] bg-[#FFFDF8] p-4 text-sm text-[#25332B]">
                <p className="flex items-center gap-2 font-semibold text-[#174D35]">
                  <Sprout className="h-4 w-4" /> Why This Matters
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#66736B]">
                  Ravi harvested <strong>1,000 kg of Grade A Tomatoes</strong> today ({formatDate(inventory.harvest_date)}) in Madurai.
                  Without rapid coordination, ambient shed storage at <strong>28°C and 75% humidity</strong> causes rapid quality loss
                  before buyers can be compared and transport arranged.
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#E5ECE6]">
              <img
                src="/images/farm-harvest.jpg"
                alt="Madurai farm tomato harvest"
                className="h-56 w-full object-cover"
              />
              <div className="bg-[#FAFDFB] px-4 py-2.5 text-xs text-[#66736B]">
                Harvested lot: {inventory.lot_code} • Madurai, Tamil Nadu
              </div>
            </div>
          </div>
        )}

        {/* STAGE 2: Quality & Spoilage Assessment */}
        {stage === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-[#E06452]/30 bg-[#FCE8DC]/45 p-5">
                <span className="text-xs font-bold uppercase tracking-wide text-[#A83226]">
                  Estimated Spoilage Risk
                </span>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-heading text-4xl font-bold text-[#A83226]">
                    {quality_assessment.risk_score}
                  </span>
                  <span className="text-sm text-[#66736B]">/ 100</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <StatusBadge status={quality_assessment.risk_category} label={`${quality_assessment.risk_category} Risk`} />
                  <StatusBadge status={quality_assessment.handling_priority} label={`${quality_assessment.handling_priority} Priority`} />
                </div>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full bg-[#D9534F]"
                    style={{ width: `${Math.min(100, quality_assessment.risk_score)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-3 lg:col-span-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[#66736B]">
                  Why This Risk Score Was Generated
                </p>
                <ul className="space-y-2">
                  {(quality_assessment.factors || []).map((factor, i) => (
                    <li key={i} className="flex items-start gap-2 rounded-xl border border-[#EEF3EF] bg-[#FAFDFB] px-3.5 py-2.5 text-sm">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F29A38]" />
                      <span>{factor}</span>
                    </li>
                  ))}
                </ul>
                <div className="rounded-xl border border-[#2E7D4F]/25 bg-[#E8F3E9]/65 p-3.5 text-xs text-[#174D35]">
                  <strong>Suggested Action:</strong> {quality_assessment.suggested_action}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-[#FFF2C6]/65 px-4 py-2.5 text-xs text-[#704400]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{quality_assessment.model_layer_note}</span>
            </div>
          </div>
        )}

        {/* STAGE 3: Buyer Matching & Net Return Comparison */}
        {stage === 3 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#EEF3EF] bg-[#FAFDFB] p-4">
                <h4 className="mb-1 font-heading text-sm font-semibold text-[#174D35]">
                  Buyer Net Return Comparison (₹) — Simulated Transit Costs
                </h4>
                <p className="mb-3 text-xs text-[#66736B]">
                  Net Return = (Offered Price × Qty) − Est. Transport Cost − Handling Costs
                </p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={matchChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE6" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#66736B" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#66736B" }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="net_return" name="Est. Net Return (₹)" fill="#2E7D4F" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="costs" name="Transport + Handling (₹)" fill="#F29A38" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2.5">
                {buyer_matches.map((m, idx) => (
                  <div
                    key={m.buyer_request_id}
                    className={`rounded-xl border p-3.5 ${
                      idx === 0 ? "border-[#2E7D4F] bg-[#E8F3E9]/45" : "border-[#E5ECE6] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#174D35] px-2 py-0.5 text-[11px] font-bold text-white">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-sm text-[#25332B]">{m.buyer_name}</span>
                      </div>
                      <span className="font-heading text-base font-bold text-[#174D35]">
                        {formatCurrency(m.estimated_net_return)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#66736B]">
                      {m.buyer_location} ({m.estimated_distance_km} km) • Bid: ₹{m.offered_price_per_kg}/kg •
                      Transport: −{formatCurrency(m.estimated_transport_cost)} • Score: <strong>{m.match_score}/100</strong>
                    </p>
                  </div>
                ))}
                <div className="rounded-xl bg-[#FFF2C6]/65 px-3.5 py-2.5 text-xs text-[#704400]">
                  <strong>Why Highest Bid Isn&apos;t Picked Blindly:</strong> Chennai offers ₹36/kg, but 462 km long-haul
                  adds heavy freight cost and spoilage exposure for 28°C tomatoes. {origTopMatch?.buyer_name} delivers
                  the highest risk-adjusted net return ({formatCurrency(origTopMatch?.estimated_net_return)}).
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 4: Recommended Logistics & Storage Plan */}
        {stage === 4 && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E5ECE6] bg-[#FAFDFB] p-5">
              <div className="flex items-center gap-2 text-[#174D35]">
                <Truck className="h-5 w-5" />
                <h4 className="font-heading text-base font-bold">Recommended Transport Plan (Simulated Route)</h4>
              </div>
              {origVehicle ? (
                <div className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between border-b border-[#EEF3EF] pb-2">
                    <span className="text-[#66736B]">Selected Vehicle</span>
                    <span className="font-semibold">{origVehicle.vehicle_type} ({origVehicle.vehicle_number})</span>
                  </div>
                  <div className="flex justify-between border-b border-[#EEF3EF] pb-2">
                    <span className="text-[#66736B]">Capacity & Station</span>
                    <span className="font-semibold">{formatNumber(origVehicle.capacity_kg)} kg • {origVehicle.current_location}</span>
                  </div>
                  <div className="flex justify-between border-b border-[#EEF3EF] pb-2">
                    <span className="text-[#66736B]">Route Sequence</span>
                    <span className="font-semibold text-[#174D35]">{origVehicle.route_sequence}</span>
                  </div>
                  <div className="flex justify-between border-b border-[#EEF3EF] pb-2">
                    <span className="text-[#66736B]">Est. Distance & Cost</span>
                    <span className="font-semibold">{origVehicle.delivery_distance_km} km • {formatCurrency(origVehicle.estimated_cost)}</span>
                  </div>
                  <p className="pt-1 text-xs text-[#66736B]">{logistics_preview?.explanation}</p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[#66736B]">No available vehicle found.</p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E5ECE6] bg-[#FAFDFB] overflow-hidden">
              <img
                src="/images/cold-storage.jpg"
                alt="Cold Storage Hub"
                className="h-36 w-full object-cover"
              />
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[#174D35]">
                    <Warehouse className="h-5 w-5" />
                    <h4 className="font-heading text-base font-bold">Recommended Storage Backup</h4>
                  </div>
                  {topStorage && <StatusBadge status="Optimal" label={`Score ${topStorage.suitability_score}/100`} />}
                </div>
                {topStorage && (
                  <div className="mt-3 space-y-1.5 text-sm">
                    <p className="font-semibold text-[#25332B]">
                      {topStorage.name} ({topStorage.location})
                    </p>
                    <p className="text-xs text-[#66736B]">
                      {topStorage.storage_type} • {topStorage.temp_range_c}, {topStorage.humidity_range_pct} RH •{" "}
                      {formatNumber(topStorage.available_capacity_kg)} kg free
                    </p>
                    <p className="text-xs text-[#2E7D4F]">{topStorage.reasons?.join(" • ")}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STAGE 5: AI Decision Center & Human Approval */}
        {stage === 5 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-5 w-5 text-[#2E7D4F]" />
                <span className="font-heading text-base font-bold text-[#174D35]">
                  {recommendation.recommendation_code}
                </span>
                <StatusBadge status={recommendation.priority} label={`${recommendation.priority} Priority`} />
                <StatusBadge status={approvalStatus} />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleApprove("approved")}
                  disabled={busy || approvalStatus === "approved"}
                  className="agri-btn-primary text-xs"
                >
                  <Check className="h-4 w-4" /> Approve Plan
                </button>
                <button
                  onClick={() => handleApprove("rejected")}
                  disabled={busy || approvalStatus === "rejected"}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E06452]/40 bg-[#FCE8DC] px-3 py-2 text-xs font-medium text-[#A83226]"
                >
                  <X className="h-4 w-4" /> Reject
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-[#EEF3EF] bg-[#FAFDFB] p-4 text-sm">
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#66736B]">Current Situation</p>
                  <p className="mt-0.5">{recommendation.situation_summary}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#A83226]">Detected Issue</p>
                  <p className="mt-0.5 font-medium">{recommendation.detected_issue}</p>
                </div>
              </div>
              <div className="space-y-3 rounded-xl border border-[#2E7D4F]/25 bg-[#E8F3E9]/55 p-4 text-sm">
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#174D35]">Recommended Action</p>
                  <p className="mt-0.5 font-semibold text-[#174D35]">{recommendation.recommended_action}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#2E7D4F]">Expected Benefit</p>
                  <p className="mt-0.5 text-xs font-medium text-[#2E7D4F]">{recommendation.expected_benefit}</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5ECE6] bg-white p-4 text-xs leading-relaxed text-[#25332B]">
              <strong>Explainable AI Reasoning:</strong> {recommendation.reasoning}
            </div>
          </div>
        )}

        {/* STAGE 6: Disruption 1 — Buyer Cancellation */}
        {stage === 6 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#F29A38]/40 bg-[#FFF2C6]/60 p-4">
              <div>
                <p className="text-sm font-bold text-[#704400]">
                  Simulated Disruption Event: Top Buyer Cancels Order
                </p>
                <p className="text-xs text-[#8A5300]">
                  Trigger a buyer cancellation to watch AgriFlow re-evaluate remaining open buyers and recalculate net returns.
                </p>
              </div>
              <button
                onClick={handleSimulateBuyerCancel}
                disabled={busy || Boolean(buyerCancelData)}
                className="agri-btn-warning text-xs"
              >
                <AlertOctagon className="h-4 w-4" />
                {buyerCancelData ? "Buyer Cancellation Simulated" : "Simulate Buyer Cancellation"}
              </button>
            </div>

            {buyerCancelData ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#E06452]/30 bg-[#FCE8DC]/60 p-4">
                    <span className="text-[11px] font-bold uppercase text-[#A83226]">Cancelled Buyer</span>
                    <p className="mt-1 font-semibold text-[#25332B]">
                      {buyerCancelData.previous_buyer.buyer_name} ({buyerCancelData.previous_buyer.location})
                    </p>
                    <p className="text-xs text-[#66736B]">
                      Previous Est. Net Return: {formatCurrency(buyerCancelData.previous_buyer.net_return)}
                    </p>
                  </div>

                  {buyerCancelData.updated_matches?.[0] && (
                    <div className="rounded-xl border border-[#2E7D4F] bg-[#E8F3E9]/65 p-4">
                      <span className="text-[11px] font-bold uppercase text-[#174D35]">
                        New Recommended Alternative Buyer
                      </span>
                      <p className="mt-1 font-heading text-base font-bold text-[#174D35]">
                        {buyerCancelData.updated_matches[0].buyer_name} ({buyerCancelData.updated_matches[0].buyer_location})
                      </p>
                      <p className="text-xs text-[#25332B]">
                        Updated Net Return: <strong>{formatCurrency(buyerCancelData.updated_matches[0].estimated_net_return)}</strong> •
                        Offered ₹{buyerCancelData.updated_matches[0].offered_price_per_kg}/kg •{" "}
                        {buyerCancelData.updated_matches[0].estimated_distance_km} km
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#E5ECE6] bg-white p-4 text-xs leading-relaxed text-[#25332B]">
                    <strong>Why This Alternative Was Selected:</strong> {buyerCancelData.change_explanation}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#EEF3EF] bg-[#FAFDFB] p-4">
                  <h4 className="mb-3 font-heading text-sm font-semibold text-[#174D35]">
                    Remaining Open Buyers — Updated Net Returns (₹)
                  </h4>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={updatedMatchChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE6" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#66736B" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#66736B" }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="net_return" name="Est. Net Return (₹)" fill="#2E7D4F" radius={[5, 5, 0, 0]} />
                        <Bar dataKey="transport_cost" name="Est. Transport (₹)" fill="#F29A38" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D4E0D7] p-8 text-center text-sm text-[#66736B]">
                Click <strong>Simulate Buyer Cancellation</strong> above to execute live adaptive re-matching.
              </div>
            )}
          </div>
        )}

        {/* STAGE 7: Disruption 2 — Vehicle Unavailability & Original vs Adaptive Summary */}
        {stage === 7 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E06452]/30 bg-[#FCE8DC]/55 p-4">
              <div>
                <p className="text-sm font-bold text-[#A83226]">
                  Simulated Disruption Event: Assigned Vehicle Becomes Unavailable
                </p>
                <p className="text-xs text-[#66736B]">
                  Detects breakdown on the active carrier, selects the best available capacity-matched vehicle, and recalculates route cost.
                </p>
              </div>
              <button
                onClick={handleSimulateVehicleUnavail}
                disabled={busy || Boolean(vehicleDisruptData)}
                className="agri-btn-warning text-xs"
              >
                <Truck className="h-4 w-4" />
                {vehicleDisruptData ? "Vehicle Reassigned" : "Simulate Vehicle Unavailability"}
              </button>
            </div>

            {vehicleDisruptData && (
              <div className="rounded-2xl border border-[#2E7D4F]/30 bg-[#E8F3E9]/55 p-4 text-sm">
                <p className="flex items-center gap-2 font-bold text-[#174D35]">
                  <CheckCircle2 className="h-4 w-4" /> Updated Logistics Recommendation ({vehicleDisruptData.assignment_code})
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#25332B]">{vehicleDisruptData.explanation}</p>
              </div>
            )}

            {/* Final Comparison Table: Original Plan vs. Adaptive Plan */}
            <div>
              <h4 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-[#174D35]">
                <Handshake className="h-4 w-4" /> Original Plan vs. Adaptive Plan Summary (1,000 kg Tomatoes)
              </h4>
              <div className="overflow-x-auto rounded-2xl border border-[#E5ECE6]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F6FAF7] text-xs uppercase text-[#66736B]">
                    <tr>
                      <th className="px-5 py-3">Dimension</th>
                      <th className="px-5 py-3">Original Plan (Initial)</th>
                      <th className="px-5 py-3">Adaptive Plan (Post-Disruptions)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3EF] bg-white">
                    <tr>
                      <td className="px-5 py-3 font-semibold">Matched Buyer</td>
                      <td className="px-5 py-3">
                        {origTopMatch?.buyer_name} ({origTopMatch?.buyer_location})
                      </td>
                      <td className="px-5 py-3 font-semibold text-[#174D35]">
                        {adaptiveBuyer?.buyer_name} ({adaptiveBuyer?.buyer_location})
                        {buyerCancelData && <span className="ml-2 text-xs text-[#A83226]">(After cancellation)</span>}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3 font-semibold">Estimated Net Return</td>
                      <td className="px-5 py-3">{formatCurrency(origTopMatch?.estimated_net_return)}</td>
                      <td className="px-5 py-3 font-semibold text-[#2E7D4F]">
                        {formatCurrency(adaptiveBuyer?.estimated_net_return)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3 font-semibold">Assigned Vehicle</td>
                      <td className="px-5 py-3">
                        {origVehicle ? `${origVehicle.vehicle_type} (${origVehicle.vehicle_number})` : "—"}
                      </td>
                      <td className="px-5 py-3 font-semibold text-[#174D35]">
                        {adaptiveVehicle ? `${adaptiveVehicle.vehicle_type} (${adaptiveVehicle.vehicle_number})` : "—"}
                        {vehicleDisruptData && <span className="ml-2 text-xs text-[#B86A0B]">(Reassigned)</span>}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3 font-semibold">Route & Transit Cost (Simulated)</td>
                      <td className="px-5 py-3">
                        {origVehicle?.route_sequence} ({formatCurrency(origVehicle?.estimated_cost)})
                      </td>
                      <td className="px-5 py-3">
                        {adaptiveVehicle?.route_sequence} ({formatCurrency(adaptiveVehicle?.estimated_cost)})
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3 font-semibold">Cold Storage Backup</td>
                      <td className="px-5 py-3">{topStorage?.name} ({topStorage?.temp_range_c})</td>
                      <td className="px-5 py-3">{topStorage?.name} ({topStorage?.temp_range_c})</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3.5 text-xs">
                  <p className="font-bold text-[#174D35]">Why Initial Plan Was Chosen</p>
                  <p className="mt-1 text-[#66736B]">
                    Spoilage score {quality_assessment.risk_score}/100 ({quality_assessment.risk_category}) favored local{" "}
                    {origTopMatch?.buyer_name} ({origTopMatch?.estimated_distance_km} km) for highest net return ({formatCurrency(origTopMatch?.estimated_net_return)}) with minimal thermal transit exposure.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3.5 text-xs">
                  <p className="font-bold text-[#B86A0B]">Why Buyer Plan Adapted</p>
                  <p className="mt-1 text-[#66736B]">
                    {buyerCancelData
                      ? buyerCancelData.change_explanation
                      : "Trigger Stage 6 buyer cancellation to observe live buyer re-ranking and net-return recalculation."}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3.5 text-xs">
                  <p className="font-bold text-[#174D35]">Why Vehicle Plan Adapted</p>
                  <p className="mt-1 text-[#66736B]">
                    {vehicleDisruptData
                      ? vehicleDisruptData.explanation
                      : "Trigger Simulated Vehicle Unavailability above to observe live NetworkX carrier reassignment."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
