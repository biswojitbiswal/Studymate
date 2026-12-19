"use client";

import Link from "next/link";
import {
  Ellipsis,
  Loader2,
  MessageSquare,
  PencilLine,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ASSISTANT_PATH } from "@/lib/study-assistant.mjs";
import QuotaIndicator from "./QuotaIndicator";

export default function ConversationSidebar({
  query,
  usage,
  selectedId,
  onNew,
  onSelect,
  onAction,
}) {
  const items = [
    ...new Map(
      (query.data?.pages.flatMap((page) => page.data) ?? []).map((row) => [
        row.id,
        row,
      ]),
    ).values(),
  ];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-4 pb-4 pt-5">
        <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-400">
          Your study space
        </p>
        <Button
          className="w-full justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700"
          onClick={onNew}
        >
          <Plus size={17} />
          New chat
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        <p className="px-3 pb-2 pt-1 text-xs font-medium text-slate-400">
          Recent conversations
        </p>
        {query.isLoading && (
          <div className="space-y-2 px-2" aria-label="Loading conversations">
            {[0, 1, 2].map((id) => (
              <div
                key={id}
                className="h-11 animate-pulse rounded-lg bg-slate-200/60"
              />
            ))}
          </div>
        )}
        {query.isError && (
          <div className="px-3 py-4 text-xs leading-relaxed text-slate-500">
            Couldn&apos;t load your conversations.
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => query.refetch()}
            >
              <RefreshCw size={14} />
              Try again
            </Button>
          </div>
        )}
        {!query.isLoading && !query.isError && items.length === 0 && (
          <p className="px-3 py-4 text-xs leading-relaxed text-slate-400">
            Your conversations will appear here after your first question.
          </p>
        )}
        {items.map((conversation) => (
          <div
            key={conversation.id}
            className={`group mb-1 flex min-h-11 items-center rounded-lg ${selectedId === conversation.id ? "bg-blue-100/70 text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}
          >
            <Link
              href={`${ASSISTANT_PATH}/${conversation.id}`}
              onClick={onSelect}
              aria-current={selectedId === conversation.id ? "page" : undefined}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <MessageSquare size={15} className="shrink-0 opacity-60" />
              <span className="truncate">{conversation.title}</span>
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="mr-1 h-8 w-8 shrink-0 text-slate-400 hover:text-slate-700"
                  aria-label={`Options for ${conversation.title}`}
                >
                  <Ellipsis size={17} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="z-[180]">
                <DropdownMenuItem
                  onSelect={() => onAction("rename", conversation)}
                >
                  <PencilLine size={14} />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-red-600 focus:text-red-600"
                  onSelect={() => onAction("delete", conversation)}
                >
                  <Trash2 size={14} />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
        {query.hasNextPage && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            disabled={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            {query.isFetchingNextPage && <Loader2 className="animate-spin" />}
            Load more conversations
          </Button>
        )}
      </div>
      <div className="shrink-0 border-t border-slate-200/70 p-4">
        <QuotaIndicator query={usage} />
      </div>
    </div>
  );
}
