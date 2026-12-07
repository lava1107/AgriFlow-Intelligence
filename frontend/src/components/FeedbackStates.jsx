import React from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";

export function LoadingState({ message = "Loading agricultural intelligence..." }) {
  return (
    <div className="agri-card flex flex-col items-center justify-center gap-3 p-12 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-[#2E7D4F]" />
      <p className="text-sm font-medium text-[#66736B]">{message}</p>
    </div>
  );
}

export function EmptyState({ title = "No records yet", description = "Add a record to get started." }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D4E0D7] bg-[#FAFDFB] p-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F3E9] text-[#2E7D4F]">
        <Inbox className="h-6 w-6" />
      </div>
      <h4 className="font-heading text-sm font-semibold text-[#25332B]">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-[#66736B]">{description}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E06452]/30 bg-[#FCE8DC] px-5 py-4 text-sm text-[#8F281D]">
      <div className="flex items-center gap-3">
        <AlertCircle className="h-5 w-5 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#8F281D] shadow-sm hover:bg-[#FFFDF8]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}
