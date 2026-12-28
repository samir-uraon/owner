
"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronDown,
  LoaderCircle,
  LogOut,
 
  Settings,
  ShieldAlert,
  Phone,
  LogIn,
  User,
} from "lucide-react";
import Image from "next/image";
 
import { ArrowLeft } from "lucide-react";




const categories = [
  {
    id: "clinic",
    title: "Clinic",
    description:
      "Doctor consultations, general OPD, dental, pediatric & skin care.",
    services: [
      "Doctor Consultation",
      "Dental Scaling",
      "Pediatric OPD",
      "Skin Care",
    ],
    icon: "🩺",
  },
  {
    id: "saloon",
    title: "Saloon",
    description: "Haircuts, beard grooming, styling, spas & treatments.",
    services: ["Haircut", "Beard Trim", "Hair Spa", "Head Massage"],
    icon: "💈",
  },
  {
    id: "beauty-parlour",
    title: "Beauty Parlour",
    description:
      "Facials, skin care, hair spa, manicure, pedicure & makeup.",
    services: [
      "Glow Facial",
      "Hair Spa",
      "Manicure",
      "Pedicure",
      "Threading",
    ],
    icon: "💄",
  },
  {
    id: "diagnostic-centre",
    title: "Diagnostic Centre",
    description:
      "Blood tests, health checkups, pathology panels & scan reports.",
    services: [
      "Complete Blood Count (CBC)",
      "Thyroid Profile",
      "Blood Sugar",
      "Lipid Profile",
    ],
    icon: "🧪",
  },
];

export default function BusinessCategorySelector() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [selectedCategory, setSelectedCategory] = useState("clinic");
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [error, setError] = useState("");
  const [navigating, setNavigating] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [checkingConfiguration, setCheckingConfiguration] = useState(true);

  const role = String(session?.user?.role || "").toLowerCase();

  const isAuthorized =
    status === "authenticated" &&
    !!session?.user &&
    role === "owner";

useEffect(() => {
  if (status === "loading") return;

  if (status === "unauthenticated" || role !== "owner") {
    router.replace("/signin");
    return;
  }

  let active = true;

  const checkConfiguration = async () => {
    try {
      setCheckingConfiguration(true);

      const response = await fetch(
        "/api/owner/configuration-status",
        {
          method: "GET",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const data = await response.json();

      if (!active) return;

      if (!response.ok || data.isConfigured !== true) {
        router.replace("/");
        return;
      }
    } catch (error) {
      console.error("Configuration check failed:", error);

      if (active) {
        router.replace("/");
      }
    } finally {
      if (active) {
        setCheckingConfiguration(false);
      }
    }
  };

  checkConfiguration();

  return () => {
    active = false;
  };
}, [status, role, router]);

  // Reset transient navigation state when the page becomes active again.
  useEffect(() => {
    const resetNavigation = () => {
      setNavigating(false);
      setIsProfileOpen(false);
    };

    window.addEventListener("pageshow", resetNavigation);
    window.addEventListener("popstate", resetNavigation);

    return () => {
      window.removeEventListener("pageshow", resetNavigation);
      window.removeEventListener("popstate", resetNavigation);
    };
  }, []);

  const userName =
    session?.user?.name ||
    session?.user?.email?.split("@")[0] ||
    "Business Owner";

  const initials = userName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 1)
    .toUpperCase();


const handleContinue = useCallback(() => {
  if (!isAuthorized || navigating || loggingOut) return;

  const category = categories.find(
    (item) => item.id === selectedCategory
  );

  if (!category) {
    setError("Please select a valid business category.");
    return;
  }

  setError("");
  setNavigating(true);

  router.push(`/owner/${category.id}/details`);
  setNavigating(false)
}, [
  isAuthorized,
  navigating,
  loggingOut,
  selectedCategory,
  router,
]);


  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setIsProfileOpen(false);

    try {
      await signOut({ callbackUrl: "/signin" });
    } catch {
      setError("Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  };

if (
  status === "loading" ||
  !isAuthorized ||
  checkingConfiguration
) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle
            className="h-8 w-8 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-500">
            Checking your account...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 font-sans">
    <header className="relative z-50 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6">

  {/* LEFT: BACK BUTTON */}
  <div className="flex items-center">
    <button
      onClick={() => {
        if (window.history.length > 1) {
          router.back();
        } else {
          router.push("/owner/dashboard");
        }
      }}
      className="group inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 hover:shadow-md active:scale-[0.97]"
    >
      <ArrowLeft
        size={18}
        className="transition-transform duration-200 group-hover:-translate-x-1"
      />
      Back
    </button>
  </div>

  {/* RIGHT: PROFILE */}
  <div className="flex items-center gap-3">
    <div className="relative">

      {/* PROFILE BUTTON */}
    <button
    type="button"
    onClick={() => setIsProfileOpen((previous) => !previous)}
    className={`group flex h-10 items-center gap-2 rounded-full border p-1 pr-2.5 transition-all duration-200 ${
      isProfileOpen
        ? "border-indigo-300 bg-indigo-200 shadow-sm"
        : "border-slate-200 bg-indigo-200 shadow-sm hover:border-indigo-300 hover:bg-indigo-300"
    }`}
    aria-expanded={isProfileOpen}
    aria-haspopup="true"
    aria-label="Open account menu"
  >
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 p-[2px]">
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white text-xs font-bold text-indigo-600">
        {session?.user?.image ? (
          <img
            src={session.user.image}
            alt={userName || "Profile"}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          initials
        )}
      </span>
    </span>

    <ChevronDown
      size={15}
      className={`text-slate-500 transition-transform duration-200 ${
        isProfileOpen ? "rotate-180 text-indigo-600" : ""
      }`}
    />
  </button>

      {/* PROFILE DROPDOWN */}
      {isProfileOpen && (
        <>
          {/* OUTSIDE CLICK */}
        

          <div className="absolute right-0 z-50 mt-3 w-[min(19rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xl shadow-slate-900/10 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-200">

            {/* PROFILE DETAILS */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4">
              <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-indigo-200/30 blur-2xl" />

              <div className="relative flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 via-indigo-500 to-blue-500 p-[2px] shadow-md">
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white text-base font-bold text-indigo-600">
                    {session?.user?.image ? (
                      <img
                        src={session.user.image}
                        alt={userName || "Profile"}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {userName}
                  </p>

                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {session?.user?.email || "No email available"}
                  </p>
                </div>
              </div>

              <div className="relative mt-3 space-y-2 border-t border-indigo-100/80 pt-3">
                <p className="flex items-center gap-2 truncate text-xs text-slate-600">
                  <Phone size={13} className="shrink-0 text-indigo-500" />
                  {session?.user?.phone ||
                    session?.user?.mobile ||
                    "No mobile number"}
                </p>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Business Owner
                </span>
              </div>
            </div>

            {/* DASHBOARD */}
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                router.push("/owner/dashboard");
              }}
              className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition-all duration-200 hover:bg-indigo-50 hover:text-indigo-700 active:scale-[0.98]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                <User size={17} />
              </span>
              Dashboard
              <ChevronDown
                size={14}
                className="ml-auto -rotate-90 text-slate-400"
              />
            </button>

            {/* SIGN IN */}
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                router.push("/signin");
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition-all duration-200 hover:bg-slate-100 active:scale-[0.98]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <LogIn size={17} />
              </span>
              Sign in
            </button>

            <div className="my-1 border-t border-slate-100" />

            {/* SIGN OUT */}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-red-600 transition-all duration-200 hover:bg-red-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-500">
                {loggingOut ? (
                  <LoaderCircle size={17} className="animate-spin" />
                ) : (
                  <LogOut size={17} />
                )}
              </span>
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </>
      )}
    </div>
  </div>
</header>
      
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 py-8 sm:px-6">
    

        <h1 className="text-center text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Select Your Business Category
        </h1>

        <p className="mb-8 mt-3 max-w-md text-center text-sm leading-6 text-slate-500">
          Welcome,{" "}
          <span className="font-semibold text-slate-800">
            {userName}
          </span>
          ! Choose a category to customize your business setup.
        </p>

        <div
          className="mb-7 grid w-full grid-cols-1 gap-4 sm:grid-cols-2"
          role="group"
          aria-label="Business categories"
        >
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  if (navigating || loggingOut) return;
                  setSelectedCategory(cat.id);
                  setError("");
                }}
                disabled={navigating || loggingOut}
                aria-pressed={isSelected}
                className={`relative flex min-h-64 flex-col justify-between rounded-2xl border-2 bg-white p-5 text-left transition-all duration-200 disabled:cursor-not-allowed ${
                  isSelected
                    ? "border-indigo-600 shadow-md shadow-indigo-600/10"
                    : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
                }`}
              >
                <div className="w-full">
                  <div className="mb-4 flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 text-xl">
                      {cat.icon}
                    </div>

                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white">
                        <Check size={13} />
                        Selected
                      </span>
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-slate-300" />
                    )}
                  </div>

                  <h2 className="mb-1 text-base font-bold text-slate-900">
                    {cat.title}
                  </h2>
                  <p className="text-xs leading-5 text-slate-500">
                    {cat.description}
                  </p>
                </div>

                <div className="mt-5 w-full border-t border-slate-100 pt-3">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Included Services
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.services.map((service) => (
                      <span
                        key={service}
                        className="rounded-md bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600"
                      >
                        {service}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex w-full max-w-md items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            <ShieldAlert size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleContinue}
          disabled={navigating || loggingOut}
          className="flex w-full max-w-md items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {navigating ? (
            <>
              <LoaderCircle size={18} className="animate-spin" />
              Opening Setup...
            </>
          ) : (
            <>
              Continue
              <ArrowRight size={17} />
            </>
          )}
        </button>
      </main>

      <footer className="px-4 py-6 text-center text-xs text-slate-400">
        ZERIY © 2026 · Made Simpler And Much Faster
      </footer>
    </div>
  );
}
