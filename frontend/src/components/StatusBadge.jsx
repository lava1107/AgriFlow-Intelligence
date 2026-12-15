import React from "react";

const STYLE_MAP = {
  Low: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  Medium: "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  High: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  Immediate: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  Standard: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  Normal: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  Balanced: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  "Potential Surplus": "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  "Potential Shortage": "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  Optimal: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  available: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  active: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  disabled: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  open: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  approved: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  accepted: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  completed: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  resolved: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  pending: "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  pending_confirmation: "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  recommended: "bg-[#E8F3E9] text-[#2E7D4F] border-[#2E7D4F]/25",
  assigned: "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  planned: "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  reassigned: "bg-[#FFF2C6] text-[#8A5300] border-[#F29A38]/35",
  matched: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  in_storage: "bg-[#E8F3E9] text-[#174D35] border-[#2E7D4F]/25",
  cancelled: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  rejected: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  unavailable: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  disrupted: "bg-[#FCE8DC] text-[#A83226] border-[#E06452]/30",
  superseded: "bg-gray-100 text-gray-600 border-gray-200",
};

export default function StatusBadge({ status, label }) {
  const text = label || String(status || "—").replace(/_/g, " ");
  const cls = STYLE_MAP[status] || "bg-[#F3F6F4] text-[#66736B] border-[#D4E0D7]";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${cls}`}>
      {text}
    </span>
  );
}
