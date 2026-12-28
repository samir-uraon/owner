import { Suspense } from "react";
import { connection } from "next/server";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex min-h-screen items-center justify-center bg-white">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-indigo-600" />
        <p className="text-sm font-medium text-gray-500">
          Please wait...
        </p>
      </div>
    </div>
  );
}

async function HomeRedirect() {
  await connection();

  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/signin");
  }

  const role = String(session.user.role || "").toLowerCase();

  if (role === "owner") redirect("/owner/dashboard");
  if (role === "doctor") redirect("/doctor/dashboard");
  if (role === "staff") redirect("/staff/dashboard");

  redirect("/signin");
}

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <HomeRedirect />
    </Suspense>
  );
}