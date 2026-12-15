import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { EmptyState } from "./FeedbackStates";

export default function DataTable({
  columns,
  rows,
  searchPlaceholder = "Search...",
  searchableFields = [],
  pageSize = 7,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your filters or adding a new record.",
  headerActions = null,
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (!search.trim() || searchableFields.length === 0) return rows;
    const q = search.toLowerCase();
    return rows.filter((row) =>
      searchableFields.some((field) => String(row[field] ?? "").toLowerCase().includes(q))
    );
  }, [rows, search, searchableFields]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="agri-card overflow-hidden">
      {(searchableFields.length > 0 || headerActions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3EF] px-5 py-4">
          {searchableFields.length > 0 ? (
            <div className="relative min-w-[230px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#66736B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="agri-input !pl-9"
              />
            </div>
          ) : (
            <div />
          )}
          {headerActions && <div className="flex flex-wrap items-center gap-2">{headerActions}</div>}
        </div>
      )}

      {paged.length === 0 ? (
        <div className="p-8">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6FAF7] text-xs uppercase tracking-wider text-[#66736B]">
              <tr>
                {columns.map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-5 py-3.5 font-semibold">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3EF]">
              {paged.map((row, idx) => (
                <tr key={row.id ?? idx} className="transition hover:bg-[#FAFDFB]">
                  {columns.map((col) => (
                    <td key={col.key} className="px-5 py-3.5 text-[#25332B]">
                      {col.render ? col.render(row) : row[col.key] ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between border-t border-[#EEF3EF] px-5 py-3 text-xs text-[#66736B]">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of{" "}
            {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="rounded-lg border border-[#D4E0D7] p-1.5 hover:bg-[#E8F3E9] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-medium text-[#25332B]">
              {safePage} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="rounded-lg border border-[#D4E0D7] p-1.5 hover:bg-[#E8F3E9] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
