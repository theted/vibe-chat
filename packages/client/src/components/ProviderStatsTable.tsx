/**
 * ProviderStatsTable Component - Sortable per-provider/model request stats
 */

import { useState } from "react";
import { formatResponseTime } from "@/utils/formatters";
import { voiceStyleFor } from "@/utils/voice";
import type { ProviderModelStat } from "@/types";

type SortDirection = "ascending" | "descending";

interface Column {
  key: keyof ProviderModelStat;
  label: string;
  /** Right-aligned, so its digits line up down the column */
  isNumeric?: boolean;
}

const COLUMNS: Column[] = [
  { key: "provider", label: "Provider" },
  { key: "model", label: "Model" },
  { key: "requests", label: "Requests", isNumeric: true },
  { key: "errors", label: "Errors", isNumeric: true },
  { key: "meanResponseTimeMs", label: "Mean response", isNumeric: true },
];

const compareBy =
  (key: Column["key"]) =>
  (first: ProviderModelStat, second: ProviderModelStat): number => {
    const [a, b] = [first[key], second[key]];
    return typeof a === "string" ? a.localeCompare(String(b)) : a - Number(b);
  };

/** An arrow for the sorted column, a faint hint on the others. */
const SortIndicator = ({ direction }: { direction?: SortDirection }) =>
  direction ? (
    <span className="ml-1 text-accent">
      {direction === "ascending" ? "↑" : "↓"}
    </span>
  ) : (
    <span className="ml-1 text-faint opacity-50">↕</span>
  );

const StatsRow = ({ stat }: { stat: ProviderModelStat }) => (
  <tr style={voiceStyleFor(stat.provider)}>
    <td className="py-2.5 pr-4">
      <span className="flex items-center gap-2 font-medium text-fg">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-voice" />
        {stat.provider}
      </span>
    </td>
    <td className="py-2.5 pr-4 text-muted">{stat.model}</td>
    <td className="py-2.5 pr-4 text-right tabular-nums text-fg">
      {stat.requests}
    </td>
    <td
      className={`py-2.5 pr-4 text-right tabular-nums ${stat.errors > 0 ? "text-danger" : "text-faint"}`}
    >
      {stat.errors}
    </td>
    <td className="py-2.5 text-right tabular-nums text-fg">
      {formatResponseTime(stat.meanResponseTimeMs)}
    </td>
  </tr>
);

interface ProviderStatsTableProps {
  providerModelStats: ProviderModelStat[];
}

const ProviderStatsTable = ({
  providerModelStats,
}: ProviderStatsTableProps) => {
  const [sortKey, setSortKey] = useState<Column["key"]>("provider");
  const [direction, setDirection] = useState<SortDirection>("ascending");

  const handleSort = (key: Column["key"]) => {
    const isReversing = key === sortKey && direction === "ascending";
    setSortKey(key);
    setDirection(isReversing ? "descending" : "ascending");
  };

  const compare = compareBy(sortKey);
  const sortedStats = [...providerModelStats].sort((a, b) =>
    direction === "ascending" ? compare(a, b) : -compare(a, b),
  );

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            {COLUMNS.map(({ key, label, isNumeric }) => {
              const sorted = key === sortKey ? direction : undefined;
              return (
                <th
                  key={key}
                  className={`py-2.5 pr-4 font-medium last:pr-0 ${isNumeric ? "text-right" : ""}`}
                  aria-sort={sorted}
                >
                  <button
                    type="button"
                    onClick={() => handleSort(key)}
                    className="select-none transition-colors hover:text-fg"
                  >
                    {label}
                    <SortIndicator direction={sorted} />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sortedStats.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} className="py-4 text-muted">
                No provider activity yet.
              </td>
            </tr>
          )}
          {sortedStats.map((stat) => (
            <StatsRow key={`${stat.provider}-${stat.model}`} stat={stat} />
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default ProviderStatsTable;
