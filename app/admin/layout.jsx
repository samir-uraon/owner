import { Suspense } from "react";
import { connection } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";

import AdminLogin from "./AdminLogin";
import AdminDashboardLayout from "./AdminDashboardLayout";
import EnableNotifications from "@/components/EnableNotification";

export const instant = false;

// ============================================
// ADMIN LOADING
// ============================================

function AdminLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8f9fc]">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-violet-600 border-t-transparent" />
    </div>
  );
}

// ============================================
// ADMIN ACCESS CONTROL
// ============================================

async function AdminAccess({ children }) {
  // Allow dynamic request data
  await connection();

  // Get authenticated admin session
  const session = await getAdminSession();

  // If admin is not authenticated
  if (!session) {
    return <AdminLogin />;
  }

  // Authenticated admin
  return (
    <AdminDashboardLayout>
      {/* Admin notifications */}
      <EnableNotifications
        adminMode
        adminEmail={
          session?.user?.email || session?.email || ""
        }
      />

      {/* Admin pages */}
      {children}
    </AdminDashboardLayout>
  );
}

// ============================================
// ADMIN LAYOUT
// ============================================

export default function AdminLayout({ children }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminAccess>
        {children}
      </AdminAccess>
    </Suspense>
  );
}