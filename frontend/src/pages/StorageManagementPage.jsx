import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Sparkles, Warehouse } from "lucide-react";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency, formatNumber } from "../utils/formatters";

export default function StorageManagementPage() {
  const [facilities, setFacilities] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState("");
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [capacityModal, setCapacityModal] = useState(null);
  const [capForm, setCapForm] = useState({ occupied_capacity_kg: "", condition_status: "Optimal" });

  const [form, setForm] = useState({
    name: "",
    location: "Madurai",
    storage_type: "Cold Storage",
    total_capacity_kg: "15000",
    occupied_capacity_kg: "2000",
    supported_crops: "Tomatoes, Okra, Mangoes",
    temp_range_c: "10-14°C",
    humidity_range_pct: "80-90%",
    cost_per_ton_day: "200",
  });

  const { showToast } = useToast();

  const loadRecommendations = useCallback(async (lotId) => {
    if (!lotId) return;
    try {
      const res = await api.recommendStorage(lotId);
      setRecommendations(res.recommendations || []);
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  }, [showToast]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [facRes, allocRes, invRes] = await Promise.all([
        api.getStorageFacilities(),
        api.getStorageAllocations(),
        api.getInventory(),
      ]);
      setFacilities(facRes);
      setAllocations(allocRes);
      setInventory(invRes);
      if (invRes.length > 0) {
        const lot = invRes.find((i) => i.lot_code === "LOT-DEMO-TOMATO-1000") || invRes[0];
        setSelectedLotId(String(lot.id));
        loadRecommendations(lot.id);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [loadRecommendations]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterFacility = async (e) => {
    e.preventDefault();
    try {
      await api.createStorageFacility({
        ...form,
        total_capacity_kg: Number(form.total_capacity_kg),
        occupied_capacity_kg: Number(form.occupied_capacity_kg),
        cost_per_ton_day: Number(form.cost_per_ton_day),
      });
      showToast(`Registered ${form.name}.`, "success");
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleAssignStorage = async (facilityId) => {
    const lot = inventory.find((i) => String(i.id) === String(selectedLotId));
    if (!lot) return;
    try {
      const res = await api.assignStorage({
        facility_id: facilityId,
        inventory_id: lot.id,
        allocated_qty_kg: lot.available_qty_kg,
      });
      showToast(
        `Allocated ${lot.available_qty_kg} kg ${lot.crop_name} to storage.`,
        res.is_suitable ? "success" : "warning"
      );
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleUpdateCapacity = async (e) => {
    e.preventDefault();
    if (!capacityModal) return;
    try {
      await api.updateStorageCapacity(capacityModal.id, {
        occupied_capacity_kg: Number(capForm.occupied_capacity_kg),
        condition_status: capForm.condition_status,
      });
      showToast(`Updated capacity for ${capacityModal.name}.`, "success");
      setCapacityModal(null);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const facilityCols = [
    { key: "facility_code", label: "ID", render: (r) => <span className="font-semibold text-[#174D35]">{r.facility_code}</span> },
    { key: "name", label: "Facility Name", render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "location", label: "Location" },
    { key: "storage_type", label: "Type" },
    {
      key: "capacity",
      label: "Capacity (Avail / Total)",
      render: (r) => (
        <div>
          <span className="font-semibold text-[#2E7D4F]">{formatNumber(r.available_capacity_kg)} kg free</span>
          <span className="block text-xs text-[#66736B]">of {formatNumber(r.total_capacity_kg)} kg ({r.utilization_pct}% used)</span>
        </div>
      ),
    },
    { key: "temp_range_c", label: "Conditions", render: (r) => `${r.temp_range_c}, ${r.humidity_range_pct}` },
    { key: "supported_crops", label: "Supported Crops" },
    { key: "condition_status", label: "Status", render: (r) => <StatusBadge status={r.condition_status} /> },
    {
      key: "actions",
      label: "Actions",
      render: (r) => (
        <button
          onClick={() => {
            setCapacityModal(r);
            setCapForm({
              occupied_capacity_kg: String(r.occupied_capacity_kg),
              condition_status: r.condition_status,
            });
          }}
          className="rounded-lg border border-[#D4E0D7] px-2.5 py-1 text-xs font-medium text-[#174D35] hover:bg-[#E8F3E9]"
        >
          Update Capacity
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">Smart Storage Management</h2>
          <p className="text-sm text-[#66736B]">
            Monitor cold-chain capacity, detect unsuitable conditions, and match perishable produce to optimal storage.
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className="agri-btn-primary">
          <Plus className="h-4 w-4" /> Register Storage Facility
        </button>
      </div>

      {/* Visual Banner + Smart Recommender */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="agri-card overflow-hidden">
          <img
            src="/images/cold-storage.jpg"
            alt="Agricultural Cold Storage Facility"
            className="h-44 w-full object-cover"
          />
          <div className="p-4">
            <h3 className="font-heading text-sm font-semibold text-[#174D35]">Cold-Chain Preservation</h3>
            <p className="mt-1 text-xs text-[#66736B]">
              Perishables like tomatoes stored above 25°C lose grade quality rapidly. Allocate buffer cold storage whenever buyer pickup is delayed.
            </p>
          </div>
        </div>

        <div className="agri-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
              <Sparkles className="h-4 w-4 text-[#2E7D4F]" /> Smart Storage Recommendation Engine
            </h3>
            <select
              className="agri-input max-w-xs"
              value={selectedLotId}
              onChange={(e) => {
                setSelectedLotId(e.target.value);
                loadRecommendations(e.target.value);
              }}
            >
              {inventory.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {lot.lot_code} — {lot.crop_name} ({lot.available_qty_kg} kg)
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 space-y-3">
            {recommendations.slice(0, 3).map((rec) => (
              <div
                key={rec.facility_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] p-3.5"
              >
                <div className="max-w-lg">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#25332B]">{rec.name}</span>
                    <StatusBadge
                      status={rec.is_suitable ? "Optimal" : "Medium"}
                      label={`Score ${rec.suitability_score}/100`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">{rec.reasons.join(" • ")}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#174D35]">
                    {rec.storage_type} • {formatCurrency(rec.cost_per_ton_day)}/ton/day
                  </p>
                </div>
                <button onClick={() => handleAssignStorage(rec.facility_id)} className="agri-btn-primary text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Assign Here
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState message="Loading storage facilities..." />
      ) : (
        <>
          <div>
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
              <Warehouse className="h-4 w-4" /> Storage Facilities
            </h3>
            <DataTable
              columns={facilityCols}
              rows={facilities}
              searchableFields={["facility_code", "name", "location", "storage_type", "supported_crops"]}
              searchPlaceholder="Search facilities by city or crop..."
            />
          </div>

          <div className="agri-card p-5">
            <h3 className="mb-3 font-heading text-base font-semibold text-[#174D35]">
              Active Stored Produce Allocations ({allocations.length})
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {allocations.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#EEF3EF] p-3.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#25332B]">
                      {a.lot_code} ({a.crop_name}) → {a.facility_name}
                    </span>
                    <StatusBadge status={a.is_suitable ? "Optimal" : "High"} label={a.is_suitable ? "Suitable" : "Check Temp"} />
                  </div>
                  <p className="mt-1 text-xs text-[#66736B]">
                    {formatNumber(a.allocated_qty_kg)} kg • {a.storage_type} ({a.facility_location})
                  </p>
                  <p className="mt-1 text-xs text-[#2E7D4F]">{a.storage_condition_note}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Modal open={modalOpen} title="Register Storage Facility" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleRegisterFacility} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Facility Name *</label>
              <input required className="agri-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Location *</label>
              <input required className="agri-input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Storage Type *</label>
              <select className="agri-input" value={form.storage_type} onChange={(e) => setForm({ ...form, storage_type: e.target.value })}>
                <option value="Cold Storage">Cold Storage</option>
                <option value="Controlled Atmosphere">Controlled Atmosphere</option>
                <option value="Ventilated Warehouse">Ventilated Warehouse</option>
                <option value="Dry Silo">Dry Silo</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Total Capacity (kg) *</label>
              <input required type="number" min="100" className="agri-input" value={form.total_capacity_kg} onChange={(e) => setForm({ ...form, total_capacity_kg: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Occupied Capacity (kg)</label>
              <input required type="number" min="0" className="agri-input" value={form.occupied_capacity_kg} onChange={(e) => setForm({ ...form, occupied_capacity_kg: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Cost (₹/ton/day)</label>
              <input required type="number" min="10" className="agri-input" value={form.cost_per_ton_day} onChange={(e) => setForm({ ...form, cost_per_ton_day: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Supported Crop Categories *</label>
            <input required className="agri-input" value={form.supported_crops} onChange={(e) => setForm({ ...form, supported_crops: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="agri-btn-secondary">Cancel</button>
            <button type="submit" className="agri-btn-primary">Save Facility</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(capacityModal)}
        title={capacityModal ? `Update Capacity — ${capacityModal.name}` : "Update Capacity"}
        onClose={() => setCapacityModal(null)}
      >
        {capacityModal && (
          <form onSubmit={handleUpdateCapacity} className="space-y-4">
            <p className="text-xs text-[#66736B]">
              Total Capacity: <strong>{formatNumber(capacityModal.total_capacity_kg)} kg</strong>
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold">Occupied Capacity (kg) *</label>
              <input
                required
                type="number"
                min="0"
                max={capacityModal.total_capacity_kg}
                className="agri-input"
                value={capForm.occupied_capacity_kg}
                onChange={(e) => setCapForm({ ...capForm, occupied_capacity_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Condition Status</label>
              <select
                className="agri-input"
                value={capForm.condition_status}
                onChange={(e) => setCapForm({ ...capForm, condition_status: e.target.value })}
              >
                <option value="Optimal">Optimal</option>
                <option value="Warning">Warning</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCapacityModal(null)} className="agri-btn-secondary">Cancel</button>
              <button type="submit" className="agri-btn-primary">Save Capacity</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
