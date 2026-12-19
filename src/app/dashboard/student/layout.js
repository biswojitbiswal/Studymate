"use client";

import RequireAuth from "@/components/auth/RequireAuth";
import Sidebar from "@/components/layout/student/Sidebar";
import TopBar from "@/components/layout/student/Topbar";
import BottomNav from "@/components/layout/student/BottomBar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Sparkles } from "lucide-react";

export default function StudentLayout({ children }) {
  const isAssistant = usePathname().startsWith(
    "/dashboard/student/study-assistant",
  );
  return (
    <RequireAuth role="STUDENT">
      <TooltipProvider delayDuration={200}>
        <div className="h-dvh flex flex-col bg-slate-50 overflow-hidden">
          <TopBar />

          <div className="flex flex-1 overflow-hidden">
            <div className="hidden md:block">
              <Sidebar />
            </div>

            <main
              className={
                isAssistant
                  ? "min-w-0 flex-1 overflow-hidden pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0"
                  : "min-w-0 flex-1 overflow-y-auto p-4 md:p-6 pb-24"
              }
            >
              {children}
            </main>
          </div>

          <BottomNav />
          {!isAssistant && (
            <Link
              href="/dashboard/student/study-assistant"
              aria-label="Open Study Assistant"
              title="Study Assistant"
              className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-90 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/25 transition hover:-translate-y-1 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 md:bottom-12 md:right-16"
            >
              <Sparkles size={26} aria-hidden="true" />
            </Link>
          )}
        </div>
      </TooltipProvider>
    </RequireAuth>
  );
}
