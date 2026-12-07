import React from "react";

export default function StatCard({ title, value, subtitle, icon: Icon, tone = "green" }) {
  const toneClasses = {
    green: "bg-[#E8F3E9] text-[#2E7D4F]",
    deep: "bg-[#174D35]/10 text-[#174D35]",
    orange: "bg-[#FFF2C6] text-[#B86A0B]",
    peach: "bg-[#FCE8DC] text-[#B33C2E]",
  };

  return (
    <div className="agri-card p-5 transition hover:border-[#2E7D4F]/35">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[#66736B]">{title}</p>
          <p className="mt-2 font-heading text-2xl font-bold text-[#25332B]">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-[#66736B]">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneClasses[tone] || toneClasses.green}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
