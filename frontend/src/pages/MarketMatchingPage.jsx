import React, { useCallback, useEffect, useState } from "react";
import { Check, Handshake, Plus, RefreshCw, Send, X } from "lucide-react";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { EmptyState, ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency, formatNumber } from "../utils/formatters";

export default function MarketMatchingPage() {
  const { user } = useAuth();
  const isBuyer = user?.role === "buyer";
  const [inventory, setInventory] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [matchingLoading, setMatchingLoading] = useState(false);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    farmer_id: "",
    crop_name: "Tomatoes",
    crop_type: "Vegetable",
    available_qty_kg: "1000",
    harvest_date: new Date().toISOString().slice(0, 10),
    location: "Madurai",
    quality_grade: "Grade A",
    expected_price_per_kg: "29",
    storage_temp_c: "28",
    humidity_pct: "75",
    transport_delay_hours: "2",
    storage_condition: "Ambient Shed",
  });

  const { showToast } = useToast();

  const loadMatches = useCallback(
    async (lotId, refresh = true) => {
      if (isBuyer) {
        setMatchingLoading(true);
        try {
          const res = await api.getMyBuyerMatches();
          setMatches(res);
        } catch (err) {
          showToast(extractErrorMessage(err), "error");
        } finally {
          setMatchingLoading(false);
        }
        return;
      }
      if (!lotId) return;
      setMatchingLoading(true);
      try {
        const res = await api.getMatchesForInventory(lotId, refresh);
        setMatches(res);
      } catch (err) {
        showToast(extractErrorMessage(err), "error");
      } finally {
        setMatchingLoading(false);
      }
    },
    [isBuyer, showToast]
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (isBuyer) {
        const [invRes, buyerMatchesRes] = await Promise.all([
          api.getInventory(),
          api.getMyBuyerMatches(),
        ]);
        setInventory(invRes);
        setMatches(buyerMatchesRes);
        return;
      }
      const [invRes, farmerRes] = await Promise.all([api.getInventory(), api.getFarmers()]);
      setInventory(invRes);
      setFarmers(farmerRes);
      if (farmerRes.length > 0 && !form.farmer_id) {
        setForm((prev) => ({ ...prev, farmer_id: String(farmerRes[0].id) }));
      }
      if (invRes.length > 0) {
        const defaultLot = invRes.find((i) => i.lot_code === "LOT-DEMO-TOMATO-1000") || invRes[0];
        setSelectedLotId(defaultLot.id);
        await loadMatches(defaultLot.id, true);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isBuyer, loadMatches]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const handleCreateLot = async (e) => {
    e.preventDefault();
    try {
      const created = await api.createInventory({
        ...form,
        farmer_id: Number(form.farmer_id),
        available_qty_kg: Number(form.available_qty_kg),
        expected_price_per_kg: Number(form.expected_price_per_kg),
        storage_temp_c: Number(form.storage_temp_c),
        humidity_pct: Number(form.humidity_pct),
        transport_delay_hours: Number(form.transport_delay_hours),
      });
      showToast(`Registered produce lot ${created.lot_code} and generated matches.`, "success");
      setModalOpen(false);
      const invRes = await api.getInventory();
      setInventory(invRes);
      setSelectedLotId(created.id);
      loadMatches(created.id, true);
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleMatchAction = async (matchId, action) => {
    try {
      const res = await api.actOnMatch(matchId, { action });
      showToast(res.message, action === "reject" ? "warning" : "success");
      loadMatches(selectedLotId, false);
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const selectedLot = inventory.find((i) => i.id === selectedLotId);

  if (loading) return <LoadingState message="Loading produce inventory & matching engine..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadInitial} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">
            {isBuyer ? "Available Produce & My Buyer Matches" : "Intelligent Market Matching Engine"}
          </h2>
          <p className="text-sm text-[#66736B]">
            {isBuyer
              ? "Inspect available farmer produce across regional hubs and review your matched offers with estimated logistics costs."
              : "Ranks buyer offers using Net Return = (Offered Price × Qty) − Simulated Transport Cost − Handling Costs, urgency, and quality."}
          </p>
        </div>
        {!isBuyer && (
          <button onClick={() => setModalOpen(true)} className="agri-btn-primary">
            <Plus className="h-4 w-4" /> Register Available Produce
          </button>
        )}
      </div>

      {isBuyer ? (
        <div className="agri-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-heading text-base font-semibold text-[#174D35]">
              Available Produce Marketplace ({inventory.length} lot{inventory.length === 1 ? "" : "s"})
            </h3>
            <button onClick={() => loadMatches(null, false)} className="agri-btn-secondary text-xs">
              <RefreshCw className="h-4 w-4" /> Refresh Offers
            </button>
          </div>
          {inventory.length === 0 ? (
            <EmptyState title="No available produce lots" description="No active harvest lots are listed at the moment." />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {inventory.map((lot) => (
                <div key={lot.id} className="rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#174D35]">{lot.crop_name} ({lot.quality_grade})</span>
                    <StatusBadge status={lot.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {lot.lot_code} • Farmer: {lot.farmer_name} ({lot.location})
                  </p>
                  <p className="mt-1.5 text-xs font-semibold text-[#25332B]">
                    {formatNumber(lot.available_qty_kg)} kg • Floor ₹{lot.expected_price_per_kg}/kg
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="agri-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-[260px]">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#66736B]">
                Select Produce Lot to Match
              </label>
              <select
                className="agri-input max-w-xl"
                value={selectedLotId || ""}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setSelectedLotId(id);
                  loadMatches(id, true);
                }}
              >
                {inventory.map((lot) => (
                  <option key={lot.id} value={lot.id}>
                    {lot.lot_code} — {lot.crop_name} ({formatNumber(lot.available_qty_kg)} kg, {lot.quality_grade}) • {lot.farmer_name} ({lot.location})
                  </option>
                ))}
              </select>
            </div>
            {selectedLot && (
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <div className="rounded-xl bg-[#E8F3E9] px-3.5 py-2">
                  <span className="block text-[11px] text-[#66736B]">Expected Floor Price</span>
                  <span className="font-bold text-[#174D35]">₹{selectedLot.expected_price_per_kg}/kg</span>
                </div>
                <div className="rounded-xl bg-[#FFF2C6] px-3.5 py-2">
                  <span className="block text-[11px] text-[#66736B]">Storage Conditions</span>
                  <span className="font-bold text-[#8A5300]">
                    {selectedLot.storage_temp_c}°C • {selectedLot.storage_condition}
                  </span>
                </div>
                <button onClick={() => loadMatches(selectedLotId, true)} className="agri-btn-secondary">
                  <RefreshCw className="h-4 w-4" /> Recalculate
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ranked Buyer Matches */}
      {matchingLoading ? (
        <LoadingState message="Computing net returns and route distances across open buyers..." />
      ) : matches.length === 0 ? (
        <EmptyState
          title="No compatible open buyer requests"
          description="Create a matching buyer request in Buyers & Demand to see ranked recommendations."
        />
      ) : (
        <div className="space-y-4">
          {matches.map((m, idx) => (
            <div
              key={m.id}
              className={`agri-card p-5 transition ${
                idx === 0 && m.status !== "rejected" && m.status !== "cancelled"
                  ? "border-[#2E7D4F] ring-1 ring-[#2E7D4F]/20"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg bg-[#174D35] px-2.5 py-0.5 text-xs font-bold text-white">
                      Rank #{idx + 1}
                    </span>
                    <h3 className="font-heading text-lg font-semibold text-[#25332B]">
                      {isBuyer ? `${m.required_crop} — ${m.farmer_name || "Farmer Supply"}` : m.buyer_name}
                    </h3>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {isBuyer ? `Buyer: ${m.buyer_name} • ` : ""}
                    Destination: <strong>{m.buyer_location}</strong> ({m.estimated_distance_km} km simulated) •
                    Requested: {formatNumber(m.requested_qty_kg)} kg {m.required_crop}
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#66736B]">Match Score</span>
                  <p className="font-heading text-2xl font-bold text-[#2E7D4F]">{m.match_score} / 100</p>
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#FAFDFB] p-4 sm:grid-cols-5">
                <div>
                  <span className="block text-[11px] text-[#66736B]">Matched Qty</span>
                  <span className="font-semibold text-[#25332B]">{formatNumber(m.matched_qty_kg)} kg</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#66736B]">Offered Price</span>
                  <span className="font-semibold text-[#25332B]">₹{m.offered_price_per_kg}/kg</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#66736B]">Est. Transport Cost</span>
                  <span className="font-semibold text-[#A83226]">−{formatCurrency(m.estimated_transport_cost)}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#66736B]">Other Handling Costs</span>
                  <span className="font-semibold text-[#A83226]">−{formatCurrency(m.other_costs)}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#66736B]">Estimated Net Return</span>
                  <span className="font-heading text-base font-bold text-[#174D35]">
                    {formatCurrency(m.estimated_net_return)}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#66736B]">
                <strong className="text-[#25332B]">Recommendation Reason:</strong> {m.reason}
              </p>

              {/* Human-in-the-loop Commercial Controls */}
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#EEF3EF] pt-3">
                <span className="mr-auto text-[11px] text-[#66736B]">
                  Human approval required before commercial confirmation.
                </span>
                <button
                  onClick={() => handleMatchAction(m.id, "send_for_confirmation")}
                  disabled={m.status === "accepted" || m.status === "cancelled"}
                  className="agri-btn-secondary text-xs"
                >
                  <Send className="h-3.5 w-3.5" /> Send for Confirmation
                </button>
                <button
                  onClick={() => handleMatchAction(m.id, "accept")}
                  disabled={m.status === "accepted" || m.status === "cancelled"}
                  className="agri-btn-primary text-xs"
                >
                  <Check className="h-3.5 w-3.5" /> Accept Match
                </button>
                <button
                  onClick={() => handleMatchAction(m.id, "reject")}
                  disabled={m.status === "rejected" || m.status === "cancelled"}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E06452]/40 bg-[#FCE8DC] px-3 py-2 text-xs font-medium text-[#A83226] hover:bg-[#f8d7c4] disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Register Available Farmer Produce" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreateLot} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              <label className="mb-1 block text-xs font-semibold">Available Qty (kg) *</label>
              <input
                required
                type="number"
                min="1"
                className="agri-input"
                value={form.available_qty_kg}
                onChange={(e) => setForm({ ...form, available_qty_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Location *</label>
              <input
                required
                className="agri-input"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Quality Grade *</label>
              <select
                className="agri-input"
                value={form.quality_grade}
                onChange={(e) => setForm({ ...form, quality_grade: e.target.value })}
              >
                <option value="Grade A+">Grade A+</option>
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Expected Price (₹/kg) *</label>
              <input
                required
                type="number"
                step="0.5"
                min="1"
                className="agri-input"
                value={form.expected_price_per_kg}
                onChange={(e) => setForm({ ...form, expected_price_per_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Storage Temp (°C)</label>
              <input
                type="number"
                className="agri-input"
                value={form.storage_temp_c}
                onChange={(e) => setForm({ ...form, storage_temp_c: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Humidity (%)</label>
              <input
                type="number"
                className="agri-input"
                value={form.humidity_pct}
                onChange={(e) => setForm({ ...form, humidity_pct: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="agri-btn-primary">
              <Handshake className="h-4 w-4" /> Register & Match
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
