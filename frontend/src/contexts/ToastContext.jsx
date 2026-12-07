import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const iconMap = {
    success: <CheckCircle2 className="h-5 w-5 text-[#2E7D4F]" />,
    warning: <AlertTriangle className="h-5 w-5 text-[#F29A38]" />,
    error: <XCircle className="h-5 w-5 text-red-600" />,
    info: <Info className="h-5 w-5 text-[#174D35]" />,
  };

  const bgMap = {
    success: "border-[#2E7D4F]/30 bg-[#E8F3E9]",
    warning: "border-[#F29A38]/40 bg-[#FFF2C6]",
    error: "border-red-300 bg-[#FCE8DC]",
    info: "border-[#D4E0D7] bg-white",
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2.5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${bgMap[t.type] || bgMap.info}`}
          >
            <div className="mt-0.5 shrink-0">{iconMap[t.type] || iconMap.info}</div>
            <p className="flex-1 text-sm font-medium text-[#25332B]">{t.message}</p>
            <button
              onClick={() => removeToast(t.id)}
              className="rounded p-0.5 text-[#66736B] hover:text-[#25332B]"
              aria-label="Close notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
