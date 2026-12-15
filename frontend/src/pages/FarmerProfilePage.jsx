import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, MapPin, Phone, Sprout, Truck, Handshake, Package, Pencil, Plus, Trash2 } from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import Modal from "../components/Modal";
import { ErrorBanner, LoadingState, EmptyState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency, formatDate, formatNumber } from "../utils/formatters";

export default function FarmerProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [produceOpen, setProduceOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    village: "",
    district: "",
    state: "Tamil Nadu",
    farm_area_acres: "",
    main_crops: "",
  });

  const [produceForm, setProduceForm] = useState({
    crop_name: "Tomatoes",
    available_qty_kg: "500",
    harvest_date: new Date().toISOString().slice(0, 10),
    quality_grade: "Grade A",
    expected_price_per_kg: "28",
    location: "",
    storage_temp_c: "24",
    humidity_pct: "72",
    transport_delay_hours: "4",
    storage_condition: "Ambient Crate Storage",
  });

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getFarmerProfile(id);
      setProfile(res);
      setProduceForm((prev) => ({
        ...prev,
        location: prev.location || res.farmer.district,
      }));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const openEdit = () => {
    if (!profile?.farmer) return;
    const f = profile.farmer;
    setEditForm({
      name: f.name,
      phone: f.phone,
      village: f.village,
      district: f.district,
      state: f.state,
      farm_area_acres: String(f.farm_area_acres),
      main_crops: f.main_crops,
    });
    setEditOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim() || !editForm.phone.trim() || Number(editForm.farm_area_acres) <= 0) {
      showToast("Please provide valid farmer details and farm area > 0.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.updateFarmer(id, {
        ...editForm,
        farm_area_acres: Number(editForm.farm_area_acres),
      });
      showToast("Profile updated successfully.", "success");
      setEditOpen(false);
      loadProfile();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddProduce = async (e) => {
    e.preventDefault();
    if (Number(produceForm.available_qty_kg) <= 0 || Number(produceForm.expected_price_per_kg) <= 0) {
      showToast("Quantity and expected price must be greater than 0.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.createInventory({
        farmer_id: Number(id),
        crop_name: produceForm.crop_name,
        available_qty_kg: Number(produceForm.available_qty_kg),
        harvest_date: produceForm.harvest_date,
        quality_grade: produceForm.quality_grade,
        expected_price_per_kg: Number(produceForm.expected_price_per_kg),
        location: produceForm.location || profile.farmer.district,
        storage_temp_c: Number(produceForm.storage_temp_c),
        humidity_pct: Number(produceForm.humidity_pct),
        transport_delay_hours: Number(produceForm.transport_delay_hours),
        storage_condition: produceForm.storage_condition,
      });
      showToast(`Registered ${produceForm.available_qty_kg} kg of ${produceForm.crop_name}.`, "success");
      setProduceOpen(false);
      loadProfile();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLot = async (lot) => {
    if (!window.confirm(`Delete produce lot ${lot.lot_code} (${lot.crop_name})?`)) return;
    try {
      await api.deleteInventory(lot.id);
      showToast(`Removed produce lot ${lot.lot_code}.`, "warning");
      loadProfile();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  if (loading) return <LoadingState message="Loading farmer profile..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadProfile} />;
  if (!profile) return null;

  const { farmer, crops, harvest_history, available_produce, active_buyer_matches, delivery_history } = profile;
  const canManage = user?.role === "admin" || (user?.role === "farmer" && user?.farmer_id === farmer.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate(user?.role === "admin" ? "/farmers" : "/")}
          className="agri-btn-secondary text-xs"
        >
          <ArrowLeft className="h-4 w-4" /> {user?.role === "admin" ? "Back to Farmers" : "Back to Dashboard"}
        </button>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button onClick={openEdit} className="agri-btn-secondary text-xs">
              <Pencil className="h-4 w-4" /> Edit Profile
            </button>
            <button onClick={() => setProduceOpen(true)} className="agri-btn-primary text-xs">
              <Plus className="h-4 w-4" /> Register Available Produce
            </button>
          </div>
        )}
      </div>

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
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
              <Package className="h-4 w-4" /> Available Produce Inventory ({available_produce.length})
            </h3>
            {canManage && (
              <button onClick={() => setProduceOpen(true)} className="text-xs font-semibold text-[#2E7D4F] hover:underline">
                + Add Lot
              </button>
            )}
          </div>
          {available_produce.length === 0 ? (
            <EmptyState title="No inventory lots" description="Add available produce lots using the button above." />
          ) : (
            <div className="space-y-2.5">
              {available_produce.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#EEF3EF] p-3">
                  <div>
                    <p className="font-semibold text-[#25332B]">
                      {p.lot_code} — {p.crop_name} ({p.quality_grade})
                    </p>
                    <p className="text-xs text-[#66736B]">
                      {p.storage_condition} • {p.storage_temp_c}°C • {p.humidity_pct}% RH • ₹{p.expected_price_per_kg}/kg
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="text-sm font-bold text-[#25332B]">{formatNumber(p.available_qty_kg)} kg</p>
                      <StatusBadge status={p.status} />
                    </div>
                    {canManage && (
                      <button
                        onClick={() => handleDeleteLot(p)}
                        title="Delete Produce Lot"
                        className="rounded-lg border border-[#D4E0D7] p-1.5 text-[#66736B] hover:bg-[#FCE8DC] hover:text-[#A83226]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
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

      {/* Edit Farmer Profile Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Update Farmer Profile">
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Farmer Name *</label>
              <input
                required
                className="agri-input"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Phone *</label>
              <input
                required
                className="agri-input"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Village *</label>
              <input
                required
                className="agri-input"
                value={editForm.village}
                onChange={(e) => setEditForm({ ...editForm, village: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">District *</label>
              <input
                required
                className="agri-input"
                value={editForm.district}
                onChange={(e) => setEditForm({ ...editForm, district: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Farm Area (Acres) *</label>
              <input
                required
                type="number"
                step="0.1"
                min="0.1"
                className="agri-input"
                value={editForm.farm_area_acres}
                onChange={(e) => setEditForm({ ...editForm, farm_area_acres: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Main Crops *</label>
              <input
                required
                className="agri-input"
                value={editForm.main_crops}
                onChange={(e) => setEditForm({ ...editForm, main_crops: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="agri-btn-primary">
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Register Produce Modal */}
      <Modal open={produceOpen} onClose={() => setProduceOpen(false)} title="Register Available Produce Lot">
        <form onSubmit={handleAddProduce} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Crop Name *</label>
              <input
                required
                className="agri-input"
                value={produceForm.crop_name}
                onChange={(e) => setProduceForm({ ...produceForm, crop_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Available Quantity (kg) *</label>
              <input
                required
                type="number"
                min="1"
                className="agri-input"
                value={produceForm.available_qty_kg}
                onChange={(e) => setProduceForm({ ...produceForm, available_qty_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Quality Grade *</label>
              <select
                className="agri-input"
                value={produceForm.quality_grade}
                onChange={(e) => setProduceForm({ ...produceForm, quality_grade: e.target.value })}
              >
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
                <option value="Grade C">Grade C</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Expected Price (₹/kg) *</label>
              <input
                required
                type="number"
                step="0.5"
                min="1"
                className="agri-input"
                value={produceForm.expected_price_per_kg}
                onChange={(e) => setProduceForm({ ...produceForm, expected_price_per_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Location *</label>
              <input
                required
                className="agri-input"
                value={produceForm.location}
                onChange={(e) => setProduceForm({ ...produceForm, location: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Harvest Date *</label>
              <input
                required
                type="date"
                className="agri-input"
                value={produceForm.harvest_date}
                onChange={(e) => setProduceForm({ ...produceForm, harvest_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Storage Temp (°C)</label>
              <input
                type="number"
                className="agri-input"
                value={produceForm.storage_temp_c}
                onChange={(e) => setProduceForm({ ...produceForm, storage_temp_c: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Humidity (%)</label>
              <input
                type="number"
                className="agri-input"
                value={produceForm.humidity_pct}
                onChange={(e) => setProduceForm({ ...produceForm, humidity_pct: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setProduceOpen(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="agri-btn-primary">
              {saving ? "Registering..." : "Register Produce"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
