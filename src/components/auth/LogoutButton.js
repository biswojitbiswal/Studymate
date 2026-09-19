"use client";

import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { useQueryClient } from "@tanstack/react-query";

export default function LogoutButton() {
    const router = useRouter();
    const logout = useAuthStore((s) => s.logout);
    const queryClient = useQueryClient();
    async function doLogout() {
        await logout();
        queryClient.clear();
        router.replace("/signin");
        router.refresh();
    }

    return (
        <button onClick={doLogout} className="text-md text-blue-600 hover:cursor-pointer">
            Logout
        </button>
    );
}
