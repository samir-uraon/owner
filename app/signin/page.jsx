import { Suspense } from "react";
import AuthContainer from "@/components/auth/AuthContainer";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-50">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        </div>
      }
    >
      <AuthContainer mode="login" initialTab="owner" />
    </Suspense>
  );
}