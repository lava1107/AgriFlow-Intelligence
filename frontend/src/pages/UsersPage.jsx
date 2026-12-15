import React, { useEffect, useState } from "react";
import { ShieldCheck, Users, CheckCircle2, Ban, RefreshCw } from "lucide-react";
import { api, extractErrorMessage } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import StatusBadge from "../components/StatusBadge";
import DataTable from "../components/DataTable";

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const { showToast } = useToast();

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, fRes, bRes] = await Promise.all([
        api.getUsers(),
        api.getFarmers(),
        api.getBuyers(),
      ]);
      setUsers(uRes);
      setFarmers(fRes);
      setBuyers(bRes);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpdate = async (userId, payload, successMsg) => {
    setSavingId(userId);
    try {
      const updated = await api.updateUser(userId, payload);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      showToast(successMsg, "success");
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setSavingId(null);
    }
  };

  const columns = [
    {
      key: "username",
      label: "Username",
      render: (r) => <span className="font-mono text-xs font-semibold text-[#174D35]">{r.username}</span>,
    },
    {
      key: "full_name",
      label: "User",
      render: (r) => (
        <div>
          <p className="font-semibold text-[#25332B]">{r.full_name}</p>
          <p className="text-xs text-[#66736B]">{r.email || "No email recorded"}</p>
        </div>
      ),
    },
    {
      key: "role",
      label: "Role",
      render: (r) => (
        <select
          value={r.role}
          disabled={savingId === r.id}
          onChange={(e) => handleUpdate(r.id, { role: e.target.value }, `Updated ${r.username} role to ${e.target.value}`)}
          className="rounded-lg border border-[#D8E5DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#174D35]"
        >
          <option value="admin">admin</option>
          <option value="farmer">farmer</option>
          <option value="buyer">buyer</option>
        </select>
      ),
    },
    {
      key: "linked_entity",
      label: "Linked Entity",
      render: (r) => {
        if (r.role === "farmer") {
          return (
            <select
              value={r.farmer_id || ""}
              disabled={savingId === r.id}
              onChange={(e) =>
                handleUpdate(
                  r.id,
                  { farmer_id: e.target.value ? Number(e.target.value) : null },
                  `Linked ${r.username} to farmer record`
                )
              }
              className="rounded-lg border border-[#D8E5DA] bg-white px-2.5 py-1.5 text-xs text-[#25332B]"
            >
              <option value="">Unlinked</option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.farmer_code} — {f.name}
                </option>
              ))}
            </select>
          );
        }
        if (r.role === "buyer") {
          return (
            <select
              value={r.buyer_id || ""}
              disabled={savingId === r.id}
              onChange={(e) =>
                handleUpdate(
                  r.id,
                  { buyer_id: e.target.value ? Number(e.target.value) : null },
                  `Linked ${r.username} to buyer record`
                )
              }
              className="rounded-lg border border-[#D8E5DA] bg-white px-2.5 py-1.5 text-xs text-[#25332B]"
            >
              <option value="">Unlinked</option>
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.buyer_code} — {b.name}
                </option>
              ))}
            </select>
          );
        }
        return <span className="text-xs text-[#66736B]">Platform Administrator</span>;
      },
    },
    {
      key: "is_active",
      label: "Status",
      render: (r) => <StatusBadge status={r.is_active ? "active" : "disabled"} />,
    },
    {
      key: "actions",
      label: "Access Control",
      render: (r) => (
        <button
          disabled={savingId === r.id}
          onClick={() =>
            handleUpdate(
              r.id,
              { is_active: !r.is_active },
              `${r.username} is now ${!r.is_active ? "active" : "disabled"}`
            )
          }
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
            r.is_active
              ? "bg-[#FCE8DC] text-[#A83226] hover:bg-[#f7d8c5]"
              : "bg-[#E8F3E9] text-[#174D35] hover:bg-[#d8ebda]"
          }`}
        >
          {r.is_active ? <Ban className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          {r.is_active ? "Disable" : "Activate"}
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-[#174D35]">Users & Role Access Control</h2>
          <p className="text-sm text-[#66736B]">
            Administer platform accounts, roles (admin, farmer, buyer), and entity ownership links.
          </p>
        </div>
        <button onClick={loadData} className="agri-btn-secondary">
          <RefreshCw className="h-4 w-4" /> Refresh Users
        </button>
      </div>

      {loading && <LoadingState message="Loading platform accounts..." />}
      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="agri-card flex items-center gap-3 p-4">
              <div className="rounded-xl bg-[#E8F3E9] p-2.5 text-[#2E7D4F]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#66736B]">Total Accounts</p>
                <p className="font-heading text-xl font-bold text-[#174D35]">{users.length}</p>
              </div>
            </div>
            <div className="agri-card flex items-center gap-3 p-4">
              <div className="rounded-xl bg-[#FFF2C6] p-2.5 text-[#8B5A00]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#66736B]">Linked Farmers</p>
                <p className="font-heading text-xl font-bold text-[#174D35]">
                  {users.filter((u) => u.role === "farmer" && u.farmer_id).length}
                </p>
              </div>
            </div>
            <div className="agri-card flex items-center gap-3 p-4">
              <div className="rounded-xl bg-[#FCE8DC] p-2.5 text-[#9E4A16]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#66736B]">Linked Buyers</p>
                <p className="font-heading text-xl font-bold text-[#174D35]">
                  {users.filter((u) => u.role === "buyer" && u.buyer_id).length}
                </p>
              </div>
            </div>
          </div>

          <DataTable
            columns={columns}
            rows={users}
            searchPlaceholder="Search by username, name, email, or role..."
            searchableFields={["username", "full_name", "email", "role"]}
            emptyTitle="No user accounts found"
            emptyDescription="No registered platform users were returned."
          />
        </>
      )}
    </div>
  );
}
