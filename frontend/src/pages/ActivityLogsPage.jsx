import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, History } from "lucide-react";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { api, extractErrorMessage } from "../services/api";
import { formatDateTime } from "../utils/formatters";

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [disruptions, setDisruptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [lRes, dRes] = await Promise.all([api.getActivities(60), api.getDisruptionEvents()]);
      setLogs(lRes);
      setDisruptions(dRes);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const logCols = [
    { key: "created_at", label: "Timestamp", render: (r) => <span className="whitespace-nowrap text-xs text-[#66736B]">{formatDateTime(r.created_at)}</span> },
    { key: "module", label: "Module", render: (r) => <span className="font-semibold text-[#174D35]">{r.module}</span> },
    { key: "action", label: "Action", render: (r) => <span className="font-medium">{r.action}</span> },
    { key: "actor", label: "Actor" },
    { key: "details", label: "Details", render: (r) => <span className="text-xs text-[#25332B]">{r.details}</span> },
  ];

  const disruptionCols = [
    { key: "event_code", label: "Event ID", render: (r) => <span className="font-semibold text-[#A83226]">{r.event_code}</span> },
    { key: "event_type", label: "Type", render: (r) => <span className="capitalize">{r.event_type.replace("_", " ")}</span> },
    { key: "description", label: "Description" },
    { key: "resolution_summary", label: "Adaptive Resolution", render: (r) => <span className="text-xs">{r.resolution_summary}</span> },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-bold text-[#174D35]">System Activity & Disruption Audit</h2>
        <p className="text-sm text-[#66736B]">
          Trace every farmer update, AI recommendation, human approval, and disruption recovery event.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState message="Loading activity history..." />
      ) : (
        <>
          <div>
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#A83226]">
              <AlertTriangle className="h-4 w-4" /> Disruption Events ({disruptions.length})
            </h3>
            <DataTable
              columns={disruptionCols}
              rows={disruptions}
              searchableFields={["event_code", "event_type", "description", "resolution_summary"]}
              searchPlaceholder="Search disruption events..."
              emptyTitle="No disruptions recorded yet"
              emptyDescription="Trigger a buyer cancellation in AI Decision Center or vehicle breakdown in Adaptive Logistics."
            />
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#174D35]">
              <History className="h-4 w-4" /> Platform Activity Log
            </h3>
            <DataTable
              columns={logCols}
              rows={logs}
              searchableFields={["module", "action", "actor", "details"]}
              searchPlaceholder="Filter activity logs..."
            />
          </div>
        </>
      )}
    </div>
  );
}
