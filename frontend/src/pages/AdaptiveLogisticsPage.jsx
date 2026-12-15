import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Navigation, Plus, Truck } from "lucide-react";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency, formatNumber } from "../utils/formatters";

export default function AdaptiveLogisticsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [vehicles, setVehicles] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vehicleModal, setVehicleModal] = useState(false);
  const [planModal, setPlanModal] = useState(false);
  const [disruptionReport, setDisruptionReport] = useState(null);

  const [vForm, setVForm] = useState({
    vehicle_number: "",
    vehicle_type: "Refrigerated Reefer",
    capacity_kg: "2500",
    current_location: "Madurai",
    cost_per_km: "25",
    is_refrigerated: true,
    driver_name: "",
    driver_phone: "",
  });

  const [pForm, setPForm] = useState({
    inventory_id: "",
    destination: "Coimbatore",
  });

  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (!isAdmin) {
        const aRes = await api.getDeliveryAssignments();
        setAssignments(aRes);
        return;
      }
      const [vRes, aRes, iRes] = await Promise.all([
        api.getVehicles(),
        api.getDeliveryAssignments(),
        api.getInventory(),
      ]);
      setVehicles(vRes);
      setAssignments(aRes);
      setInventory(iRes);
      if (iRes.length > 0 && !pForm.inventory_id) {
        setPForm((prev) => ({ ...prev, inventory_id: String(iRes[0].id) }));
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterVehicle = async (e) => {
    e.preventDefault();
    try {
      await api.createVehicle({
        ...vForm,
        capacity_kg: Number(vForm.capacity_kg),
        cost_per_km: Number(vForm.cost_per_km),
      });
      showToast(`Registered vehicle ${vForm.vehicle_number}.`, "success");
      setVehicleModal(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handlePlanDelivery = async (e) => {
    e.preventDefault();
    try {
      const res = await api.planDelivery({
        inventory_id: Number(pForm.inventory_id),
        destination: pForm.destination,
        assign: true,
      });
      showToast(`Assigned ${res.recommended.vehicle_number} (${res.recommended.route_sequence})`, "success");
      setPlanModal(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleSimulateDisruption = async (assignmentId) => {
    try {
      const res = await api.disruptAssignment(assignmentId, "Vehicle cooling compressor fault reported");
      setDisruptionReport(res);
      showToast("Vehicle disruption detected and alternative vehicle assigned!", "warning");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleComplete = async (assignmentId) => {
    try {
      const res = await api.completeDelivery(assignmentId);
      showToast(res.message, "success");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleToggleVehicle = async (vehicle) => {
    const nextStatus = vehicle.availability_status === "available" ? "unavailable" : "available";
    try {
      await api.updateVehicleAvailability(vehicle.id, nextStatus);
      showToast(`Vehicle ${vehicle.vehicle_number} marked ${nextStatus}.`, "info");
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const vehicleCols = [
    { key: "vehicle_code", label: "ID", render: (r) => <span className="font-semibold text-[#174D35]">{r.vehicle_code}</span> },
    { key: "vehicle_number", label: "Reg. Number", render: (r) => <span className="font-medium">{r.vehicle_number}</span> },
    {
      key: "vehicle_type",
      label: "Type",
      render: (r) => (
        <span>
          {r.vehicle_type} {r.is_refrigerated ? "❄️" : ""}
        </span>
      ),
    },
    { key: "capacity_kg", label: "Capacity", render: (r) => `${formatNumber(r.capacity_kg)} kg` },
    { key: "current_location", label: "Current Hub" },
    { key: "cost_per_km", label: "Est. Rate", render: (r) => `₹${r.cost_per_km}/km` },
    { key: "driver_name", label: "Driver" },
    { key: "availability_status", label: "Status", render: (r) => <StatusBadge status={r.availability_status} /> },
    {
      key: "actions",
      label: "Availability",
      render: (r) =>
        r.availability_status !== "assigned" && (
          <button
            onClick={() => handleToggleVehicle(r)}
            className="rounded-lg border border-[#D4E0D7] px-2.5 py-1 text-xs font-medium text-[#174D35] hover:bg-[#E8F3E9]"
          >
            {r.availability_status === "available" ? "Mark Unavailable" : "Mark Available"}
          </button>
        ),
    },
  ];

  const assignmentCols = [
    { key: "assignment_code", label: "Dispatch ID", render: (r) => <span className="font-semibold text-[#174D35]">{r.assignment_code}</span> },
    { key: "route_sequence", label: "Route Sequence (Simulated)", render: (r) => <span className="text-xs font-medium">{r.route_sequence}</span> },
    { key: "vehicle_number", label: "Vehicle", render: (r) => r.vehicle_number ? `${r.vehicle_type} (${r.vehicle_number})` : "Unassigned" },
    { key: "assigned_qty_kg", label: "Qty", render: (r) => `${formatNumber(r.assigned_qty_kg)} kg` },
    { key: "estimated_distance_km", label: "Distance", render: (r) => `${r.estimated_distance_km} km` },
    { key: "estimated_cost", label: "Est. Cost", render: (r) => formatCurrency(r.estimated_cost) },
    { key: "priority", label: "Priority", render: (r) => <StatusBadge status={r.priority} /> },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
    ...(isAdmin
      ? [
          {
            key: "actions",
            label: "Actions",
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                {r.status !== "completed" && (
                  <>
                    <button
                      onClick={() => handleSimulateDisruption(r.id)}
                      className="rounded-lg bg-[#FCE8DC] px-2.5 py-1 text-xs font-semibold text-[#A83226] hover:bg-[#f6d0bc]"
                    >
                      Simulate Breakdown
                    </button>
                    <button
                      onClick={() => handleComplete(r.id)}
                      className="rounded-lg bg-[#E8F3E9] px-2.5 py-1 text-xs font-semibold text-[#174D35] hover:bg-[#d2e9d5]"
                    >
                      <CheckCircle className="inline h-3.5 w-3.5 mr-1" /> Complete
                    </button>
                  </>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">
            {isAdmin ? "Adaptive Logistics Engine" : "My Delivery Tracking"}
          </h2>
          <p className="text-sm text-[#66736B]">
            {isAdmin
              ? "NetworkX shortest-path routing over simulated South India corridors with instant disruption recovery."
              : "Live status, assigned vehicles, routes, and estimated logistics costs for your deliveries."}
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => setPlanModal(true)} className="agri-btn-primary">
              <Navigation className="h-4 w-4" /> Plan & Assign Delivery
            </button>
            <button onClick={() => setVehicleModal(true)} className="agri-btn-secondary">
              <Plus className="h-4 w-4" /> Register Vehicle
            </button>
          </div>
        )}
      </div>

      {disruptionReport && (
        <div className="rounded-2xl border border-[#F29A38]/40 bg-[#FFF2C6]/75 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B86A0B]" />
            <div>
              <h3 className="font-heading text-sm font-bold text-[#704400]">
                Disruption Recovery Explanation
              </h3>
              <p className="mt-1 text-sm text-[#25332B]">{disruptionReport.explanation}</p>
            </div>
          </div>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState message="Loading logistics network and fleet..." />
      ) : (
        <>
          <div>
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
              <Navigation className="h-4 w-4" /> Delivery Assignments & Disruption Simulator
            </h3>
            <DataTable
              columns={assignmentCols}
              rows={assignments}
              searchableFields={["assignment_code", "origin", "destination", "vehicle_number", "status"]}
              searchPlaceholder="Search deliveries..."
            />
          </div>

          {isAdmin && (
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
                <Truck className="h-4 w-4" /> Transport Fleet Directory
              </h3>
              <DataTable
                columns={vehicleCols}
                rows={vehicles}
                searchableFields={["vehicle_code", "vehicle_number", "vehicle_type", "current_location"]}
                searchPlaceholder="Search vehicles by hub or type..."
              />
            </div>
          )}
        </>
      )}

      <Modal open={planModal} title="Plan & Optimize Delivery Route" onClose={() => setPlanModal(false)}>
        <form onSubmit={handlePlanDelivery} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Produce Lot *</label>
            <select
              required
              className="agri-input"
              value={pForm.inventory_id}
              onChange={(e) => setPForm({ ...pForm, inventory_id: e.target.value })}
            >
              {inventory.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {lot.lot_code} — {lot.crop_name} ({lot.available_qty_kg} kg from {lot.location})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Destination Hub (Simulated Network) *</label>
            <select
              className="agri-input"
              value={pForm.destination}
              onChange={(e) => setPForm({ ...pForm, destination: e.target.value })}
            >
              {["Madurai", "Dindigul", "Theni", "Trichy", "Coimbatore", "Pollachi", "Erode", "Salem", "Hosur", "Chennai", "Bengaluru"].map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPlanModal(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="agri-btn-primary">
              Optimize & Assign Vehicle
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={vehicleModal} title="Register Transport Vehicle" onClose={() => setVehicleModal(false)}>
        <form onSubmit={handleRegisterVehicle} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Vehicle Number *</label>
              <input
                required
                className="agri-input"
                placeholder="TN-58-XY-9988"
                value={vForm.vehicle_number}
                onChange={(e) => setVForm({ ...vForm, vehicle_number: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Vehicle Type *</label>
              <select
                className="agri-input"
                value={vForm.vehicle_type}
                onChange={(e) => setVForm({ ...vForm, vehicle_type: e.target.value })}
              >
                <option value="Refrigerated Reefer">Refrigerated Reefer</option>
                <option value="Insulated Van">Insulated Van</option>
                <option value="Mini Truck">Mini Truck</option>
                <option value="Open Pickup">Open Pickup</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Capacity (kg) *</label>
              <input
                required
                type="number"
                min="100"
                className="agri-input"
                value={vForm.capacity_kg}
                onChange={(e) => setVForm({ ...vForm, capacity_kg: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Current Location *</label>
              <input
                required
                className="agri-input"
                value={vForm.current_location}
                onChange={(e) => setVForm({ ...vForm, current_location: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Cost per km (₹) *</label>
              <input
                required
                type="number"
                min="5"
                className="agri-input"
                value={vForm.cost_per_km}
                onChange={(e) => setVForm({ ...vForm, cost_per_km: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Driver Name *</label>
              <input
                required
                className="agri-input"
                value={vForm.driver_name}
                onChange={(e) => setVForm({ ...vForm, driver_name: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Driver Phone *</label>
              <input
                required
                className="agri-input"
                value={vForm.driver_phone}
                onChange={(e) => setVForm({ ...vForm, driver_phone: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={vForm.is_refrigerated}
              onChange={(e) => setVForm({ ...vForm, is_refrigerated: e.target.checked })}
            />
            Refrigerated / Temperature-Controlled Vehicle
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVehicleModal(false)} className="agri-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="agri-btn-primary">
              Register Vehicle
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
