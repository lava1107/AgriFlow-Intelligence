import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, MapPin, Phone, Sprout, Truck, Handshake, Package } from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState, EmptyState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { formatCurrency, formatDate, formatNumber } from "../utils/formatters";

export default function FarmerProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getFarmerProfile(id);
      setProfile(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (loading) return <LoadingState message="Loading farmer profile..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadProfile} />;
  if (!profile) return null;

  const { farmer, crops, harvest_history, available_produce, active_buyer_matches, delivery_history } = profile;

  return (
    <div className="space-y-6">
      <button onClick={() => navigate("/farmers")} className="agri-btn-secondary text-xs">
        <ArrowLeft className="h-4 w-4" /> Back to Farmers
      </button>

      {/* Farmer Summary Header */}
      <div className="agri-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-full bg-[#E8F3E9] px-3 py-1 text-xs font-semibold text-[#174D35]">
              {farmer.farmer_code}
            </span>
            <h2 className="mt-2 font-heading text-2xl font-bold text-[#25332B]">{farmer.name}</h2>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-[#66736B]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#2E7D4F]" /> {farmer.village}, {farmer.district}, {farmer.state}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#2E7D4F]" /> {farmer.phone}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sprout className="h-4 w-4 text-[#2E7D4F]" /> {farmer.farm_area_acres} Acres ({farmer.main_crops})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Registered Crops & Available Produce */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="agri-card p-5">
          <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
            <Sprout className="h-4 w-4" /> Registered Crops ({crops.length})
          </h3>
          {crops.length === 0 ? (
            <EmptyState title="No registered crops" description="Register upcoming harvests in Harvest Intelligence." />
          ) : (
            <div className="space-y-2.5">
              {crops.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#EEF3EF] p-3">
                  <div>
                    <p className="font-semibold text-[#25332B]">
                      {c.crop_name} {c.variety ? `(${c.variety})` : ""}
                    </p>
                    <p className="text-xs text-[#66736B]">
                      {c.planted_area_acres} acres • Expected {formatDate(c.expected_harvest_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#2E7D4F]">{formatNumber(c.estimated_harvest_qty_kg)} kg</p>
                    <StatusBadge status={c.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="agri-card p-5">
          <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
            <Package className="h-4 w-4" /> Available Produce Inventory ({available_produce.length})
          </h3>
          {available_produce.length === 0 ? (
            <EmptyState title="No inventory lots" description="Add available lots in Quality or Market Matching." />
          ) : (
            <div className="space-y-2.5">
              {available_produce.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#EEF3EF] p-3">
                  <div>
                    <p className="font-semibold text-[#25332B]">
                      {p.lot_code} — {p.crop_name} ({p.quality_grade})
                    </p>
                    <p className="text-xs text-[#66736B]">
                      {p.storage_condition} • {p.storage_temp_c}°C • {p.humidity_pct}% RH
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#25332B]">{formatNumber(p.available_qty_kg)} kg</p>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Buyer Matches, Harvest History & Deliveries */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card p-5">
          <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
            <Handshake className="h-4 w-4" /> Buyer Matches ({active_buyer_matches.length})
          </h3>
          {active_buyer_matches.length === 0 ? (
            <EmptyState title="No matches yet" description="Run Market Matching on available produce lots." />
          ) : (
            <div className="space-y-2.5">
              {active_buyer_matches.map((m) => (
                <div key={m.id} className="rounded-xl border border-[#EEF3EF] p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{m.buyer_name}</span>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {m.matched_qty_kg} kg @ ₹{m.offered_price_per_kg}/kg • Net {formatCurrency(m.estimated_net_return)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="agri-card p-5">
          <h3 className="mb-3 font-heading text-base font-semibold text-[#174D35]">
            Harvest History ({harvest_history.length})
          </h3>
          {harvest_history.length === 0 ? (
            <EmptyState title="No harvest logs" description="Historical harvest records appear here." />
          ) : (
            <div className="space-y-2.5">
              {harvest_history.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-xl border border-[#EEF3EF] p-3 text-sm">
                  <div>
                    <p className="font-semibold">{h.crop_name} ({h.quality_grade})</p>
                    <p className="text-xs text-[#66736B]">{formatDate(h.harvest_date)} • {h.season}</p>
                  </div>
                  <span className="font-bold text-[#2E7D4F]">{formatNumber(h.quantity_kg)} kg</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="agri-card p-5">
          <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
            <Truck className="h-4 w-4" /> Delivery History ({delivery_history.length})
          </h3>
          {delivery_history.length === 0 ? (
            <EmptyState title="No deliveries yet" description="Assigned or completed dispatches appear here." />
          ) : (
            <div className="space-y-2.5">
              {delivery_history.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#EEF3EF] p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{d.assignment_code}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {d.origin} → {d.destination} • {d.assigned_qty_kg} kg • {formatCurrency(d.estimated_cost)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
