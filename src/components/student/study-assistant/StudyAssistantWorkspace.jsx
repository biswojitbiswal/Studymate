"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calculator,
  ChevronDown,
  FlaskConical,
  Lightbulb,
  Loader2,
  MessageSquare,
  PanelLeft,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudyAssistant } from "@/hooks/student/useStudyAssistant";
import { useAssistantOutbox } from "@/store/study-assistant";
import {
  ASSISTANT_PATH,
  allowanceError,
  errorMessage,
  sortedMessages,
  withOutbox,
  outboxKey,
} from "@/lib/study-assistant.mjs";
import AssistantDialog from "./AssistantDialog";
import AssistantMessages from "./AssistantMessages";
import ConversationSidebar from "./ConversationSidebar";

const suggestions = [
  {
    icon: Calculator,
    title: "Work through a problem",
    text: "Explain how to solve a quadratic equation with a worked example.",
  },
  {
    icon: FlaskConical,
    title: "Make a concept click",
    text: "Explain photosynthesis in simple steps with an everyday example.",
  },
  {
    icon: BookOpen,
    title: "Prepare for an exam",
    text: "Help me make a realistic revision plan for my next exam.",
  },
];

export default function StudyAssistantWorkspace({ conversationId = null }) {
  const model = useStudyAssistant(conversationId);
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [title, setTitle] = useState("");
  const [newChatVersion, setNewChatVersion] = useState(0);
  const newChat = () => {
    setSidebarOpen(false);
    setNewChatVersion((version) => version + 1);
    router.push(ASSISTANT_PATH);
  };
  const onAction = (type, conversation) => {
    setSidebarOpen(false);
    setTitle(conversation.title);
    setDialog({ type, conversation });
  };
  const sidebar = (
    <ConversationSidebar
      query={model.conversations}
      usage={model.usage}
      selectedId={conversationId}
      onNew={newChat}
      onSelect={() => setSidebarOpen(false)}
      onAction={onAction}
    />
  );

  const sendQuestion = async (message) => {
    if (
      !model.userId ||
      model.create.isPending ||
      (model.entry && model.entry.status !== "failed")
    )
      return false;
    try {
      let id = conversationId;
      if (!id) {
        const conversation = await model.create.mutateAsync({
          title: message.replace(/\s+/g, " ").slice(0, 80),
          userId: model.userId,
        });
        id = conversation.id;
      }
      model.startSend({
        userId: model.userId,
        conversationId: id,
        message,
        requestId: crypto.randomUUID(),
      });
      if (!conversationId) router.replace(`${ASSISTANT_PATH}/${id}`);
      return true;
    } catch (error) {
      toast.error(
        errorMessage(error, "Could not open a conversation. Please try again."),
      );
      return false;
    }
  };
  const retryRequest = (requestId, message, status) => {
    if (!conversationId || model.send.isPending) return;
    const current =
      useAssistantOutbox.getState().entries[
        outboxKey(model.userId, conversationId)
      ];
    if (
      current &&
      current.status !== "failed" &&
      (current.requestId !== requestId || status === "FAILED")
    )
      return;
    model.startSend({
      userId: model.userId,
      conversationId,
      requestId: status === "FAILED" ? crypto.randomUUID() : requestId,
      message,
    });
  };
  const busyDialog = model.rename.isPending || model.remove.isPending;

  return (
    <div
      className="flex h-full min-h-0 min-w-0 bg-white"
      data-testid="study-assistant"
    >
      <aside
        className="hidden w-[270px] shrink-0 border-r border-slate-200/80 bg-slate-50/70 lg:block"
        aria-label="Study conversations"
      >
        {sidebar}
      </aside>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-slate-500 lg:hidden"
              aria-label="Open study conversations"
              onClick={() => setSidebarOpen(true)}
            >
              <PanelLeft size={20} />
            </Button>
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white sm:flex">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-900">
                {model.conversation.data?.title ?? "Study assistant"}
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Work through questions, one step at a time
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            <Link
              href="/dashboard/student/ai-usage"
              className="rounded-lg px-2 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50"
            >
              My activity
            </Link>
            {model.usage.data && (
              <span className="hidden rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs text-blue-700 sm:block">
                {Number(model.usage.data.remaining).toLocaleString("en-US")}{" "}
                tokens left
              </span>
            )}
            {conversationId && model.conversation.data && (
              <Button
                variant="ghost"
                size="icon"
                className="text-slate-400"
                aria-label="Rename current conversation"
                onClick={() => onAction("rename", model.conversation.data)}
              >
                <ChevronDown size={17} />
              </Button>
            )}
          </div>
        </header>
        <ConversationPane
          key={`${model.userId}:${conversationId ?? `new-${newChatVersion}`}`}
          model={model}
          conversationId={conversationId}
          onSend={sendQuestion}
          onRetry={retryRequest}
        />
      </section>
      <AssistantDialog
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        title="Your study conversations"
        description="Choose a conversation or start a new chat."
        drawer
      >
        {sidebar}
      </AssistantDialog>
      <AssistantDialog
        open={!!dialog}
        onOpenChange={(open) => {
          if (!open && !busyDialog) setDialog(null);
        }}
        title={
          dialog?.type === "delete"
            ? "Delete conversation?"
            : "Rename conversation"
        }
        description={
          dialog?.type === "delete"
            ? "This conversation will be removed from your history."
            : "Give this conversation a name that is easy to find."
        }
      >
        {dialog && (
          <form
            className="mt-5"
            onSubmit={async (event) => {
              event.preventDefault();
              try {
                if (dialog.type === "delete") {
                  await model.remove.mutateAsync({
                    id: dialog.conversation.id,
                    userId: model.userId,
                  });
                  if (conversationId === dialog.conversation.id)
                    router.replace(ASSISTANT_PATH);
                  toast.success("Conversation deleted");
                } else {
                  await model.rename.mutateAsync({
                    id: dialog.conversation.id,
                    title: title.trim(),
                    userId: model.userId,
                  });
                  toast.success("Conversation renamed");
                }
                setDialog(null);
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
          >
            {dialog.type === "rename" && (
              <>
                <label
                  htmlFor="study-conversation-title"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Conversation name
                </label>
                <Input
                  id="study-conversation-title"
                  autoFocus
                  maxLength={120}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busyDialog}
                onClick={() => setDialog(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  busyDialog || (dialog.type === "rename" && !title.trim())
                }
                className={
                  dialog.type === "delete"
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }
              >
                {busyDialog && <Loader2 className="animate-spin" />}
                {dialog.type === "delete" ? "Delete conversation" : "Save name"}
              </Button>
            </div>
          </form>
        )}
      </AssistantDialog>
    </div>
  );
}

function ConversationPane({ model, conversationId, onSend, onRetry }) {
  const [draft, setDraft] = useState("");
  const textarea = useRef(null);
  const thread = useRef(null);
  const stickToBottom = useRef(true);
  const olderAnchor = useRef(null);
  const submitting = useRef(false);
  const messages = withOutbox(
    sortedMessages(model.messages.data?.pages),
    model.entry,
  );
  const sending =
    model.send.isPending &&
    model.send.variables?.conversationId === conversationId;
  const busy =
    model.create.isPending ||
    sending ||
    (model.entry && model.entry.status !== "failed") ||
    messages.some(
      (row) =>
        !row.local && row.role === "ASSISTANT" && row.status === "PENDING",
    );
  const quotaBlocked =
    (!model.usage.data && model.usage.isError) ||
    (model.usage.data &&
      (!model.usage.data.isEnabled || model.usage.data.remaining <= 0));
  const loading =
    conversationId &&
    (model.conversation.isLoading || model.messages.isLoading);
  const unavailable =
    conversationId &&
    (!model.validId ||
      model.conversation.isError ||
      model.messages.error?.response?.status === 404);
  const last = messages.at(-1);
  const scrollToken = `${messages.length}:${last?.id}:${last?.status}:${last?.content?.length}`;

  useLayoutEffect(() => {
    const element = thread.current;
    if (!element) return;
    if (olderAnchor.current) {
      element.scrollTop =
        olderAnchor.current.top +
        element.scrollHeight -
        olderAnchor.current.height;
      olderAnchor.current = null;
    } else if (stickToBottom.current) element.scrollTop = element.scrollHeight;
  }, [scrollToken]);

  const fillQuestion = (text) => {
    setDraft(text);
    requestAnimationFrame(() => {
      textarea.current?.focus();
      if (textarea.current) {
        textarea.current.style.height = "auto";
        textarea.current.style.height = `${Math.min(textarea.current.scrollHeight, 160)}px`;
      }
    });
  };
  const submit = async (event) => {
    event?.preventDefault();
    if (
      !draft.trim() ||
      busy ||
      quotaBlocked ||
      unavailable ||
      submitting.current
    )
      return;
    submitting.current = true;
    try {
      stickToBottom.current = true;
      if (await onSend(draft.trim())) {
        setDraft("");
        if (textarea.current) textarea.current.style.height = "auto";
      }
    } finally {
      submitting.current = false;
    }
  };

  return (
    <>
      <div
        ref={thread}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        data-testid="assistant-thread"
        onScroll={(event) => {
          const element = event.currentTarget;
          stickToBottom.current =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            120;
        }}
      >
        {unavailable ? (
          <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center px-6 text-center">
            <MessageSquare size={32} className="mb-4 text-slate-300" />
            <h2 className="font-semibold text-slate-800">
              {model.conversation.error?.response?.status === 404 ||
              !model.validId
                ? "Conversation not found"
                : "Couldn’t open this conversation"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              It may have been removed, or the connection may be unavailable.
              Choose another conversation or start a new chat.
            </p>
            {model.validId &&
              model.conversation.error?.response?.status !== 404 && (
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => model.conversation.refetch()}
                >
                  <RefreshCw />
                  Try again
                </Button>
              )}
          </div>
        ) : loading ? (
          <div
            className="flex h-full items-center justify-center gap-2 text-sm text-slate-400"
            role="status"
          >
            <Loader2 className="animate-spin" size={18} />
            Loading your conversation…
          </div>
        ) : messages.length === 0 && !model.messages.isError ? (
          <div className="mx-auto flex min-h-full max-w-[60rem] flex-col items-center justify-center px-5 py-10 text-center">
            <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-600 shadow-sm">
              <Sparkles size={30} strokeWidth={1.6} />
            </div>
            <p className="mb-2 text-xs font-medium text-blue-600">
              A little help. A clearer understanding.
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              What are we learning today?
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-500">
              Ask for a clear explanation, work through a problem, or find a
              better way to revise.
            </p>
            <div className="mt-8 grid w-full gap-3 text-left sm:grid-cols-3">
              {suggestions.map(({ icon: Icon, title, text }) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => fillQuestion(text)}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-200 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Icon size={18} className="mb-3 text-blue-500" />
                  <span className="block text-xs font-semibold text-slate-700">
                    {title}
                  </span>
                  <span className="mt-1.5 block text-xs leading-relaxed text-slate-400">
                    {text}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {model.messages.hasNextPage && (
              <div className="flex justify-center pb-1 pt-4">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={model.messages.isFetchingNextPage}
                  onClick={() => {
                    if (thread.current)
                      olderAnchor.current = {
                        top: thread.current.scrollTop,
                        height: thread.current.scrollHeight,
                      };
                    stickToBottom.current = false;
                    model.messages.fetchNextPage();
                  }}
                >
                  {model.messages.isFetchingNextPage ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <ArrowUp size={14} />
                  )}
                  Load older messages
                </Button>
              </div>
            )}
            <AssistantMessages
              messages={messages}
              entry={model.entry}
              userName={model.user?.name?.split(" ")[0]}
              onAskAgain={fillQuestion}
              onRetry={onRetry}
              sending={sending}
              retryDisabled={!!busy || !!quotaBlocked || !!unavailable}
            />
          </>
        )}
        {!unavailable && model.messages.isError && (
          <div
            className="mx-auto my-4 max-w-xl rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            role="alert"
          >
            Couldn&apos;t refresh the conversation. Your submitted question is
            preserved.
            <Button
              variant="ghost"
              size="sm"
              className="ml-2"
              onClick={() => model.messages.refetch()}
            >
              <RefreshCw size={13} />
              Refresh history
            </Button>
          </div>
        )}
      </div>
      <div className="shrink-0 bg-white px-4 pb-3 pt-2 sm:px-7 sm:pb-5">
        <div className="mx-auto max-w-[60rem]">
          {model.entry && !sending && (
            <div
              className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${model.entry.status === "failed" ? "border-rose-100 bg-rose-50 text-rose-800" : "border-amber-100 bg-amber-50 text-amber-900"}`}
              role="status"
            >
              <p className="min-w-0 flex-1">
                {model.entry.error ||
                  "Your question was submitted. We’re checking for its answer."}
              </p>
              <div className="flex gap-1">
                {model.entry.status !== "failed" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() =>
                      onRetry(model.entry.requestId, model.entry.message)
                    }
                  >
                    <RefreshCw size={12} />
                    Retry safely
                  </Button>
                )}
                {model.entry.status === "failed" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    disabled={!!busy || !!quotaBlocked || !!unavailable}
                    onClick={() =>
                      onRetry(
                        model.entry.requestId,
                        model.entry.message,
                        "FAILED",
                      )
                    }
                  >
                    <RefreshCw size={12} /> Retry question
                  </Button>
                )}
                {model.entry.status === "failed" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() =>
                      useAssistantOutbox
                        .getState()
                        .remove(
                          model.userId,
                          conversationId,
                          model.entry.requestId,
                        )
                    }
                  >
                    Dismiss
                  </Button>
                )}
              </div>
            </div>
          )}
          {quotaBlocked && (
            <p
              className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"
              role="status"
            >
              {!model.usage.data
                ? allowanceError(model.usage.error)
                : model.usage.data.isEnabled
                  ? "You’ve used your daily AI allowance. You can ask more questions after 00:00 UTC."
                  : "The study assistant is not available for your account right now."}
            </p>
          )}
          <form
            onSubmit={submit}
            className={`rounded-2xl border bg-white shadow-sm transition focus-within:border-blue-300 focus-within:ring-2 focus-within:ring-blue-50 ${busy ? "border-slate-200" : "border-slate-300"}`}
          >
            <label htmlFor="study-question" className="sr-only">
              Your question
            </label>
            <textarea
              ref={textarea}
              id="study-question"
              rows={2}
              maxLength={5000}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                event.target.style.height = "auto";
                event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  submit();
                }
              }}
              placeholder={
                busy
                  ? "Your answer is on its way…"
                  : "Ask a question, or follow up on an explanation…"
              }
              disabled={!!busy || !!quotaBlocked || !!unavailable || !!loading}
              className="block max-h-40 min-h-20 w-full resize-none rounded-t-2xl bg-transparent px-4 pb-1 pt-4 text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50/50"
            />
            <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
              <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Lightbulb size={12} />
                {draft.length > 4000
                  ? `${draft.length.toLocaleString("en-US")} / 5,000`
                  : "Make it clearer. Ask a follow-up."}
              </span>
              <Button
                type="submit"
                size="icon"
                className="h-8 w-8 rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                aria-label="Send question"
                disabled={
                  !draft.trim() ||
                  !!busy ||
                  !!quotaBlocked ||
                  !!unavailable ||
                  !!loading
                }
              >
                {busy ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <ArrowUp size={18} />
                )}
              </Button>
            </div>
          </form>
          <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[10px] text-slate-400">
            <span>Enter to send · Shift + Enter for a new line</span>
            {messages.length > 0 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded px-1 hover:text-blue-600"
                onClick={() => {
                  stickToBottom.current = true;
                  if (thread.current)
                    thread.current.scrollTo({
                      top: thread.current.scrollHeight,
                      behavior: "smooth",
                    });
                }}
              >
                Latest
                <ArrowDown size={11} />
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
