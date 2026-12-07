import React from "react";
import { X } from "lucide-react";

export default function Modal({ open, title, onClose, children, maxWidth = "max-w-xl" }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#174D35]/35 p-4 backdrop-blur-[2px]">
      <div className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E5ECE6] bg-white p-6 shadow-xl`}>
        <div className="mb-4 flex items-center justify-between border-b border-[#EEF3EF] pb-3">
          <h3 className="font-heading text-lg font-semibold text-[#25332B]">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#66736B] transition hover:bg-[#E8F3E9] hover:text-[#174D35]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
