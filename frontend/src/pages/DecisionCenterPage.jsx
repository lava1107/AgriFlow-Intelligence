import React, { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  AlertOctagon,
  BrainCircuit,
  Check,
  Play,
  RefreshCw,
  ShieldAlert,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import { EmptyState, ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency, formatDateTime, formatNumber } from "../utils/formatters";

export default function DecisionCenterPage() {
  const [decisions, setDecisions] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState("");
  const [demoState, setDemoState] = useState(null);
  const [cancellationResult, setCancellationResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningAction, setRunningAction] = useState(false);
  const [error, setError] = useState("");

  const { showToast } = useToast();
  const location = useLocation();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [decRes, invRes] = await Promise.all([api.getDecisions(), api.getInventory()]);
      setDecisions(decRes);
      setInventory(invRes);
      if (invRes.length > 0 && !selectedLotId) {
        const demoLot = invRes.find((i) => i.lot_code === "LOT-DEMO-TOMATO-1000") || invRes[0];
        setSelectedLotId(String(demoLot.id));
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedLotId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (location.state?.demoState) {
      setDemoState(location.state.demoState);
      setCancellationResult(null);
      loadData();
    }
  }, [location.state?.demoNonce, location.state?.demoState, loadData]);

  const handleRunTomatoDemo = async () => {
    setRunningAction(true);
    setCancellationResult(null);
    try {
      const res = await api.runTomatoDemo();
      setDemoState(res);
      showToast("Demo Scenario Loaded: Ravi's 1,000 kg Madurai Tomatoes orchestrated.", "success");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setRunningAction(false);
    }
  };

  const handleSimulateBuyerCancellation = async () => {
    setRunningAction(true);
    try {
      const res = await api.simulateDemoBuyerCancellation();
      setCancellationResult(res);
      showToast("Buyer Cancellation Simulated! AI recalculated alternative buyer & logistics plan.", "warning");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setRunningAction(false);
    }
  };

  const handleOrchestrateLot = async () => {
    if (!selectedLotId) return;
    setRunningAction(true);
    try {
      const rec = await api.orchestrateDecision(selectedLotId);
      showToast(`Generated orchestrated plan ${rec.recommendation_code}.`, "success");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setRunningAction(false);
    }
  };

  const handleApproval = async (recId, status) => {
    try {
      await api.approveDecision(recId, {
        status,
        approved_by: "Supply Chain Administrator",
      });
      showToast(`Recommendation ${status} by human decision-maker.`, status === "approved" ? "success" : "warning");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  if (loading) return <LoadingState message="Initializing AI Decision & Coordination Engine..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">
            AI Decision & Coordination Center
          </h2>
          <p className="text-sm text-[#66736B]">
            Unified deterministic intelligence combining Harvest, Spoilage, Market Matching, Storage, and Logistics under human approval.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="agri-input w-64"
            value={selectedLotId}
            onChange={(e) => setSelectedLotId(e.target.value)}
          >
            {inventory.map((lot) => (
              <option key={lot.id} value={lot.id}>
                {lot.lot_code} ({lot.crop_name}, {lot.available_qty_kg} kg)
              </option>
            ))}
          </select>
          <button onClick={handleOrchestrateLot} disabled={runningAction} className="agri-btn-secondary">
            <RefreshCw className="h-4 w-4" /> Analyze Selected Lot
          </button>
        </div>
      </div>

      {/* End-to-End Hackathon Demonstration Panel */}
      <div className="agri-card border-[#2E7D4F]/30 bg-gradient-to-br from-[#E8F3E9]/55 to-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-full bg-[#174D35] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
              End-to-End Judge Demonstration
            </span>
            <h3 className="mt-2 font-heading text-lg font-bold text-[#174D35]">
              Scenario: Ravi&apos;s 1,000 kg Tomatoes (Madurai • 28°C • 75% RH)
            </h3>
            <p className="mt-1 max-w-2xl text-xs text-[#66736B]">
              Click <strong>Run 1,000 kg Tomato Demo</strong> to reset & run Steps 1–7 (spoilage risk, buyer matching, net return calculation, vehicle & cold storage check). Then click <strong>Simulate Buyer Cancellation</strong> to execute Steps 9–11 and watch the system adapt!
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button onClick={handleRunTomatoDemo} disabled={runningAction} className="agri-btn-primary">
              <Play className="h-4 w-4" /> Run 1,000 kg Tomato Demo
            </button>
            <button onClick={handleSimulateBuyerCancellation} disabled={runningAction} className="agri-btn-warning">
              <AlertOctagon className="h-4 w-4" /> Simulate Buyer Cancellation
            </button>
          </div>
        </div>

        {/* Live Demo Walkthrough Output */}
        {demoState && (
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#D4E0D7] pt-5 md:grid-cols-4">
            <div className="rounded-xl bg-white p-3.5 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-[#2E7D4F]">1. Farmer & Produce</p>
              <p className="mt-1 font-semibold text-sm">{demoState.farmer.name}</p>
              <p className="text-xs text-[#66736B]">
                {demoState.inventory.available_qty_kg} kg {demoState.inventory.crop_name} ({demoState.inventory.quality_grade}) • {demoState.inventory.storage_temp_c}°C
              </p>
            </div>
            <div className="rounded-xl bg-white p-3.5 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-[#A83226]">2. Spoilage Assessment</p>
              <p className="mt-1 font-semibold text-sm">
                Score {demoState.quality_assessment.risk_score}/100 ({demoState.quality_assessment.risk_category})
              </p>
              <p className="text-xs text-[#66736B]">
                Priority: {demoState.quality_assessment.handling_priority}
              </p>
            </div>
            <div className="rounded-xl bg-white p-3.5 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-[#174D35]">3. Top Buyer Match</p>
              {demoState.buyer_matches[0] ? (
                <>
                  <p className="mt-1 font-semibold text-sm">{demoState.buyer_matches[0].buyer_name}</p>
                  <p className="text-xs text-[#66736B]">
                    Net Return: {formatCurrency(demoState.buyer_matches[0].estimated_net_return)} ({demoState.buyer_matches[0].estimated_distance_km} km)
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#66736B]">No open buyer</p>
              )}
            </div>
            <div className="rounded-xl bg-white p-3.5 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-[#B86A0B]">4. Vehicle & Storage</p>
              <p className="mt-1 font-semibold text-sm">
                {demoState.logistics_preview?.recommended?.vehicle_type || "Pending"} ({demoState.logistics_preview?.recommended?.vehicle_number || "—"})
              </p>
              <p className="text-xs text-[#66736B]">
                Backup: {demoState.storage_recommendations[0]?.name || "Cold Storage"}
              </p>
            </div>
          </div>
        )}

        {/* Buyer Cancellation Adaptation Comparison */}
        {cancellationResult && (
          <div className="mt-4 rounded-2xl border border-[#E06452]/35 bg-[#FCE8DC]/75 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#A83226]">
              Steps 9–11: Buyer Cancellation Adaptation Summary
            </p>
            <p className="mt-1 text-sm font-medium text-[#25332B]">{cancellationResult.change_explanation}</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-white/80 p-3 text-xs">
                <span className="font-bold text-[#A83226]">Cancelled Buyer: </span>
                {cancellationResult.previous_buyer.buyer_name} ({cancellationResult.previous_buyer.location}) — Prev. Est. Net Return{" "}
                {formatCurrency(cancellationResult.previous_buyer.net_return)}
              </div>
              {cancellationResult.updated_matches?.[0] && (
                <div className="rounded-xl bg-white/95 p-3 text-xs">
                  <span className="font-bold text-[#2E7D4F]">New Recommended Buyer: </span>
                  {cancellationResult.updated_matches[0].buyer_name} ({cancellationResult.updated_matches[0].buyer_location}) — New Est. Net Return{" "}
                  {formatCurrency(cancellationResult.updated_matches[0].estimated_net_return)}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Decision Cards */}
      {decisions.length === 0 ? (
        <EmptyState
          title="No AI recommendations yet"
          description="Click 'Run 1,000 kg Tomato Demo' or analyze any inventory lot above."
        />
      ) : (
        <div className="space-y-4">
          {decisions.map((rec) => {
            const supp = rec.supporting_data || {};
            const topMatch = supp.top_match;
            const vehicle = supp.recommended_vehicle;
            const storage = supp.recommended_storage;

            return (
              <div key={rec.id} className="agri-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF3EF] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <BrainCircuit className="h-5 w-5 text-[#2E7D4F]" />
                      <span className="font-heading text-base font-bold text-[#174D35]">
                        {rec.recommendation_code}
                      </span>
                      <StatusBadge status={rec.priority} label={`${rec.priority} Priority`} />
                      <StatusBadge status={rec.approval_status} />
                      {rec.is_demo_record && (
                        <span className="rounded-full bg-[#FFF2C6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5300]">
                          Demo Scenario
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#66736B]">
                      Source: {rec.module_source} • {formatDateTime(rec.created_at)} • {rec.confidence_note}
                    </p>
                  </div>

                  {/* Human Approval Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleApproval(rec.id, "approved")}
                      disabled={rec.approval_status === "approved" || rec.approval_status === "superseded"}
                      className="agri-btn-primary text-xs"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve Plan
                    </button>
                    <button
                      onClick={() => handleApproval(rec.id, "rejected")}
                      disabled={rec.approval_status === "rejected" || rec.approval_status === "superseded"}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E06452]/40 bg-[#FCE8DC] px-3 py-2 text-xs font-medium text-[#A83226] hover:bg-[#f6d0bc] disabled:opacity-40"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="space-y-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#66736B]">Current Situation</p>
                      <p className="mt-0.5 text-sm text-[#25332B]">{rec.situation_summary}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#A83226]">Detected Issue</p>
                      <p className="mt-0.5 text-sm font-medium text-[#25332B]">{rec.detected_issue}</p>
                    </div>
                    <div className="rounded-xl border border-[#2E7D4F]/25 bg-[#E8F3E9]/55 p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#174D35]">Recommended Action</p>
                      <p className="mt-1 text-sm font-semibold text-[#174D35]">{rec.recommended_action}</p>
                      <p className="mt-1 text-xs font-medium text-[#2E7D4F]">{rec.expected_benefit}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#66736B]">Explainable Reasoning</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#25332B]">{rec.reasoning}</p>
                    </div>

                    {/* Supporting Metrics Grid */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-xl border border-[#EEF3EF] bg-[#FAFDFB] p-3 text-xs">
                        <span className="flex items-center gap-1 font-semibold text-[#A83226]">
                          <ShieldAlert className="h-3.5 w-3.5" /> Spoilage Risk
                        </span>
                        <p className="mt-1 font-bold text-sm text-[#25332B]">
                          {supp.risk_score ?? "—"} / 100 ({supp.risk_category ?? "—"})
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#EEF3EF] bg-[#FAFDFB] p-3 text-xs">
                        <span className="flex items-center gap-1 font-semibold text-[#174D35]">
                          <Truck className="h-3.5 w-3.5" /> Vehicle Plan
                        </span>
                        <p className="mt-1 font-semibold text-[#25332B]">
                          {vehicle ? `${vehicle.vehicle_type} (${formatNumber(vehicle.estimated_cost)} ₹)` : "Check fleet"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#EEF3EF] bg-[#FAFDFB] p-3 text-xs">
                        <span className="flex items-center gap-1 font-semibold text-[#2E7D4F]">
                          <Warehouse className="h-3.5 w-3.5" /> Storage Backup
                        </span>
                        <p className="mt-1 font-semibold text-[#25332B]">
                          {storage ? `${storage.name}` : "Optional"}
                        </p>
                      </div>
                    </div>

                    {topMatch && (
                      <div className="rounded-xl bg-[#FFFDF8] border border-[#E5ECE6] px-3 py-2 text-xs text-[#66736B]">
                        <strong>Top Buyer Economics:</strong> {topMatch.buyer_name} ({topMatch.buyer_location}) •{" "}
                        ₹{topMatch.offered_price_per_kg}/kg × {topMatch.matched_qty_kg} kg −{" "}
                        {formatCurrency(topMatch.estimated_transport_cost)} transport −{" "}
                        {formatCurrency(topMatch.other_costs)} handling ={" "}
                        <strong className="text-[#174D35]">{formatCurrency(topMatch.estimated_net_return)} Net</strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
