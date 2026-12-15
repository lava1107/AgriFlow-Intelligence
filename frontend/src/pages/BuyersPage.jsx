import React, { useCallback, useEffect, useState } from "react";
import { Plus, Store, XCircle } from "lucide-react";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { formatDate, formatNumber } from "../utils/formatters";

export default function BuyersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [buyers, setBuyers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reqModal, setReqModal] = useState(false);
  const [buyerModal, setBuyerModal] = useState(false);

  const [reqForm, setReqForm] = useState({
    buyer_id: "",
    required_crop: "Tomatoes",
    required_qty_kg: "1000",
    preferred_location: "Madurai",
    offered_price_per_kg: "32",
    required_quality: "Grade A",
    delivery_deadline: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  });

  const [buyerForm, setBuyerForm] = useState({
    name: "",
    buyer_type: "Supermarket Chain",
    contact_person: "",
    phone: "",
    location: "Madurai",
  });

  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [bRes, rRes] = await Promise.all([api.getBuyers(), api.getBuyerRequests()]);
      setBuyers(bRes);
      setRequests(rRes);
      if (bRes.length > 0 && !reqForm.buyer_id) {
        setReqForm((prev) => ({ ...prev, buyer_id: String(bRes[0].id) }));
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

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    try {
      await api.createBuyerRequest({
        ...reqForm,
        buyer_id: Number(reqForm.buyer_id),
        required_qty_kg: Number(reqForm.required_qty_kg),
        offered_price_per_kg: Number(reqForm.offered_price_per_kg),
      });
      showToast("Created new buyer request.", "success");
      setReqModal(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleCreateBuyer = async (e) => {
    e.preventDefault();
    try {
      await api.createBuyer(buyerForm);
      showToast(`Registered buyer ${buyerForm.name}.`, "success");
      setBuyerModal(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleCancelRequest = async (id) => {
    try {
      const res = await api.cancelBuyerRequest(id);
      showToast(res.message, "warning");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const reqCols = [
    { key: "request_code", label: "Request ID", render: (r) => <span className="font-semibold text-[#174D35]">{r.request_code}</span> },
    { key: "buyer_name", label: "Buyer", render: (r) => <span className="font-medium">{r.buyer_name}</span> },
    { key: "required_crop", label: "Crop" },
    { key: "required_qty_kg", label: "Required Qty", render: (r) => `${formatNumber(r.required_qty_kg)} kg` },
    { key: "offered_price_per_kg", label: "Offered Price", render: (r) => `₹${r.offered_price_per_kg}/kg` },
    { key: "preferred_location", label: "Location" },
    { key: "required_quality", label: "Quality" },
    { key: "delivery_deadline", label: "Deadline", render: (r) => formatDate(r.delivery_deadline) },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
    {
      key: "actions",
      label: "Action",
      render: (r) =>
        r.status !== "cancelled" && (
          <button
            onClick={() => handleCancelRequest(r.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#FCE8DC] px-2.5 py-1 text-xs font-medium text-[#A83226] hover:bg-[#f6d0bc]"
          >
            <XCircle className="h-3.5 w-3.5" /> Cancel
          </button>
        ),
    },
  ];

  const buyerCols = [
    { key: "buyer_code", label: "Buyer ID", render: (r) => <span className="font-semibold text-[#174D35]">{r.buyer_code}</span> },
    { key: "name", label: "Buyer Name", render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "buyer_type", label: "Type" },
    { key: "contact_person", label: "Contact" },
    { key: "phone", label: "Phone" },
    { key: "location", label: "Location" },
    { key: "reliability_score", label: "Reliability", render: (r) => `${(r.reliability_score * 100).toFixed(0)}%` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">Buyers & Demand Requests</h2>
          <p className="text-sm text-[#66736B]">
            Manage verified wholesale, retail, and food-processing buyers and their active procurement requests.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setReqModal(true)} className="agri-btn-primary">
            <Plus className="h-4 w-4" /> New Procurement Request
          </button>
          {isAdmin && (
            <button onClick={() => setBuyerModal(true)} className="agri-btn-secondary">
              <Store className="h-4 w-4" /> Register Buyer
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}
      {loading ? (
        <LoadingState message="Loading buyers and demand bids..." />
      ) : (
        <>
          <div>
            <h3 className="mb-3 font-heading text-base font-semibold text-[#174D35]">
              {isAdmin ? "Buyer Procurement Requests" : "My Procurement Requests"}
            </h3>
            <DataTable
              columns={reqCols}
              rows={requests}
              searchableFields={["request_code", "buyer_name", "required_crop", "preferred_location", "status"]}
              searchPlaceholder="Search procurement requests..."
            />
          </div>
          <div>
            <h3 className="mb-3 font-heading text-base font-semibold text-[#174D35]">
              {isAdmin ? "Registered Buyers" : "My Buyer Account"}
            </h3>
            <DataTable
              columns={buyerCols}
              rows={buyers}
              searchableFields={["buyer_code", "name", "buyer_type", "location"]}
              searchPlaceholder="Search registered buyers..."
            />
          </div>
        </>
      )}

      <Modal open={reqModal} title="Create Buyer Request" onClose={() => setReqModal(false)}>
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Buyer *</label>
              <select
                required
                disabled={!isAdmin}
                className="agri-input"
                value={reqForm.buyer_id}
                onChange={(e) => setReqForm({ ...reqForm, buyer_id: e.target.value })}
              >
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.location})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Required Crop *</label>
              <input required className="agri-input" value={reqForm.required_crop} onChange={(e) => setReqForm({ ...reqForm, required_crop: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Required Qty (kg) *</label>
              <input required type="number" min="1" className="agri-input" value={reqForm.required_qty_kg} onChange={(e) => setReqForm({ ...reqForm, required_qty_kg: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Offered Price (₹/kg) *</label>
              <input required type="number" step="0.5" min="1" className="agri-input" value={reqForm.offered_price_per_kg} onChange={(e) => setReqForm({ ...reqForm, offered_price_per_kg: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Preferred Location *</label>
              <input required className="agri-input" value={reqForm.preferred_location} onChange={(e) => setReqForm({ ...reqForm, preferred_location: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Delivery Deadline *</label>
              <input required type="date" className="agri-input" value={reqForm.delivery_deadline} onChange={(e) => setReqForm({ ...reqForm, delivery_deadline: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReqModal(false)} className="agri-btn-secondary">Cancel</button>
            <button type="submit" className="agri-btn-primary">Create Request</button>
          </div>
        </form>
      </Modal>

      <Modal open={buyerModal} title="Register New Buyer" onClose={() => setBuyerModal(false)}>
        <form onSubmit={handleCreateBuyer} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Buyer Name *</label>
              <input required className="agri-input" value={buyerForm.name} onChange={(e) => setBuyerForm({ ...buyerForm, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Buyer Type *</label>
              <select className="agri-input" value={buyerForm.buyer_type} onChange={(e) => setBuyerForm({ ...buyerForm, buyer_type: e.target.value })}>
                <option value="Supermarket Chain">Supermarket Chain</option>
                <option value="Wholesale Mandi">Wholesale Mandi</option>
                <option value="Food Processor">Food Processor</option>
                <option value="Export Aggregator">Export Aggregator</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Contact Person *</label>
              <input required className="agri-input" value={buyerForm.contact_person} onChange={(e) => setBuyerForm({ ...buyerForm, contact_person: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Phone *</label>
              <input required className="agri-input" value={buyerForm.phone} onChange={(e) => setBuyerForm({ ...buyerForm, phone: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Location *</label>
              <input required className="agri-input" value={buyerForm.location} onChange={(e) => setBuyerForm({ ...buyerForm, location: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBuyerModal(false)} className="agri-btn-secondary">Cancel</button>
            <button type="submit" className="agri-btn-primary">Register Buyer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
