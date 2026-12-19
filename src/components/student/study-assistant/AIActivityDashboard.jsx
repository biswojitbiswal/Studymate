"use client";

import { useState } from "react";
import Link from "next/link";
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
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Flame,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth";
import { studyAssistantService as service } from "@/services/student/study-assistant.service";
import {
  allowanceError,
  ASSISTANT_PATH,
  errorMessage,
} from "@/lib/study-assistant.mjs";
import { assistantKeys } from "@/hooks/student/useStudyAssistant";

const number = (value) => Number(value ?? 0).toLocaleString("en-US");
const dateLabel = (date, long = false) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(long ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
const colors = [
  "bg-slate-100",
  "bg-blue-200",
  "bg-blue-400",
  "bg-blue-600",
  "bg-indigo-800",
];
const level = (value) =>
  value === 0 ? 0 : value < 3 ? 1 : value < 6 ? 2 : value < 10 ? 3 : 4;

export default function AIActivityDashboard() {
  const user = useAuthStore((state) => state.user);
  const [range, setRange] = useState(30);
  const [visibleRows, setVisibleRows] = useState(7);
  const enabled = user?.role === "STUDENT";
  const retry = (count, error) =>
    count < 1 && ![401, 403, 404, 429].includes(error?.response?.status);
  const usage = useQuery({
    queryKey: assistantKeys.usage(user?.id),
    enabled,
    queryFn: ({ signal }) => service.getUsage(signal),
    retry,
  });
  const activity = useQuery({
    queryKey: ["study-assistant", user?.id, "activity"],
    enabled,
    queryFn: ({ signal }) => service.getActivity(signal),
    retry,
  });
  const days = activity.data?.days ?? [];
  const period = days.slice(-range);
  const totals = period.reduce(
    (sum, day) => ({
      questions: sum.questions + day.completedQuestions,
      tokens: sum.tokens + day.totalTokens,
      attempts: sum.attempts + day.requestAttempts,
      active: sum.active + (day.completedQuestions > 0 ? 1 : 0),
    }),
    { questions: 0, tokens: 0, attempts: 0, active: 0 },
  );
  const streak = activity.data?.streak;
  const quota = usage.data;
  const percent =
    quota?.dailyLimit > 0
      ? Math.min(
          100,
          ((quota.consumed + quota.reserved) / quota.dailyLimit) * 100,
        )
      : 0;
  const refreshing = usage.isFetching || activity.isFetching;
  const dailyRows = [...period].reverse().slice(0, visibleRows);

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <Link
        href={ASSISTANT_PATH}
        className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"
      >
        <ArrowLeft size={15} /> Back to study assistant
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-600">
            Your learning rhythm
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            My AI activity
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            A little consistency goes a long way. See how you’ve been learning.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={refreshing}
          onClick={() => {
            usage.refetch();
            activity.refetch();
          }}
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />{" "}
          Refresh activity
        </Button>
      </div>
      <section
        aria-label="Today's AI allowance"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-6 text-white sm:p-8"
      >
        <div className="pointer-events-none absolute -right-16 -top-24 h-80 w-80 rounded-full border-[40px] border-white/5" />
        {usage.isLoading ? (
          <p role="status" className="flex gap-2">
            <Loader2 className="animate-spin" size={18} /> Checking today’s
            allowance…
          </p>
        ) : !quota ? (
          <div>
            <h2 className="text-xl font-semibold">Your daily allowance</h2>
            <p className="mt-3 max-w-lg text-sm text-blue-100">
              {allowanceError(usage.error)}
            </p>
          </div>
        ) : (
          <div className="relative flex flex-wrap items-center justify-between gap-8">
            <div>
              <div className="mb-4 flex items-center gap-2 text-sm text-blue-100">
                <Sparkles size={17} /> Today’s AI allowance{" "}
                <span className="ml-2 rounded-full bg-white/15 px-2.5 py-1 text-xs">
                  {quota.isEnabled ? "Available daily" : "Access paused"}
                </span>
              </div>
              <p className="text-4xl font-semibold tracking-tight sm:text-5xl">
                {number(quota.remaining)}{" "}
                <span className="text-base font-normal text-blue-100">
                  tokens left
                </span>
              </p>
              <p className="mt-3 text-sm text-blue-100">
                {number(quota.consumed)} used of {number(quota.dailyLimit)} ·
                Resets at 00:00 UTC
              </p>
              {quota.reserved > 0 && (
                <p className="mt-2 text-xs text-blue-100">
                  {number(quota.reserved)} tokens reserved while requests are
                  checked.
                </p>
              )}
              <Link
                href={ASSISTANT_PATH}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-sm"
              >
                Continue learning <ArrowUpRight size={16} />
              </Link>
            </div>
            <div
              className="flex h-32 w-32 shrink-0 items-center justify-center rounded-full p-2"
              style={{
                background: `conic-gradient(rgba(255,255,255,.95) ${percent}%, rgba(255,255,255,.15) 0)`,
              }}
              role="img"
              aria-label={`${Math.round(percent)} percent of allowance used or reserved`}
            >
              <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-blue-650 bg-[#2560d8]">
                <span className="text-2xl font-semibold">
                  {Math.round(percent)}%
                </span>
                <span className="text-xs text-blue-100">used / reserved</span>
              </div>
            </div>
          </div>
        )}
      </section>
      {usage.isError && quota && (
        <p
          role="alert"
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
        >
          The allowance could not be refreshed. The last available figures are
          shown.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">Your progress</h2>
        <div
          className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1"
          aria-label="Activity period"
        >
          {[7, 30, 90].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={range === value}
              onClick={() => {
                setRange(value);
                setVisibleRows(7);
              }}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition ${range === value ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50"}`}
            >
              {value} days
            </button>
          ))}
        </div>
      </div>
      {activity.isLoading ? (
        <div
          role="status"
          className="flex h-64 items-center justify-center gap-2 rounded-2xl border bg-white text-slate-500"
        >
          <Loader2 size={18} className="animate-spin" /> Loading your activity…
        </div>
      ) : activity.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-100 bg-rose-50 p-5 text-sm text-rose-800"
        >
          {errorMessage(
            activity.error,
            "Could not load your activity. Please refresh to try again.",
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <Stat
                icon={Flame}
                label="Current streak"
                value={`${number(streak?.current)} days`}
                help={
                  streak?.activeToday
                    ? "You’ve kept your streak going today."
                    : streak?.current
                      ? "Complete a question today to keep it going."
                      : "Your next completed question starts a streak."
                }
                tone="orange"
              />
              <Stat
                icon={Trophy}
                label="Best streak"
                value={`${number(streak?.best)} days`}
                help="Your longest run in the last 90 days."
                tone="violet"
              />
              <Stat
                icon={CalendarDays}
                label="Active days"
                value={`${number(totals.active)} / ${range}`}
                help={`Days with a completed answer in this period.`}
                tone="blue"
              />
              <Stat
                icon={CheckCircle2}
                label="Questions completed"
                value={number(totals.questions)}
                help={`Completed study assistant answers in ${range} days.`}
                tone="green"
              />
            </div>
            <section
              aria-label="90-day study activity"
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">
                    Small steps, steady progress
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Your completed questions over the last 90 days.
                  </p>
                </div>
              </div>
              <div className="mt-4 overflow-x-auto pb-2">
                <div className="mx-auto grid w-max grid-flow-col grid-rows-7 gap-1.5">
                  {Array.from(
                    {
                      length: days.length
                        ? (new Date(`${days[0].date}T00:00:00Z`).getUTCDay() +
                            6) %
                          7
                        : 0,
                    },
                    (_, index) => (
                      <div
                        key={`blank-${index}`}
                        className="h-4 w-4 sm:h-5 sm:w-5"
                      />
                    ),
                  )}
                  {days.map((day) => (
                    <div
                      key={day.date}
                      tabIndex={0}
                      role="img"
                      aria-label={`${dateLabel(day.date, true)}: ${day.completedQuestions} completed questions`}
                      title={`${dateLabel(day.date, true)} · ${day.completedQuestions} completed questions`}
                      className={`h-4 w-4 rounded-[4px] outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600 sm:h-5 sm:w-5 ${colors[level(day.completedQuestions)]}`}
                    />
                  ))}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  {days[0] && dateLabel(days[0].date)} –{" "}
                  {days.at(-1) && dateLabel(days.at(-1).date)} · UTC
                </span>
                <div className="flex items-center gap-1.5">
                  <span>Less</span>
                  {colors.map((color) => (
                    <span
                      key={color}
                      className={`h-3 w-3 rounded-sm ${color}`}
                    />
                  ))}
                  <span>More</span>
                </div>
              </div>
              <details className="mt-3 text-xs leading-relaxed text-slate-400">
                <summary className="cursor-pointer text-slate-500 hover:text-blue-600">
                  How streaks work
                </summary>
                <p className="mt-2">
                  Streaks use days when a completed answer was requested, in
                  UTC. Failed or duplicate requests do not add extra activity.
                  Today stays open until midnight UTC. Streak figures cover this
                  90-day window.
                </p>
              </details>
            </section>
          </div>
          <section
            aria-label="Token usage trend"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold text-slate-900">
                  AI usage over time
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Input, answers, and model thinking across your AI features.
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold text-slate-900">
                  {number(totals.tokens)}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    tokens
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {number(totals.attempts)} provider attempts · Last {range}{" "}
                  days
                </p>
              </div>
            </div>
            {totals.tokens > 0 ? (
              <div className="mt-6 h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={period}
                    margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                    accessibilityLayer
                  >
                    <defs>
                      <linearGradient
                        id="usageFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#3b82f6"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="100%"
                          stopColor="#3b82f6"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(date) => dateLabel(date)}
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      minTickGap={35}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      tickFormatter={(value) =>
                        value >= 1000 ? `${Math.round(value / 1000)}k` : value
                      }
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      labelFormatter={(date) => dateLabel(date, true)}
                      formatter={(value) => [number(value), "Tokens"]}
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#e2e8f0",
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalTokens"
                      stroke="#3b82f6"
                      strokeWidth={2.5}
                      fill="url(#usageFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-56 flex-col items-center justify-center gap-3 text-center">
                <Sparkles className="text-blue-300" size={30} />
                <p className="text-sm text-slate-500">
                  No token usage recorded in this period yet.
                </p>
                <Link
                  href={ASSISTANT_PATH}
                  className="text-sm font-medium text-blue-600"
                >
                  Ask your first question →
                </Link>
              </div>
            )}
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Tokens are pieces of text processed by AI, not a count of words.
              Attempts include provider retries; completed questions count each
              saved answer once. Pending usage can appear later.
            </p>
          </section>
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="p-5 sm:p-6">
              <h2 className="font-semibold text-slate-900">Daily details</h2>
              <p className="mt-1 text-xs text-slate-500">
                A closer look at the last {range} days. Newest first.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <caption className="sr-only">
                  Daily AI usage and completed questions in UTC
                </caption>
                <thead className="border-y border-slate-100 bg-slate-50 text-xs text-slate-500">
                  <tr>
                    {[
                      "Date (UTC)",
                      "Questions",
                      "Input tokens",
                      "Answer tokens",
                      "Thinking tokens",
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
                  {dailyRows.map((day) => (
                    <tr
                      key={day.date}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <th
                        scope="row"
                        className="px-5 py-3.5 text-xs font-medium text-slate-600"
                      >
                        {dateLabel(day.date, true)}
                      </th>
                      {[
                        day.completedQuestions,
                        day.inputTokens,
                        day.outputTokens,
                        day.thinkingTokens,
                        day.totalTokens,
                        day.requestAttempts,
                      ].map((value, index) => (
                        <td
                          key={index}
                          className="px-5 py-3.5 text-xs tabular-nums text-slate-500"
                        >
                          {number(value)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visibleRows < period.length && (
              <div className="border-t border-slate-100 p-3 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setVisibleRows((value) => value + 7)}
                >
                  Show more days
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, help, tone }) {
  const tones = {
    orange: "bg-orange-50 text-orange-500",
    violet: "bg-violet-50 text-violet-500",
    blue: "bg-blue-50 text-blue-500",
    green: "bg-emerald-50 text-emerald-500",
  };
  return (
    <section
      aria-label={label}
      className="rounded-2xl border border-slate-200 bg-white p-5"
    >
      <div className="mb-4 flex items-center gap-3">
        <span className={`rounded-xl p-2.5 ${tones[tone]}`}>
          <Icon size={18} />
        </span>
        <h3 className="text-xs font-medium text-slate-500">{label}</h3>
      </div>
      <p className="text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">{help}</p>
    </section>
  );
}
