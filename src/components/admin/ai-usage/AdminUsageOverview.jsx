"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Layers,
  Loader2,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { aiUsageAdminService as service } from "@/services/admin/ai-usage.service";
import { useAuthStore } from "@/store/auth";
import { errorMessage } from "@/lib/study-assistant.mjs";

const number = (value) => Number(value ?? 0).toLocaleString("en-US");
const dayKey = (date) => date.toISOString().slice(0, 10);
const preset = (days) => {
  const end = new Date();
  const start = new Date(
    Date.UTC(
      end.getUTCFullYear(),
      end.getUTCMonth(),
      end.getUTCDate() - days + 1,
    ),
  );
  return { startDate: dayKey(start), endDate: dayKey(end) };
};
const dateLabel = (date) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

export default function AdminUsageOverview() {
  const user = useAuthStore((state) => state.user);
  const [range, setRange] = useState(() => preset(30));
  const [draft, setDraft] = useState(range);
  const [page, setPage] = useState(1);
  const [studentLimit, setStudentLimit] = useState(10);
  const [dailyPage, setDailyPage] = useState(1);
  const [dailyLimit, setDailyLimit] = useState(10);
  const [validation, setValidation] = useState("");
  const query = useQuery({
    queryKey: [
      "admin-ai-usage-overview",
      user?.id,
      range.startDate,
      range.endDate,
      page,
      studentLimit,
    ],
    enabled: user?.role === "ADMIN",
    queryFn: ({ signal }) =>
      service.overview({ ...range, page, limit: studentLimit }, signal),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === user?.id &&
      previousQuery?.queryKey[2] === range.startDate &&
      previousQuery?.queryKey[3] === range.endDate
        ? previous
        : undefined,
    retry: false,
  });
  const data = query.data;
  const totals = data?.totals;
  const meta = data?.students.meta;
  const dailyRows = [...(data?.days ?? [])]
    .reverse()
    .slice((dailyPage - 1) * dailyLimit, dailyPage * dailyLimit);
  const apply = (next) => {
    const days =
      (new Date(next.endDate) - new Date(next.startDate)) / 86_400_000 + 1;
    if (
      !next.startDate ||
      !next.endDate ||
      !Number.isFinite(days) ||
      days < 1 ||
      days > 90 ||
      next.endDate > dayKey(new Date())
    ) {
      setValidation("Choose 1–90 days ending today or earlier, in UTC.");
      return;
    }
    setValidation("");
    setDraft(next);
    setRange(next);
    setPage(1);
    setDailyPage(1);
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-600">
            AI usage
          </p>
          <h1 className="text-2xl font-semibold text-slate-900">
            Student usage overview
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Recorded AI usage across students, with daily trends and individual
            totals.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          <RefreshCw
            size={16}
            className={query.isFetching ? "animate-spin" : ""}
          />{" "}
          Refresh usage
        </Button>
      </div>
      <section
        aria-label="Usage date filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 xl:flex-nowrap">
          <div className="flex shrink-0 gap-2">
            {[7, 30, 90].map((days) => (
              <Button
                key={days}
                size="sm"
                variant={
                  JSON.stringify(range) === JSON.stringify(preset(days))
                    ? "default"
                    : "outline"
                }
                onClick={() => apply(preset(days))}
              >
                Last {days} days
              </Button>
            ))}
          </div>
          <form
            className="flex flex-wrap items-center gap-3 sm:flex-nowrap"
            onSubmit={(event) => {
              event.preventDefault();
              apply(draft);
            }}
          >
            <div className="flex items-center gap-2">
              <label
                htmlFor="usage-start"
                className="shrink-0 text-xs font-medium text-slate-600"
              >
                From (UTC)
              </label>
              <Input
                id="usage-start"
                className="w-40"
                type="date"
                required
                max={draft.endDate || dayKey(new Date())}
                value={draft.startDate}
                onChange={(event) =>
                  setDraft({ ...draft, startDate: event.target.value })
                }
              />
            </div>
            <div className="flex items-center gap-2">
              <label
                htmlFor="usage-end"
                className="shrink-0 text-xs font-medium text-slate-600"
              >
                To (UTC)
              </label>
              <Input
                id="usage-end"
                className="w-40"
                type="date"
                required
                min={draft.startDate}
                max={dayKey(new Date())}
                value={draft.endDate}
                onChange={(event) =>
                  setDraft({ ...draft, endDate: event.target.value })
                }
              />
            </div>
            <Button
              type="submit"
              className="shrink-0"
              title="Up to 90 days per view. Includes both dates, in UTC."
            >
              Apply dates
            </Button>
          </form>
        </div>
        {validation && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {validation}
          </p>
        )}
      </section>
      {query.isLoading ? (
        <div
          role="status"
          className="flex h-64 items-center justify-center gap-2 rounded-2xl border bg-white text-slate-500"
        >
          <Loader2 className="animate-spin" size={18} /> Loading student usage…
        </div>
      ) : query.isError ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {errorMessage(
            query.error,
            "Could not load usage. Refresh to try again.",
          )}
        </p>
      ) : (
        data && (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Metric
                icon={Layers}
                label="Total tokens"
                value={number(totals.totalTokens)}
                help="Input, answers and model thinking combined."
              />
              <Metric
                icon={Activity}
                label="Request attempts"
                value={number(totals.requestAttempts)}
                help="Provider attempts, including automatic retries."
              />
              <Metric
                icon={Users}
                label="Active students"
                value={number(totals.activeStudents)}
                help="Unique students with recorded requests or tokens."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["Input tokens", totals.inputTokens, "bg-blue-500"],
                ["Answer tokens", totals.outputTokens, "bg-violet-500"],
                ["Thinking tokens", totals.thinkingTokens, "bg-cyan-500"],
              ].map(([label, value, color]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
                >
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    <span className={`h-2 w-2 rounded-full ${color}`} />
                    {label}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-slate-800">
                    {number(value)}
                  </span>
                </div>
              ))}
            </div>
            <section
              aria-label="Daily student token usage"
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            >
              <h2 className="font-semibold text-slate-900">Daily usage</h2>
              <p className="mt-1 text-xs text-slate-500">
                {dateLabel(data.range.startDate)} –{" "}
                {dateLabel(data.range.endDate)} · UTC
              </p>
              {totals.requestAttempts > 0 || totals.totalTokens > 0 ? (
                <div className="mt-6 h-72 min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.days}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                      accessibilityLayer
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#f1f5f9"
                      />
                      <XAxis
                        dataKey="date"
                        tickFormatter={dateLabel}
                        minTickGap={35}
                        tick={{ fontSize: 11, fill: "#94a3b8" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#94a3b8" }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value) =>
                          value >= 1000 ? `${Math.round(value / 1000)}k` : value
                        }
                      />
                      <Tooltip
                        labelFormatter={dateLabel}
                        formatter={(value, name) => [number(value), name]}
                        contentStyle={{
                          borderRadius: 12,
                          fontSize: 12,
                          borderColor: "#e2e8f0",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="inputTokens"
                        name="Input tokens"
                        stackId="tokens"
                        stroke="#3b82f6"
                        fill="#3b82f6"
                        fillOpacity={0.25}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="outputTokens"
                        name="Answer tokens"
                        stackId="tokens"
                        stroke="#8b5cf6"
                        fill="#8b5cf6"
                        fillOpacity={0.25}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="thinkingTokens"
                        name="Thinking tokens"
                        stackId="tokens"
                        stroke="#06b6d4"
                        fill="#06b6d4"
                        fillOpacity={0.25}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="flex h-48 items-center justify-center text-sm text-slate-400">
                  No student AI usage recorded in this date range.
                </p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                These figures cover students across AI features. Unknown or
                pending token usage appears after accounting is confirmed.
                Request attempts are not the same as completed questions.
              </p>
            </section>
            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="p-5 sm:p-6">
                <h2 className="font-semibold text-slate-900">
                  Usage by student
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Most tokens used first · {number(meta.total)} active students
                  in this period.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left text-sm">
                  <caption className="sr-only">
                    Student AI token usage for the selected dates
                  </caption>
                  <thead className="border-y border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <tr>
                      {[
                        "Student",
                        "Input",
                        "Answers",
                        "Thinking",
                        "Total tokens",
                        "Attempts",
                      ].map((label) => (
                        <th key={label} className="px-5 py-3 font-medium">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.data.map((student) => (
                      <tr
                        key={student.userId}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <th scope="row" className="px-5 py-4 font-medium">
                          <p className="text-slate-800">
                            {student.name || "Student"}
                          </p>
                          <p className="mt-1 text-xs font-normal text-slate-400">
                            {student.email || student.userId}
                          </p>
                        </th>
                        {[
                          student.inputTokens,
                          student.outputTokens,
                          student.thinkingTokens,
                          student.totalTokens,
                          student.requestAttempts,
                        ].map((value, index) => (
                          <td
                            key={index}
                            className="px-5 py-4 text-xs tabular-nums text-slate-600"
                          >
                            {number(value)}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {data.students.data.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-5 py-10 text-center text-sm text-slate-400"
                        >
                          No active students in this date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination
                label="students"
                page={meta.page}
                limit={meta.limit}
                total={meta.total}
                onPage={setPage}
                onLimit={(value) => {
                  setStudentLimit(value);
                  setPage(1);
                }}
                busy={query.isFetching}
                options={[10, 25, 50]}
              />
            </section>
            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="p-5 font-semibold text-slate-900">
                Daily breakdown
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left text-xs">
                  <caption className="sr-only">
                    Daily student token and request totals in UTC
                  </caption>
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      {[
                        "Date (UTC)",
                        "Input",
                        "Answers",
                        "Thinking",
                        "Total tokens",
                        "Attempts",
                        "Active students",
                      ].map((label) => (
                        <th key={label} className="px-5 py-3 font-medium">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dailyRows.map((day) => (
                      <tr
                        key={day.date}
                        className="border-t border-slate-100 text-slate-600"
                      >
                        <th scope="row" className="px-5 py-3 font-medium">
                          {day.date}
                        </th>
                        {[
                          day.inputTokens,
                          day.outputTokens,
                          day.thinkingTokens,
                          day.totalTokens,
                          day.requestAttempts,
                          day.activeStudents,
                        ].map((value, index) => (
                          <td key={index} className="px-5 py-3 tabular-nums">
                            {number(value)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                label="days"
                page={dailyPage}
                limit={dailyLimit}
                total={data.days.length}
                onPage={setDailyPage}
                onLimit={(value) => {
                  setDailyLimit(value);
                  setDailyPage(1);
                }}
                options={[5, 10, 25, 50]}
              />
            </section>
          </>
        )
      )}
    </div>
  );
}

function TablePagination({
  label,
  page,
  limit,
  total,
  onPage,
  onLimit,
  busy = false,
  options,
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <nav
      aria-label={`${label} pagination`}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"
    >
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
        <span>
          {total === 0 ? 0 : (page - 1) * limit + 1}–
          {Math.min(page * limit, total)} of {number(total)} {label}
        </span>
        <label className="flex items-center gap-2">
          Rows per page
          <select
            aria-label={`${label} rows per page`}
            value={limit}
            disabled={busy}
            onChange={(event) => onLimit(Number(event.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700"
          >
            {options.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-500">
          Page {page} of {pages}
        </span>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Previous ${label}`}
          disabled={page <= 1 || busy}
          onClick={() => onPage(page - 1)}
        >
          <ArrowLeft size={14} /> Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Next ${label}`}
          disabled={page >= pages || busy}
          onClick={() => onPage(page + 1)}
        >
          Next <ArrowRight size={14} />
        </Button>
      </div>
    </nav>
  );
}

function Metric({ icon: Icon, label, value, help }) {
  return (
    <section
      aria-label={label}
      className="rounded-2xl border border-slate-200 bg-white p-5"
    >
      <div className="mb-4 flex items-center gap-2 text-sm text-slate-500">
        <Icon size={17} className="text-blue-500" />
        <h2>{label}</h2>
      </div>
      <p className="text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-400">{help}</p>
    </section>
  );
}
