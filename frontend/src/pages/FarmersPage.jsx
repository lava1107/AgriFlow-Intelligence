import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";

const INITIAL_FORM = {
  name: "",
  phone: "",
  village: "",
  district: "",
  state: "Tamil Nadu",
  farm_area_acres: "",
  main_crops: "",
};

export default function FarmersPage() {
  const [farmers, setFarmers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [cropFilter, setCropFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === "admin";

  const loadFarmers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (districtFilter) params.district = districtFilter;
      if (cropFilter) params.crop = cropFilter;
      const res = await api.getFarmers(params);
      setFarmers(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [districtFilter, cropFilter]);

  useEffect(() => {
    loadFarmers();
  }, [loadFarmers]);

  const openCreateModal = () => {
    setEditingFarmer(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEditModal = (farmer) => {
    setEditingFarmer(farmer);
    setForm({
      name: farmer.name,
      phone: farmer.phone,
      village: farmer.village,
      district: farmer.district,
      state: farmer.state,
      farm_area_acres: String(farmer.farm_area_acres),
      main_crops: farmer.main_crops,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || Number(form.farm_area_acres) <= 0) {
      showToast("Please fill all required fields with a valid farm area (> 0).", "error");
      return;
    }
    setSubmitting(true);
    try {
      const payload = { ...form, farm_area_acres: Number(form.farm_area_acres) };
      if (editingFarmer) {
        await api.updateFarmer(editingFarmer.id, payload);
        showToast(`Updated ${form.name} successfully.`, "success");
      } else {
        await api.createFarmer(payload);
        showToast(`Registered farmer ${form.name}.`, "success");
      }
      setModalOpen(false);
      loadFarmers();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (farmer) => {
    if (!window.confirm(`Delete farmer ${farmer.name} (${farmer.farmer_code})?`)) return;
    try {
      await api.deleteFarmer(farmer.id);
      showToast(`Deleted ${farmer.name}.`, "warning");
      loadFarmers();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const columns = [
    { key: "farmer_code", label: "Farmer ID", render: (r) => <span className="font-semibold text-[#174D35]">{r.farmer_code}</span> },
    { key: "name", label: "Farmer Name", render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "phone", label: "Phone" },
    { key: "location", label: "Location", render: (r) => `${r.village}, ${r.district}, ${r.state}` },
    { key: "farm_area_acres", label: "Farm Area", render: (r) => `${r.farm_area_acres} acres` },
    { key: "main_crops", label: "Main Crops" },
    {
      key: "actions",
      label: "Actions",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => navigate(`/farmers/${r.id}`)}
            className="rounded-lg bg-[#E8F3E9] px-2.5 py-1.5 text-xs font-medium text-[#174D35] hover:bg-[#2E7D4F] hover:text-white"
            title="View Profile"
          >
            <Eye className="inline h-3.5 w-3.5 mr-1" /> Profile
          </button>
          <button
            onClick={() => openEditModal(r)}
            className="rounded-lg border border-[#D4E0D7] p-1.5 text-[#66736B] hover:bg-[#E8F3E9] hover:text-[#174D35]"
            title="Edit"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {isAdmin && (
            <button
              onClick={() => handleDelete(r)}
              className="rounded-lg border border-[#D4E0D7] p-1.5 text-[#66736B] hover:bg-[#FCE8DC] hover:text-[#A83226]"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">Farmer Management</h2>
          <p className="text-sm text-[#66736B]">
            Register farmers, track regional crops, and inspect individual harvest & match histories.
          </p>
        </div>
        {isAdmin && (
          <button onClick={openCreateModal} className="agri-btn-primary">
            <UserPlus className="h-4 w-4" /> Register Farmer
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadFarmers} />}

      {loading ? (
        <LoadingState message="Loading farmer directory..." />
      ) : (
        <DataTable
          columns={columns}
          rows={farmers}
          searchPlaceholder="Search by farmer name, ID, village, or district..."
          searchableFields={["farmer_code", "name", "village", "district", "main_crops"]}
          headerActions={
            <div className="flex flex-wrap gap-2">
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="agri-input w-40"
              >
                <option value="">All Districts</option>
                <option value="Madurai">Madurai</option>
                <option value="Dindigul">Dindigul</option>
                <option value="Theni">Theni</option>
                <option value="Trichy">Trichy</option>
                <option value="Pollachi">Pollachi</option>
                <option value="Erode">Erode</option>
                <option value="Salem">Salem</option>
              </select>
              <select
                value={cropFilter}
                onChange={(e) => setCropFilter(e.target.value)}
                className="agri-input w-40"
              >
                <option value="">All Crops</option>
                <option value="Tomatoes">Tomatoes</option>
                <option value="Onions">Onions</option>
                <option value="Bananas">Bananas</option>
                <option value="Turmeric">Turmeric</option>
                <option value="Mangoes">Mangoes</option>
                <option value="Okra">Okra</option>
              </select>
            </div>
          }
        />
      )}

      <Modal
        open={modalOpen}
        title={editingFarmer ? `Edit Farmer — ${editingFarmer.farmer_code}` : "Register New Farmer"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Farmer Name *</label>
              <input
                required
                className="agri-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Ravi Sundaram"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Phone Number *</label>
              <input
                required
                className="agri-input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98421 55102"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Village *</label>
              <input
                required
                className="agri-input"
                value={form.village}
                onChange={(e) => setForm({ ...form, village: e.target.value })}
                placeholder="Alanganallur"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">District *</label>
              <input
                required
                className="agri-input"
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                placeholder="Madurai"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">State *</label>
              <input
                required
                className="agri-input"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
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
                value={form.farm_area_acres}
                onChange={(e) => setForm({ ...form, farm_area_acres: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25332B]">Main Crops *</label>
            <input
              required
              className="agri-input"
              value={form.main_crops}
              onChange={(e) => setForm({ ...form, main_crops: e.target.value })}
              placeholder="Tomatoes, Okra, Brinjal"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="agri-btn-primary">
              <Plus className="h-4 w-4" />
              {submitting ? "Saving..." : editingFarmer ? "Save Changes" : "Register Farmer"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
