"use client";

import RequireAuth from "@/components/auth/RequireAuth";
import LogoutButton from "@/components/auth/LogoutButton";
import AdminSidebar from "@/components/layout/admin/AdminSidebar";
import AdminTopBar from "@/components/layout/admin/AdminTopBar";

export default function AdminLayout({ children }) {
  return (
    <RequireAuth role="ADMIN">
      <div data-admin-shell className="h-dvh flex overflow-hidden">
        <AdminSidebar />

        <div className="min-h-0 min-w-0 flex-1 flex flex-col">
          <div className="shrink-0">
            <AdminTopBar />
          </div>

          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-6 bg-slate-50">
            {children}
          </main>
        </div>
      </div>
    </RequireAuth>
  );
}
