"use client";

import { Copy, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { failureMessage } from "@/lib/study-assistant.mjs";
import AnswerContent from "./AnswerContent";

export default function AssistantMessages({
  messages,
  entry,
  userName,
  onAskAgain,
  onRetry,
  sending,
  retryDisabled,
}) {
  return (
    <div
      className="mx-auto w-full max-w-[60rem] px-4 pb-6 sm:px-7"
      role="log"
      aria-label="Study conversation"
      aria-live="polite"
      aria-relevant="additions text"
    >
      {messages.map((message) => {
        const isUser = message.role === "USER";
        const question = messages.find(
          (row) => row.role === "USER" && row.requestId === message.requestId,
        )?.content;
        return (
          <article
            key={message.id}
            className={`py-4 sm:py-5 ${isUser ? "flex justify-end" : ""}`}
            aria-label={isUser ? "Your question" : "Assistant answer"}
          >
            {isUser ? (
              <div className="max-w-[90%] rounded-2xl rounded-br-md bg-blue-600 px-4 py-3 text-sm leading-relaxed text-white shadow-sm sm:max-w-[85%]">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-blue-100">
                  {userName || "You"}
                </p>
                <p className="whitespace-pre-wrap break-words">
                  {message.content}
                </p>
              </div>
            ) : (
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
                  <Sparkles size={16} />
                </div>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="mb-2 text-xs font-semibold text-slate-800">
                    StudyNest assistant
                  </p>
                  {message.partial && message.content ? (
                    <div>
                      <AnswerContent content={message.content} />
                      <p
                        className="mt-3 flex items-center gap-2 text-xs text-slate-400"
                        role="status"
                      >
                        {sending ? (
                          <>
                            <Loader2 size={13} className="animate-spin" />{" "}
                            Answering…
                          </>
                        ) : (
                          "Partial answer · waiting for confirmation. Retry safely to check."
                        )}
                      </p>
                    </div>
                  ) : message.status === "COMPLETED" && message.content ? (
                    <>
                      <AnswerContent content={message.content} />
                      {message.outcome === "truncated" && (
                        <p className="mt-3 text-xs text-amber-700">
                          This answer reached its length limit. Ask a follow-up
                          to continue.
                        </p>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-2 h-7 px-2 text-xs text-slate-400 hover:text-slate-600"
                        aria-label="Copy answer"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              message.content,
                            );
                            toast.success("Answer copied");
                          } catch {
                            toast.error(
                              "Could not copy this answer. Please select the text instead.",
                            );
                          }
                        }}
                      >
                        <Copy size={13} />
                        Copy
                      </Button>
                    </>
                  ) : message.status === "FAILED" ? (
                    <div className="rounded-xl border border-rose-100 bg-rose-50/60 px-4 py-3 text-sm text-rose-800">
                      <p>
                        {message.requestId === entry?.requestId && entry?.error
                          ? entry.error
                          : failureMessage(message.failureStatus)}
                      </p>
                      {question && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="mt-2 h-7 px-0 text-rose-700 mr-4"
                          disabled={retryDisabled}
                          onClick={() =>
                            onRetry(message.requestId, question, "FAILED")
                          }
                        >
                          <RefreshCw size={13} /> Retry question
                        </Button>
                      )}
                      {question && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="mt-2 h-7 px-0 text-rose-700"
                          onClick={() => onAskAgain(question)}
                        >
                          Edit and ask again
                        </Button>
                      )}
                    </div>
                  ) : message.status === "UNKNOWN" ? (
                    <div className="rounded-xl border border-amber-100 bg-amber-50/60 px-4 py-3 text-sm text-amber-900">
                      <p>
                        We couldn&apos;t confirm this answer yet. Check for it
                        before submitting this question again.
                      </p>
                      {question && message.requestId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="mt-2 h-7 px-0 text-amber-800"
                          disabled={sending}
                          onClick={() => onRetry(message.requestId, question)}
                        >
                          <RefreshCw size={13} />
                          Check answer
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div
                      className="flex items-center gap-2.5 py-1.5 text-sm text-slate-400"
                      role="status"
                    >
                      <Loader2 size={15} className="animate-spin" />
                      <span>
                        {entry?.status === "uncertain" &&
                        message.requestId === entry.requestId
                          ? "Waiting to confirm your answer…"
                          : "Working through your question…"}
                      </span>
                      {!sending &&
                        question &&
                        message.requestId &&
                        entry?.requestId !== message.requestId && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onRetry(message.requestId, question)}
                          >
                            <RefreshCw size={13} /> Retry safely
                          </Button>
                        )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
