"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { aiUsageAdminService as service } from "@/services/admin/ai-usage.service";
import { useAuthStore } from "@/store/auth";
import { errorMessage } from "@/lib/study-assistant.mjs";

const roles = ["STUDENT", "TUTOR", "ADMIN"];
const fields = [
  [
    "maxInputCharacters",
    "Input characters per request",
    5000,
    "Maximum characters in the submitted prompt and context.",
  ],
  [
    "maxInputTokens",
    "Input tokens per request",
    8000,
    "Maximum input tokens, including learning profile and conversation history.",
  ],
  [
    "maxOutputTokens",
    "Output tokens per request",
    1000,
    "Maximum answer size allowed by the policy. The feature may use a smaller limit.",
  ],
  [
    "dailyTokenLimit",
    "Daily tokens per user",
    20000,
    "Shared across AI features for each user. Includes provider-reported token usage; resets at 00:00 UTC.",
  ],
  [
    "maxRequestsPerMinute",
    "Requests per minute per user",
    5,
    "Limits how quickly a user can submit AI requests. General API rate limits also apply.",
  ],
];

export default function AIUsagePage() {
  const user = useAuthStore((state) => state.user);
  const client = useQueryClient();
  const key = ["admin-ai-usage-limits", user?.id];
  const [editing, setEditing] = useState(null);
  const policies = useQuery({
    queryKey: key,
    enabled: user?.role === "ADMIN",
    queryFn: ({ signal }) => service.list(signal),
    retry: false,
  });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: key });
    client.invalidateQueries({ queryKey: ["study-assistant"] });
  };
  const save = useMutation({
    mutationFn: ({ role, values, exists }) =>
      exists
        ? service.update(role, values)
        : service.create({ role, ...values }),
    retry: false,
    onSuccess: async () => {
      setEditing(null);
      toast.success("AI usage policy saved");
      await refresh();
    },
  });
  const status = useMutation({
    mutationFn: ({ role, isEnabled }) => service.setEnabled(role, isEnabled),
    retry: false,
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Sparkles className="text-blue-600" /> AI usage policies
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Set role limits and each user’s daily AI allowance.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={policies.isFetching}
          onClick={() => policies.refetch()}
        >
          <RefreshCw size={16} /> Refresh policies
        </Button>
      </div>
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-relaxed text-blue-900">
        Create an enabled STUDENT policy to allow students to use the study
        assistant. A missing policy blocks AI requests before they reach the
        provider. Creating a policy enables it immediately.
        <p className="mt-2">
          Policies apply to all users with the selected role. Tutor and admin
          policies do not grant access to the student-only study assistant.
          Editing a limit does not reset usage already recorded today.
        </p>
      </div>
      {policies.isLoading ? (
        <p role="status" className="flex gap-2">
          <Loader2 className="animate-spin" /> Loading policies…
        </p>
      ) : policies.isError ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-800">
          {errorMessage(
            policies.error,
            "Could not load policies. Refresh to try again.",
          )}
        </p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          {roles.map((role) => {
            const policy = policies.data?.find((item) => item.role === role);
            return (
              <section
                key={role}
                aria-label={`${role} policy`}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{role}</h2>
                  <span
                    className={`rounded-full px-2 py-1 text-xs ${!policy ? "bg-amber-50 text-amber-800" : policy.isEnabled ? "bg-green-50 text-green-800" : "bg-slate-100 text-slate-600"}`}
                  >
                    {!policy
                      ? "Not configured"
                      : policy.isEnabled
                        ? "Enabled"
                        : "Disabled"}
                  </span>
                </div>
                {policy ? (
                  <dl className="my-5 space-y-3 text-sm">
                    {fields.map(([name, label]) => (
                      <div key={name} className="flex justify-between gap-4">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="font-medium">
                          {Number(policy[name]).toLocaleString("en-US")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="my-5 text-sm leading-relaxed text-slate-500">
                    Users with this role cannot make AI requests until a policy
                    is configured.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => {
                      save.reset();
                      setEditing({ role, policy });
                    }}
                  >
                    {policy ? `Edit ${role} policy` : `Configure ${role}`}
                  </Button>
                  {policy && (
                    <Button
                      variant="outline"
                      disabled={status.isPending}
                      onClick={() =>
                        status.mutate({ role, isEnabled: !policy.isEnabled })
                      }
                    >
                      {policy.isEnabled
                        ? `Disable ${role} AI`
                        : `Enable ${role} AI`}
                    </Button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open && !save.isPending) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.policy ? "Edit" : "Create"} {editing?.role} policy
            </DialogTitle>
            <DialogDescription>
              All limits must be positive whole numbers. New policies are
              enabled when saved. Suggested values are editable and are not
              saved until you submit.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              key={editing.role}
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const values = Object.fromEntries(
                  fields.map(([name]) => [name, Number(form.get(name))]),
                );
                if (
                  Object.values(values).some(
                    (value) =>
                      !Number.isInteger(value) ||
                      value < 1 ||
                      value > 2147483647,
                  )
                )
                  return;
                save.mutate({
                  role: editing.role,
                  exists: !!editing.policy,
                  values,
                });
              }}
            >
              {fields.map(([name, label, suggested, help]) => (
                <div key={name}>
                  <label
                    className="mb-1 block text-sm font-medium"
                    htmlFor={name}
                  >
                    {label}
                  </label>
                  <Input
                    id={name}
                    name={name}
                    type="number"
                    min={1}
                    max={2147483647}
                    step={1}
                    required
                    disabled={save.isPending}
                    defaultValue={editing.policy?.[name] ?? suggested}
                  />
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {help}
                  </p>
                </div>
              ))}
              {save.isError && (
                <p role="alert" className="text-sm text-rose-700">
                  {errorMessage(save.error)}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={save.isPending}>
                  {save.isPending && (
                    <Loader2 className="animate-spin" size={16} />
                  )}
                  Save policy
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
