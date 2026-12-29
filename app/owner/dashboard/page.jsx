
"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { toast } from "react-hot-toast";
import {
  Plus,
  Store,
  MapPin,
  ArrowUpRight,
  LogOut,
  RefreshCw,
  ChevronDown,
  Phone,
  LoaderCircle,
  Search,
  Building2,
  Stethoscope,
  Scissors,
  Sparkles,
  FlaskConical,
  CheckCircle2,
  AlertCircle,
  LogIn,
  Users,
  Network,
  User,
} from "lucide-react";
import EnableNotifications from "@/components/EnableNotification";

const CATEGORY_INFO = {
  clinic: {
    label: "Clinic",
    icon: Stethoscope,
    color: "bg-blue-50 text-blue-600",
  },
  saloon: {
    label: "Salon",
    icon: Scissors,
    color: "bg-pink-50 text-pink-600",
  },
  "beauty-parlour": {
    label: "Beauty Parlour",
    icon: Sparkles,
    color: "bg-purple-50 text-purple-600",
  },
  "diagnostic-centre": {
    label: "Diagnostic Centre",
    icon: FlaskConical,
    color: "bg-emerald-50 text-emerald-600",
  },
};

const BUSINESS_CACHE_TTL = 30 * 1000;

const businessCache = new Map();

async function fetchOwnerBusinesses(cacheKey, { force = false } = {}) {
  const existing = businessCache.get(cacheKey);

  if (
    !force &&
    existing?.data &&
    existing.expiresAt > Date.now()
  ) {
    return existing.data;
  }

  if (!force && existing?.promise) {
    return existing.promise;
  }

  const entry = {
    data: null,
    expiresAt: 0,
    promise: null,
  };

  const request = (async () => {
    const response = await fetch("/api/owner/business", {
      method: "GET",
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Could not load businesses."
      );
    }

    const businesses = Array.isArray(result.businesses)
      ? result.businesses
      : [];

    entry.data = businesses;
    entry.expiresAt = Date.now() + BUSINESS_CACHE_TTL;
    entry.promise = null;

    return businesses;
  })().catch((error) => {
    if (businessCache.get(cacheKey) === entry) {
      businessCache.delete(cacheKey);
    }

    throw error;
  });

  entry.promise = request;
  businessCache.set(cacheKey, entry);

  return request;
}

export default function OwnerDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [search, setSearch] = useState("");

  // OWNER CONFIGURATION STATUS
  const [isConfigured, setIsConfigured] = useState(false);
  const [configurationLoading, setConfigurationLoading] = useState(true);

  const userName = session?.user?.name || "Business Owner";
  const firstName = userName.trim().split(/\s+/)[0] || "there";

  const initials =
    userName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 1)
      .map((part) => part[0].toUpperCase())
      .join("") || "BO";

  // AUTHENTICATION CHECK
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/signin");
      return;
    }

    if (
      status === "authenticated" &&
      session?.user?.role !== "owner"
    ) {
      router.replace("/signin");
    }
  }, [status, router, session]);

  // FETCH LATEST OWNER CONFIGURATION STATUS
  useEffect(() => {
    if (status !== "authenticated") return;

    let isMounted = true;

    const fetchConfigurationStatus = async () => {
      setConfigurationLoading(true);
      setIsConfigured(false);

      try {
        const response = await fetch(
          "/api/owner/configuration-status",
          {
            method: "GET",
            cache: "no-store",
            credentials: "include",
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message ||
              result.error ||
              "Unable to check profile configuration."
          );
        }

        if (isMounted) {
          setIsConfigured(result.isConfigured === true);
        }
      } catch (err) {
        console.error("Configuration status error:", err);

        if (isMounted) {
          setIsConfigured(false);
        }
      } finally {
        if (isMounted) {
          setConfigurationLoading(false);
        }
      }
    };

    fetchConfigurationStatus();

    return () => {
      isMounted = false;
    };
  }, [status, session?.user?.id]);

  // BUSINESS CACHE KEY
  const cacheKey = `owner-businesses:${
    session?.user?.id || session?.user?.email || "unknown"
  }`;

  // LOAD BUSINESSES
  const loadBusinesses = useCallback(
    async ({ force = false } = {}) => {
      const cached = businessCache.get(cacheKey);

      if (
        !force &&
        cached?.data &&
        cached.expiresAt > Date.now()
      ) {
        setBusinesses(cached.data);
        setError("");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const data = await fetchOwnerBusinesses(cacheKey, {
          force,
        });

        setBusinesses(data);
      } catch (err) {
        setError(
          err.message || "Could not load businesses."
        );
      } finally {
        setLoading(false);
      }
    },
    [cacheKey]
  );

  useEffect(() => {
    if (status === "authenticated") {
      loadBusinesses();
    }
  }, [status, loadBusinesses]);

  // CHECK CONFIGURATION BEFORE CREATING BUSINESS
  const handleCreateBusiness = () => {
     
    if (configurationLoading) {
      toast.loading("Checking your profile configuration...", {
        id: "configuration-check",
      });
      return;
    }

    toast.dismiss("configuration-check");

    if (isConfigured !== true) {
      toast.error("Please complete your bank details setup to continue.");
      return;
    }

    router.push("/owner/select-category");
  };

  // OPEN VERIFIED BUSINESS
  const openBusiness = (business) => {
    if (
      !business?._id ||
      !business?.category ||
      business.isVerify !== true
    ) {
      return;
    }

    router.push(
      `/owner/profile?businessId=${encodeURIComponent(
        business._id
      )}&category=${encodeURIComponent(business.category)}`
    );
  };

  // LOGOUT
  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await signOut({ callbackUrl: "/signin" });
    } finally {
      setLoggingOut(false);
    }
  };

  // SEARCH BUSINESSES
  const filteredBusinesses = businesses.filter((business) => {
    const query = search.trim().toLowerCase();

    if (!query) return true;

    return [
      business.businessName,
      business.name,
      business.categoryName,
      business.category,
      business.city,
      business.address,
    ].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );
  });

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoaderCircle
          className="animate-spin text-indigo-600"
          size={26}
        />
        <span className="ml-3 text-sm font-medium text-slate-500">
          Preparing your dashboard...
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900">

      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 shadow-[0_2px_15px_rgba(15,23,42,0.03)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:h-[70px] sm:gap-4 sm:px-6 lg:px-8">

          {/* LOGO */}
          <button
            type="button"
            onClick={() => router.push("/owner/dashboard")}
            className="group flex min-w-0 shrink items-center gap-2 sm:gap-2.5"
            aria-label="Zeriy dashboard"
          >
            <Image
              src="/logo.png"
              alt="Zeriy"
              width={35}
              height={35}
              priority
              className="h-11 w-11 shrink-0 rounded-lg object-contain transition-transform duration-300 group-hover:scale-105 sm:h-11 sm:w-11 sm:rounded-xl"
            />

            <div className="min-w-0 text-left">
              <h1 className="bg-gradient-to-r from-[#102687] via-[#12266b] to-[#2563EB] bg-clip-text text-[21px] font-black leading-tight tracking-[-0.8px] text-transparent sm:text-2xl">
                Zeriy Owner
              </h1>

              <p className="text-[9px] tracking-[0.08em] text-slate-400">
                Made Simpler & Much Faster
              </p>
            </div>
          </button>

          {/* ACTIONS */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-5">

            {/* TEAM MEMBERS */}
            <button
              type="button"
              onClick={() => router.push("/owner/team-members")}
              title="Team Members"
              aria-label="Team Members"
              className="group inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/15 transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-lg hover:shadow-indigo-500/25 active:translate-y-0 active:scale-[0.97] sm:px-4"
            >
              <Network
                size={17}
                className="transition-transform duration-300 group-hover:scale-110"
              />
              <span className="hidden sm:inline">
                Team Members
              </span>
            </button>

            {/* ACCOUNT MENU */}
            <div className="relative">

              {/* PROFILE TRIGGER */}
              <button
                type="button"
                onClick={() =>
                  setProfileOpen((previous) => !previous)
                }
                className={`group flex h-10 items-center gap-2 rounded-full border p-1 pr-2.5 transition-all duration-200 ${
                  profileOpen
                    ? "border-indigo-300 bg-indigo-50 shadow-sm"
                    : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50"
                }`}
                aria-expanded={profileOpen}
                aria-haspopup="true"
                aria-label="Open account menu"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 p-[1px]">
                  <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-gray-200 text-xs font-bold text-indigo-600">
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
                    profileOpen
                      ? "rotate-180 text-indigo-600"
                      : ""
                  }`}
                />
              </button>

              {/* DROPDOWN */}
              {profileOpen && (
                <div className="absolute right-0 top-full z-50 mt-3 w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl shadow-slate-900/10 animate-in fade-in slide-in-from-top-2 duration-200">

                  {/* USER INFORMATION */}
                  <div className="relative overflow-hidden rounded-xl border border-indigo-100/70 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4">

                    <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-indigo-200/30 blur-2xl" />

                    <div className="relative flex items-center gap-3">

                      {/* AVATAR */}
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 via-indigo-500 to-blue-500 p-[2px] shadow-md shadow-indigo-500/20">
                        <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white text-sm font-bold text-indigo-600">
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

                      {/* NAME AND EMAIL */}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {userName}
                        </p>

                        <p className="mt-1 truncate text-xs text-slate-500">
                          {session?.user?.email || "No email available"}
                        </p>

                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Business Owner
                        </span>
                      </div>
                    </div>

                    {/* PHONE */}
                    <div className="relative mt-3 flex items-center gap-2 border-t border-indigo-100 pt-3">
                      <Phone
                        size={13}
                        className="shrink-0 text-indigo-500"
                      />
                      <p className="truncate text-xs font-medium text-slate-600">
                        {session?.user?.phone ||
                          session?.user?.mobile ||
                          "No mobile number"}
                      </p>
                    </div>
                  </div>

                  {/* MENU LABEL */}
                  <div className="px-3 pb-1 pt-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Account
                    </p>
                  </div>

                  {/* PROFILE */}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      router.push("/owner/edit");
                    }}
                    className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition-all duration-200 hover:bg-indigo-50 hover:text-indigo-700 active:scale-[0.98]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100">
                      <User size={17} />
                    </span>

                    <span className="flex-1 text-left">
                      My Profile
                    </span>

                    <ChevronDown
                      size={15}
                      className="-rotate-90 text-slate-300 transition-transform group-hover:-translate-x-0.5 group-hover:text-indigo-500"
                    />
                  </button>

                  {/* SIGN IN */}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      router.push("/signin");
                    }}
                    className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition-all duration-200 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors group-hover:bg-slate-200">
                      <LogIn size={17} />
                    </span>

                    <span className="flex-1 text-left">
                      Sign in
                    </span>
                  </button>

                  <div className="mx-2 my-2 border-t border-slate-100" />

                  {/* SIGN OUT */}
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-red-600 transition-all duration-200 hover:bg-red-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-500 transition-colors group-hover:bg-red-100">
                      {loggingOut ? (
                        <LoaderCircle
                          size={17}
                          className="animate-spin"
                        />
                      ) : (
                        <LogOut size={17} />
                      )}
                    </span>

                    <span className="flex-1 text-left">
                      {loggingOut ? "Signing out..." : "Sign out"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MAIN */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">

        {/* WELCOME SECTION */}
        <section className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 p-6 text-white shadow-xl shadow-indigo-200/50 sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border-[35px] border-white/10" />
          <div className="pointer-events-none absolute -bottom-24 right-36 h-48 w-48 rounded-full bg-violet-400/20 blur-3xl" />

          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-indigo-50">
              <Sparkles size={14} />
              Your business workspace
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Welcome back, {firstName}!
            </h1>

            <p className="mt-3 max-w-lg text-sm leading-6 text-indigo-100 sm:text-base">
              Everything you manage, all in one place. Open a business to
              view its details and continue setting it up.
            </p>

            {/* CREATE BUSINESS */}
            <button
              type="button"
              onClick={handleCreateBusiness}
              disabled={configurationLoading}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-indigo-700 transition hover:-translate-y-0.5 hover:bg-indigo-50 disabled:cursor-wait disabled:opacity-70"
            >
              {configurationLoading ? (
                <LoaderCircle size={17} className="animate-spin" />
              ) : (
                <Plus size={17} />
              )}

              {configurationLoading
                ? "Checking profile..."
                : "Create a business"}

              {!configurationLoading && (
                <ArrowUpRight size={16} />
              )}
            </button>
          </div>
        </section>

        {/* BUSINESS HEADING */}
        <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-indigo-600">
              WORKSPACE
            </p>

            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              My businesses
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Manage and access all your business profiles.
            </p>
          </div>

          <button
            onClick={() => loadBusinesses({ force: true })}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </section>

        {/* STATISTICS */}
        <section className="mb-6 grid gap-4 sm:grid-cols-2">

          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-100">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Building2 size={23} />
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Total businesses
              </p>

              <p className="mt-0.5 text-2xl font-extrabold">
                {loading ? "—" : businesses.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-100">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={23} />
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Setup completed
              </p>

              <p className="mt-0.5 text-2xl font-extrabold">
                {loading
                  ? "—"
                  : businesses.filter(
                      (business) => business.setupCompleted
                    ).length}
              </p>
            </div>
          </div>
        </section>

        {/* ERROR */}
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle
              size={19}
              className="mt-0.5 shrink-0"
            />

            <div className="flex-1">
              <p className="font-semibold">
                Unable to load businesses
              </p>

              <p className="mt-1">{error}</p>

              <button
                onClick={() => loadBusinesses()}
                className="mt-2 font-bold underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* SEARCH */}
        {!loading && businesses.length > 0 && (
          <div className="relative mb-5">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by business name, category, or city..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
            />
          </div>
        )}

        {/* LOADING */}
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-56 animate-pulse rounded-3xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : businesses.length === 0 ? (

          /* EMPTY STATE */
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Store size={29} />
            </div>

            <h3 className="mt-5 text-lg font-bold">
              Your workspace is empty
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
              Add your first business to manage its details and get started
              with Zeriy.
            </p>

            <button
              type="button"
              onClick={handleCreateBusiness}
              disabled={configurationLoading}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
            >
              {configurationLoading ? (
                <LoaderCircle size={17} className="animate-spin" />
              ) : (
                <Plus size={17} />
              )}

              {configurationLoading
                ? "Checking profile..."
                : "Add your first business"}
            </button>
          </div>

        ) : filteredBusinesses.length === 0 ? (

          /* NO SEARCH RESULTS */
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
            <Search
              className="mx-auto text-slate-400"
              size={25}
            />

            <p className="mt-3 font-semibold">
              No matching businesses
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Try another name, category, or city.
            </p>
          </div>

        ) : (

          /* BUSINESS CARDS */
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredBusinesses.map((business) => {
              const category = CATEGORY_INFO[business.category] || {
                label: business.categoryName || "Business",
                icon: Store,
                color: "bg-slate-100 text-slate-600",
              };

              const CategoryIcon = category.icon;

              const isVerified = business.isVerify === true;

              const teamCount = String(
                business.category
              ).toLowerCase().includes("clinic")
                ? business.doctors?.length ?? 0
                : business.teamMembers?.length ??
                  business.staff?.length ??
                  0;

              return (
                <button
                  key={`${business.category}-${business._id}`}
                  type="button"
                  disabled={!isVerified}
                  onClick={() => openBusiness(business)}
                  className={`group relative flex min-w-0 items-stretch gap-3 overflow-hidden rounded-2xl border p-3 text-left shadow-sm transition-all duration-300 sm:gap-4 sm:p-4 ${
                    isVerified
                      ? "border-slate-200 bg-white hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-100/60 focus:outline-none focus:ring-4 focus:ring-indigo-100"
                      : "cursor-not-allowed border-amber-200 bg-amber-50/30 opacity-80"
                  }`}
                >

                  {/* HOVER BACKGROUND */}
                  {isVerified && (
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-50/0 via-transparent to-violet-50/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                  )}

                  {/* BUSINESS IMAGE */}
                  <div className="relative h-36 w-28 shrink-0 self-start overflow-hidden rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 sm:h-40 sm:w-36">
                    {business.imageUrl ? (
                      <img
                        src={business.imageUrl}
                        alt={
                          business.businessName ||
                          business.name ||
                          "Business"
                        }
                        loading="lazy"
                        className={`h-full w-full object-cover ${
                          isVerified
                            ? "transition-transform duration-500 group-hover:scale-110"
                            : "grayscale-[20%]"
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <CategoryIcon
                          size={34}
                          className="text-indigo-500"
                        />
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/10 to-transparent" />
                  </div>

                  {/* BUSINESS DETAILS */}
                  <div className="relative flex min-h-36 min-w-0 flex-1 flex-col sm:min-h-40">

                    {/* TOP ROW */}
                    <div className="flex min-w-0 items-start justify-between gap-2">

                      {/* CATEGORY */}
                      <span
                        className={`inline-flex max-w-[75%] min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-bold tracking-wide sm:text-[11px] ${category.color}`}
                      >
                        <CategoryIcon
                          size={12}
                          className="shrink-0"
                        />

                        <span className="truncate">
                          {category.label || "Business"}
                        </span>
                      </span>

                      {/* VERIFICATION BADGE */}
                      {isVerified ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 size={12} />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-100 px-2 py-1.5 text-[10px] font-bold text-amber-700">
                          <AlertCircle size={12} />
                          Under Process
                        </span>
                      )}
                    </div>

                    {/* BUSINESS NAME */}
                    <h3
                      className="mt-3 line-clamp-2 break-words text-sm font-bold leading-5 tracking-tight text-slate-900 sm:text-base sm:leading-6"
                      title={
                        business.businessName ||
                        business.name ||
                        "Unnamed business"
                      }
                    >
                      {business.businessName ||
                        business.name ||
                        "Unnamed business"}
                    </h3>

                    {/* ADDRESS */}
                    <div className="mt-2 flex min-w-0 items-start gap-1.5">
                      <MapPin
                        size={14}
                        className="mt-0.5 shrink-0 text-indigo-500"
                      />

                      <p className="line-clamp-2 break-words text-xs leading-5 text-slate-500">
                        {business.city ||
                          business.address ||
                          "Location not provided"}
                      </p>
                    </div>

                    {/* TEAM INFORMATION */}
                    <div className="mt-2 flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Users
                        size={14}
                        className="shrink-0 text-indigo-500"
                      />

                      <span className="truncate">
                        {teamCount}{" "}
                        {String(business.category)
                          .toLowerCase()
                          .includes("clinic")
                          ? teamCount === 1
                            ? "Doctor"
                            : "Doctors"
                          : teamCount === 1
                            ? "Staff member"
                            : "Staff members"}
                      </span>
                    </div>

                    {/* BOTTOM STATUS */}
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3">

                      {isVerified ? (
                        <>
                          {/* SETUP STATUS */}
                          <span
                            className={`inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold sm:text-xs ${
                              business.setupCompleted
                                ? "text-emerald-600"
                                : "text-amber-600"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                business.setupCompleted
                                  ? "bg-emerald-500"
                                  : "bg-amber-500"
                              }`}
                            />

                            <span className="truncate">
                              {business.setupCompleted
                                ? "Setup completed"
                                : "Continue setup"}
                            </span>
                          </span>

                          {/* VIEW DETAILS */}
                          <span className="shrink-0 text-[10px] font-semibold text-slate-400 transition-colors group-hover:text-indigo-600 sm:text-xs">
                            View details
                          </span>
                        </>
                      ) : (
                        <div className="flex w-full items-center justify-center gap-2 text-xs font-semibold text-amber-700">
                          <LoaderCircle
                            size={14}
                            className="animate-spin"
                          />

                          Waiting for admin verification
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* FOOTER */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Zeriy</span>
          <span>Made Simpler &amp; Much Faster</span>
        </footer>
      </main>

      <EnableNotifications />
    </div>
  );
}
