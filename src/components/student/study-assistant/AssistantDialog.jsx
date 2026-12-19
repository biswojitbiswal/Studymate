"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export default function AssistantDialog({
  open,
  onOpenChange,
  title,
  description,
  drawer = false,
  children,
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[150] bg-slate-950/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={
            drawer
              ? "fixed inset-y-0 left-0 z-[151] flex w-[min(88vw,320px)] flex-col bg-slate-50 shadow-2xl outline-none"
              : "fixed left-1/2 top-1/2 z-[151] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border bg-white p-6 shadow-2xl outline-none"
          }
        >
          <Dialog.Title
            className={
              drawer ? "sr-only" : "pr-8 text-lg font-semibold text-slate-900"
            }
          >
            {title}
          </Dialog.Title>
          <Dialog.Description
            className={
              drawer ? "sr-only" : "mt-2 text-sm leading-relaxed text-slate-500"
            }
          >
            {description}
          </Dialog.Description>
          <Dialog.Close
            className="absolute right-3 top-3 z-10 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="Close dialog"
          >
            <X size={18} />
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
