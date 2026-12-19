"use client";

import { Info, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { allowanceError } from "@/lib/study-assistant.mjs";
import Link from "next/link";

const number = (value) => Number(value ?? 0).toLocaleString("en-US");

export default function QuotaIndicator({ query }) {
  const usage = query.data;
  if (query.isLoading)
    return (
      <div
        className="h-16 animate-pulse rounded-xl bg-slate-100"
        aria-label="Loading daily allowance"
      />
    );
  if (!usage)
    return (
      <div className="rounded-xl border border-slate-200 p-3 text-xs text-slate-500">
        <div className="flex items-center justify-between gap-2">
          <span>
            {query.error?.response?.status === 404
              ? "AI allowance not configured"
              : "Allowance unavailable"}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Refresh daily allowance"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={query.isFetching ? "animate-spin" : ""} />
          </Button>
        </div>
        <p className="mt-2 leading-relaxed">{allowanceError(query.error)}</p>
        <Link
          href="/dashboard/student/ai-usage"
          className="mt-3 inline-block font-medium text-blue-600 hover:underline"
        >
          View usage & activity →
        </Link>
      </div>
    );
  const percent =
    usage.dailyLimit > 0
      ? Math.min(
          100,
          Math.round(
            ((usage.consumed + usage.reserved) / usage.dailyLimit) * 100,
          ),
        )
      : 100;
  return (
    <div
      className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5"
      data-testid="daily-allowance"
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-slate-600">
        <span>Daily AI allowance</span>
        <Info size={13} aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-slate-900">
        {usage.isEnabled
          ? `${number(usage.remaining)} tokens available`
          : "AI access is paused"}
      </p>
      <div
        role="progressbar"
        aria-label="Daily AI allowance used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="my-2.5 h-1.5 overflow-hidden rounded-full bg-blue-100"
      >
        <div
          className={`h-full rounded-full ${percent >= 95 ? "bg-amber-500" : "bg-blue-500"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-[11px] leading-relaxed text-slate-500">
        {number(usage.consumed)} used
        {usage.reserved > 0
          ? ` · ${number(usage.reserved)} reserved for requests being checked`
          : ""}
        {/* <br />
        Resets daily at 00:00 UTC */}
      </p>
      <Link
        href="/dashboard/student/ai-usage"
        className="mt-3 inline-block text-xs font-medium text-blue-600 hover:underline"
      >
        View usage & activity →
      </Link>
    </div>
  );
}
