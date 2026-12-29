"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  UserRound,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Clock,
  Eye,
  EyeOff,
  ShieldCheck,
  X,
  Mail,
  Phone,
  CalendarDays,
  CreditCard,
  Bell,
  Building2,
  Store,
  Check,
  XCircle,
  AlertCircle,
  LoaderCircle,
  Ban,
  Power,
} from "lucide-react";
import { toast } from "react-hot-toast";

// ==========================================
// HELPERS
// ==========================================

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFieldLabel(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function maskSensitiveValue(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const stringValue = String(value);

  if (stringValue.length <= 4) {
    return "•".repeat(stringValue.length);
  }

  return (
    "•".repeat(Math.min(stringValue.length - 4, 12)) +
    stringValue.slice(-4)
  );
}

function getUpiValue(upi) {
  if (typeof upi === "string") return upi;

  return upi?.upiId || upi?.vpa || "";
}

// ==========================================
// DETAIL COMPONENTS
// ==========================================

function DetailItem({ label, value, icon: Icon }) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
      <div className="flex items-center gap-2 text-gray-400">
        {Icon && <Icon size={14} />}

        <p className="text-[10px] font-bold uppercase tracking-wider">
          {label}
        </p>
      </div>

      <div className="mt-2 break-words text-sm font-semibold text-gray-800">
        {value === null || value === undefined || value === ""
          ? "—"
          : value}
      </div>
    </div>
  );
}

function StatusItem({ label, enabled }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
      <span className="text-sm font-semibold text-gray-700">
        {label}
      </span>

      <span
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
          enabled
            ? "bg-green-50 text-green-700"
            : "bg-gray-100 text-gray-500"
        }`}
      >
        {enabled ? <CheckCircle size={13} /> : <Clock size={13} />}
        {enabled ? "Enabled" : "Disabled"}
      </span>
    </div>
  );
}

function DetailSection({ title, icon: Icon, children }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
          <Icon size={17} />
        </div>

        <h3 className="text-sm font-bold text-gray-900">
          {title}
        </h3>
      </div>

      {children}
    </section>
  );
}

// ==========================================
// DYNAMIC BUSINESS DETAILS
// ==========================================

function BusinessValue({ value, fieldName = "" }) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-gray-400">—</span>;
  }

  const isUrl =
    typeof value === "string" &&
    /^https?:\/\/\S+$/i.test(value.trim());

  const imageField =
    /image|photo|picture|avatar|logo|thumbnail|banner|signature/i.test(
      fieldName
    );

  const isImageUrl =
    isUrl &&
    (imageField ||
      /\.(jpg|jpeg|png|gif|webp|avif|svg|bmp)(\?.*)?(#.*)?$/i.test(
        value.trim()
      ) ||
      /[?&](format|fm)=(jpg|jpeg|png|gif|webp|avif)/i.test(
        value.trim()
      ));

  if (isImageUrl) {
    return (
      <div className="mt-2">
        <a
          href={value.trim()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block"
        >
          <img
            src={value.trim()}
            alt={formatFieldLabel(fieldName || "Image")}
            loading="lazy"
            className="h-28 w-28 rounded-lg border border-gray-200 bg-gray-50 object-cover"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        </a>
      </div>
    );
  }

  if (typeof value === "boolean") {
    return (
      <span
        className={
          value
            ? "font-semibold text-green-700"
            : "font-semibold text-gray-500"
        }
      >
        {value ? "Yes" : "No"}
      </span>
    );
  }

  if (Array.isArray(value)) {
    if (!value.length) {
      return <span className="text-gray-400">No records</span>;
    }

    if (
      fieldName.toLowerCase() === "coordinates" &&
      value.length >= 2
    ) {
      const longitude = Number(value[0]);
      const latitude = Number(value[1]);

      if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
      ) {
        return (
          <div className="space-y-2">
            <p className="text-sm font-medium text-black">
              {latitude}, {longitude}
            </p>

            <a
              href={`https://www.google.com/maps?q=${latitude},${longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800 hover:underline"
            >
              Open in Google Maps
            </a>
          </div>
        );
      }
    }

    return (
      <div className="space-y-2">
        {value.map((item, index) => (
          <div
            key={index}
            className="rounded-lg border border-gray-100 bg-white p-3"
          >
            <BusinessValue value={item} fieldName={fieldName} />
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value).filter(
      ([key]) => !["_id", "__v"].includes(key)
    );

    const latitudeEntry = entries.find(([key]) =>
      ["lat", "latitude"].includes(key.toLowerCase())
    );

    const longitudeEntry = entries.find(([key]) =>
      ["lng", "lon", "long", "longitude"].includes(
        key.toLowerCase()
      )
    );

    const latitude = latitudeEntry
      ? Number(latitudeEntry[1])
      : NaN;

    const longitude = longitudeEntry
      ? Number(longitudeEntry[1])
      : NaN;

    const hasCoordinates =
      latitudeEntry &&
      longitudeEntry &&
      String(latitudeEntry[1]).trim() !== "" &&
      String(longitudeEntry[1]).trim() !== "" &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180;

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {entries.map(([key, nestedValue]) => (
            <div
              key={key}
              className="min-w-0 rounded-lg bg-white p-3"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {formatFieldLabel(key)}
              </p>

              <div className="mt-1 break-words text-sm font-medium text-gray-700">
                <BusinessValue
                  value={nestedValue}
                  fieldName={key}
                />
              </div>
            </div>
          ))}
        </div>

        {hasCoordinates && (
          <div className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-md font-semibold text-black">
              Location Coordinates
            </p>

            <p className="mt-1 text-sm text-black">
              Latitude: {latitude}
            </p>

            <p className="text-sm text-black">
              Longitude: {longitude}
            </p>

            <a
              href={`https://www.google.com/maps?q=${latitude},${longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800 hover:underline"
            >
              Open in Google Maps
            </a>
          </div>
        )}
      </div>
    );
  }

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(value)
  ) {
    return <>{formatDate(value)}</>;
  }

  if (
    isUrl &&
    /google\.[^/]+\/maps|maps\.app\.goo\.gl|maps\.google\.[^/]+/i.test(
      value
    )
  ) {
    return (
      <a
        href={value.trim()}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-blue-600 underline underline-offset-2"
      >
        Open in Google Maps
      </a>
    );
  }

  return <>{String(value)}</>;
}

// ==========================================
// BUSINESS RECORD
// ==========================================

function BusinessRecord({ item }) {
  const details = item?.details;

  const businessName =
    details?.businessName ||
    details?.name ||
    details?.clinicName ||
    details?.salonName ||
    details?.parlourName ||
    details?.centerName ||
    `Business ${item?.index ?? ""}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <Building2 size={20} />
          </div>

          <div className="min-w-0">
            <h4 className="break-words text-sm font-bold text-gray-900">
              {businessName}
            </h4>

            <p className="mt-1 text-xs text-gray-500">
              {item.collection || "Unknown collection"}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
            item.found
              ? "bg-green-50 text-green-700"
              : "bg-red-50 text-red-700"
          }`}
        >
          {item.found ? <Check size={13} /> : <XCircle size={13} />}
          {item.found ? "Record Found" : "Record Not Found"}
        </span>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
            Business ID
          </p>

          <p className="mt-1 break-all text-xs font-medium text-gray-600">
            {item.businessId || "—"}
          </p>
        </div>

        {item.found && details ? (
          <div className="space-y-3 border-t border-gray-100 pt-3">
            <p className="text-xs font-bold uppercase tracking-wider text-violet-600">
              Business Information
            </p>

            <BusinessValue value={details} />
          </div>
        ) : (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
            {item.message || "Unable to retrieve this business record."}
          </div>
        )}
      </div>
    </div>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function AdminOwnersPage() {
  const [owners, setOwners] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
    limit: 20,
  });

  const [loading, setLoading] = useState(true);

  // DOCTOR / STAFF LOOKUP

  const [lookupType, setLookupType] = useState("doctor");
  const [lookupId, setLookupId] = useState("");

  // MODAL STATES

  const [selectedOwner, setSelectedOwner] = useState(null);
  const [selectedAccountType, setSelectedAccountType] = useState("owner");

  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  // SUSPEND / ACTIVATE STATE

  const [statusUpdating, setStatusUpdating] = useState(false);
  const [showStatusConfirmation, setShowStatusConfirmation] =
    useState(false);
  const [statusTargetOwner, setStatusTargetOwner] = useState(null);

  // PAYMENT DETAILS VISIBILITY

  const [visibleBankAccounts, setVisibleBankAccounts] = useState({});
  const [visibleUpiIds, setVisibleUpiIds] = useState({});

  const toggleBankAccount = (accountKey) => {
    setVisibleBankAccounts((previous) => ({
      ...previous,
      [accountKey]: !previous[accountKey],
    }));
  };

  const toggleUpi = (upiKey) => {
    setVisibleUpiIds((previous) => ({
      ...previous,
      [upiKey]: !previous[upiKey],
    }));
  };

  // ==========================================
  // LOAD OWNERS
  // ==========================================

  const loadOwners = useCallback(async () => {
    try {
      setLoading(true);

      const params = new URLSearchParams({
        search: search.trim(),
        page: String(page),
        limit: "20",
      });

      const response = await fetch(
        `/api/admin/owners?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load owners.");
      }

      setOwners(Array.isArray(data.owners) ? data.owners : []);

      setPagination(
        data.pagination || {
          page,
          totalPages: 1,
          total: 0,
          limit: 20,
        }
      );
    } catch (error) {
      console.error("Load owners error:", error);
      toast.error(error.message || "Unable to load owners.");
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      loadOwners();
    }, 300);

    return () => clearTimeout(timeout);
  }, [loadOwners]);

  // ==========================================
  // LOAD ACCOUNT DETAILS
  // ==========================================

  const loadOwnerDetails = async (accountId, type = "owner") => {
    const id = String(accountId || "").trim();

    if (!id) {
      toast.error("Please enter a MongoDB ID.");
      return;
    }

    setSelectedOwner(null);
    setSelectedAccountType(type);
    setDetailsError("");
    setDetailsLoading(true);

    setVisibleBankAccounts({});
    setVisibleUpiIds({});

    try {
      const params = new URLSearchParams({
        id,
        type,
      });

      const response = await fetch(
        `/api/admin/owners?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to load account details."
        );
      }

      const account = data.owner || data.member || null;

      if (!account) {
        throw new Error("Account details were not found.");
      }

      const accountType = String(
        account.accountType || type
      ).toLowerCase();

      setSelectedAccountType(accountType);
      setSelectedOwner(account);
    } catch (error) {
      console.error("Account details error:", error);

      setDetailsError(
        error.message || "Unable to load account details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  // ==========================================
  // SUSPEND / ACTIVATE OWNER
  // ==========================================

  async function handleOwnerStatusChange() {
    const targetOwner = statusTargetOwner || selectedOwner;
    if (statusUpdating || !targetOwner) return;

    const accountId = targetOwner?._id || targetOwner?.id;

    if (
      !accountId ||
      !/^[a-fA-F0-9]{24}$/.test(String(accountId))
    ) {
      toast.error("Invalid owner ID. Please refresh the page.");
      return;
    }

    // Missing isActive means Active.
    const currentlyActive = targetOwner.isActive !== false;
    const action = currentlyActive ? "suspend" : "activate";

    try {
      setStatusUpdating(true);

      const response = await fetch("/api/admin/owners", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: String(accountId),
          type: "owner",
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update owner status."
        );
      }

      setShowStatusConfirmation(false);
      setStatusTargetOwner(null);

      toast.success(
        data.message ||
          (data.isActive
            ? "Owner activated successfully."
            : "Owner suspended successfully.")
      );

      // Refresh owner list and modal details if this owner is currently open.
      const tasks = [loadOwners()];
      if (
        selectedOwner &&
        String(selectedOwner._id || selectedOwner.id) ===
          String(accountId)
      ) {
        tasks.push(loadOwnerDetails(accountId, "owner"));
      }
      await Promise.all(tasks);
    } catch (error) {
      console.error("Owner status update error:", error);

      toast.error(
        error.message || "Unable to update owner status."
      );
    } finally {
      setStatusUpdating(false);
    }
  }

  // ==========================================
  // CLOSE MODAL
  // ==========================================

  const closeModal = () => {
    if (statusUpdating) return;

    setShowStatusConfirmation(false);
    setStatusTargetOwner(null);
    setSelectedOwner(null);
    setDetailsError("");
    setDetailsLoading(false);

    setVisibleBankAccounts({});
    setVisibleUpiIds({});
  };

  // ==========================================
  // ESCAPE KEY
  // ==========================================

  useEffect(() => {
    if (
      !selectedOwner &&
      !detailsLoading &&
      !detailsError &&
      !showStatusConfirmation
    ) {
      return;
    }

    const handleEscape = (event) => {
      if (event.key !== "Escape") return;

      // Close confirmation first.
      if (showStatusConfirmation) {
        if (!statusUpdating) {
          setShowStatusConfirmation(false);
          setStatusTargetOwner(null);
        }

        return;
      }

      closeModal();
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [
    selectedOwner,
    detailsLoading,
    detailsError,
    statusUpdating,
    showStatusConfirmation,
  ]);

  // ==========================================
  // STATISTICS
  // ==========================================

  const verifiedCount = owners.filter(
    (owner) => owner.isVerified === true
  ).length;

  const pendingCount = owners.filter(
    (owner) => owner.isVerified !== true
  ).length;

  const configuredCount = owners.filter(
    (owner) => owner.isConfigured === true
  ).length;

  const totalPages = Math.max(
    1,
    Number(pagination.totalPages) || 1
  );

  const changePage = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages) return;

    setPage(nextPage);
  };

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="min-h-screen bg-gray-50/70 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* PAGE HEADER */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <UserRound size={21} strokeWidth={2.2} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">
                Account Management
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage business owners, doctors and staff accounts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadOwners}
            disabled={loading}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              size={15}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* OWNER STATISTICS */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Total Owners",
              value: pagination.total ?? owners.length,
              icon: UserRound,
              color: "text-gray-900",
              iconColor: "text-violet-600",
              bg: "bg-violet-50",
            },
            {
              label: "Verified",
              value: verifiedCount,
              icon: CheckCircle,
              color: "text-green-600",
              iconColor: "text-green-600",
              bg: "bg-green-50",
            },
            {
              label: "Pending Verification",
              value: pendingCount,
              icon: Clock,
              color: "text-amber-600",
              iconColor: "text-amber-600",
              bg: "bg-amber-50",
            },
            {
              label: "Configured",
              value: configuredCount,
              icon: ShieldCheck,
              color: "text-blue-600",
              iconColor: "text-blue-600",
              bg: "bg-blue-50",
            },
          ].map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-sm transition duration-200 hover:border-gray-300 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      {stat.label}
                    </p>

                    <p
                      className={`mt-2 text-2xl font-bold tracking-tight ${stat.color}`}
                    >
                      {stat.value}
                    </p>
                  </div>

                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${stat.bg} ${stat.iconColor}`}
                  >
                    <Icon size={20} strokeWidth={2} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* DOCTOR / STAFF LOOKUP */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <UserRound size={20} />
            </div>

            <div>
              <h2 className="text-base font-bold text-gray-900">
                Doctor & Staff Lookup
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                Find doctor or staff account details using their MongoDB ID.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <select
              value={lookupType}
              onChange={(event) => setLookupType(event.target.value)}
              className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-700 outline-none focus:border-violet-400 sm:w-44"
            >
              <option value="doctor">Doctor</option>
              <option value="staff">Staff</option>
            </select>

            <input
              type="text"
              value={lookupId}
              onChange={(event) => setLookupId(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  loadOwnerDetails(lookupId, lookupType);
                }
              }}
              placeholder="Enter doctor or staff MongoDB ID"
              className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-violet-400 focus:bg-white"
            />

            <button
              type="button"
              onClick={() => loadOwnerDetails(lookupId, lookupType)}
              disabled={detailsLoading || !lookupId.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Search size={16} />
              Find Account
            </button>
          </div>
        </div>

        {/* OWNERS TABLE */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Registered Owners
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                Search owners and view their complete details.
              </p>
            </div>

            <div className="relative w-full sm:max-w-sm">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search name, email or phone..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-violet-400 focus:bg-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-gray-50 text-[11px] uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">
                    Owner Details
                  </th>
                  <th className="px-5 py-4 font-semibold">Phone</th>
                  <th className="px-5 py-4 font-semibold">
                    Registration
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Verification
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Configuration
                  </th>
                  <th className="px-5 py-4 font-semibold">
                    Account Status
                  </th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <LoaderCircle
                        size={28}
                        className="mx-auto animate-spin text-violet-600"
                      />

                      <p className="mt-3 text-sm font-medium text-gray-500">
                        Loading owners...
                      </p>
                    </td>
                  </tr>
                ) : owners.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <UserRound
                        size={30}
                        className="mx-auto text-gray-300"
                      />

                      <p className="mt-3 text-sm font-semibold text-gray-600">
                        No owners found
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Try searching with another name, email or phone.
                      </p>
                    </td>
                  </tr>
                ) : (
                  owners.map((owner) => {
                    const suspended = owner.isActive === false;
                    const verified = owner.isVerified === true;
                    const phoneVerified = owner.deliveryMethod === "sms" && owner.isVerified === true;
                    const configured = owner.isConfigured === true;
                    const busy =
                      statusUpdating &&
                      String(
                        (statusTargetOwner || selectedOwner)?._id
                      ) === String(owner._id);

                    return (
                      <tr
                        key={owner._id}
                        className="transition hover:bg-gray-50/70"
                      >
                        {/* OWNER DETAILS */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            {owner.image ? (
                              <img
                                src={owner.image}
                                alt={owner.name || "Owner"}
                                className="h-10 w-10 shrink-0 rounded-full border border-gray-100 object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-50 font-bold text-violet-600">
                                {(owner.name || owner.email || "O")
                                  .charAt(0)
                                  .toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <p className="truncate font-semibold text-gray-900">
                                {owner.name || "Unnamed Owner"}
                              </p>
                              <p className="mt-1 flex items-center gap-1 truncate text-xs text-gray-400">
                                <Mail size={12} />
                                {owner.email || "No email"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* PHONE */}
                        <td className="px-5 py-4">
                          <div>
                            <span className="flex items-center gap-2 text-gray-600">
                              <Phone
                                size={14}
                                className="text-gray-400"
                              />
                              {owner.phone || "—"}
                            </span>

                            <div className="mt-2 ">
                              <span
                                className={`inline-flex w-full items-center gap-1.5 rounded-full px-2 py-1 text-[9px] font-semibold ${
                                  phoneVerified
                                    ? "bg-green-50 text-green-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {phoneVerified ? (
                                  <CheckCircle size={12} />
                                ) : (
                                  <Clock size={12} />
                                )}
                                {phoneVerified
                                  ? "Phone Verified"
                                  : "Not Verified"}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* REGISTRATION */}
                        <td className="px-5 py-4">
                          <span className="flex items-center gap-2 text-gray-600">
                            <CalendarDays
                              size={14}
                              className="text-gray-400"
                            />
                            {owner.createdAt
                              ? new Date(
                                  owner.createdAt
                                ).toLocaleDateString("en-IN")
                              : "—"}
                          </span>
                        </td>

                        {/* VERIFICATION */}
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                              verified
                                ? "bg-green-50 text-green-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {verified ? (
                              <CheckCircle size={13} />
                            ) : (
                              <Clock size={13} />
                            )}
                            {verified ? "Verified" : "Not Verified"}
                          </span>
                        </td>

                        {/* CONFIGURATION */}
                        <td className="px-3 py-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-1.5 text-xs font-semibold ${
                              configured
                                ? "bg-blue-50 text-blue-700"
                                : "bg-gray-100 text-gray-500"
                            }`}
                          >
                            {configured
                              ? "Configured"
                              : "Not Configured"}
                          </span>
                        </td>

                        {/* ACCOUNT STATUS */}
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                              suspended
                                ? "bg-red-50 text-red-600"
                                : "bg-green-50 text-green-700"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                suspended
                                  ? "bg-red-500"
                                  : "bg-green-500"
                              }`}
                            />
                            {suspended ? "Suspended" : "Active"}
                          </span>
                        </td>

                        {/* VIEW + SUSPEND / ACTIVATE */}
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                loadOwnerDetails(owner._id, "owner")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-600 hover:text-white"
                            >
                              <Eye size={14} />
                              View
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setStatusTargetOwner(owner);
                                setShowStatusConfirmation(true);
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                suspended
                                  ? "bg-green-50 text-green-700 hover:bg-green-100"
                                  : "bg-red-50 text-red-600 hover:bg-red-100"
                              }`}
                            >
                              {busy ? (
                                <RefreshCw
                                  size={14}
                                  className="animate-spin"
                                />
                              ) : suspended ? (
                                <CheckCircle size={14} />
                              ) : (
                                <Ban size={14} />
                              )}
                              {busy
                                ? "Updating..."
                                : suspended
                                  ? "Activate"
                                  : "Suspend"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col gap-3 border-t border-gray-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs font-medium text-gray-500">
              Showing page{" "}
              <span className="font-bold text-gray-800">{page}</span>{" "}
              of{" "}
              <span className="font-bold text-gray-800">
                {totalPages}
              </span>
              {" · "}
              <span className="font-bold text-gray-800">
                {pagination.total ?? owners.length}
              </span>{" "}
              total owners
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => changePage(page - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={15} />
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => changePage(page + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ==========================================
          ACCOUNT DETAILS MODAL
      ========================================== */}

      {(detailsLoading || selectedOwner || detailsError) && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/50 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            {/* MODAL HEADER */}
            <div className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-white px-5 py-4 sm:px-7">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">
                  {selectedAccountType === "doctor"
                    ? "Doctor Details"
                    : selectedAccountType === "staff"
                      ? "Staff Details"
                      : "Owner Details"}
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  Complete account profile and associated information
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={statusUpdating}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                aria-label="Close modal"
              >
                <X size={19} />
              </button>
            </div>

            {/* MODAL BODY */}
            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
              {detailsLoading ? (
                <div className="flex min-h-[350px] flex-col items-center justify-center">
                  <LoaderCircle
                    size={35}
                    className="animate-spin text-violet-600"
                  />

                  <p className="mt-4 text-sm font-bold text-gray-700">
                    Loading account details...
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    Fetching profile and associated information
                  </p>
                </div>
              ) : detailsError ? (
                <div className="flex min-h-[300px] flex-col items-center justify-center text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
                    <AlertCircle size={27} />
                  </div>

                  <h3 className="mt-4 text-base font-bold text-gray-900">
                    Unable to load details
                  </h3>

                  <p className="mt-2 max-w-md text-sm text-gray-500">
                    {detailsError}
                  </p>
                </div>
              ) : selectedOwner ? (
                <div className="space-y-8">
                  {/* ACCOUNT PROFILE */}
                  <div className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 sm:flex-row sm:items-center">
                    {selectedOwner.image ? (
                      <img
                        src={selectedOwner.image}
                        alt={selectedOwner.name || "Account"}
                        className="h-20 w-20 shrink-0 rounded-2xl border border-gray-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gray-100 text-gray-500">
                        <UserRound size={32} />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-xl font-extrabold text-gray-900">
                        {selectedOwner.name ||
                          selectedOwner.fullName ||
                          "Unnamed Account"}
                      </h3>

                      <p className="mt-1 break-all text-sm text-gray-500">
                        {selectedOwner.email || "No email address"}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="rounded-full bg-gray-100 px-3 py-1 text-[10px] font-bold uppercase text-gray-700">
                          {selectedAccountType}
                        </span>

                        {selectedAccountType === "owner" ? (
                          <>
                            <span
                              className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                                selectedOwner.isVerified
                                  ? "bg-green-50 text-green-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {selectedOwner.isVerified
                                ? "VERIFIED"
                                : "NOT VERIFIED"}
                            </span>

                            <span
                              className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                                selectedOwner.isConfigured
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {selectedOwner.isConfigured
                                ? "CONFIGURED"
                                : "NOT CONFIGURED"}
                            </span>

                            <span
                              className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                                selectedOwner.isActive !== false
                                  ? "bg-green-50 text-green-700"
                                  : "bg-red-50 text-red-700"
                              }`}
                            >
                              {selectedOwner.isActive !== false
                                ? "ACTIVE"
                                : "SUSPENDED"}
                            </span>
                          </>
                        ) : (
                          <span
                            className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                              selectedOwner.isActive === true
                                ? "bg-green-50 text-green-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {selectedOwner.isActive === true
                              ? "ACTIVE"
                              : "INACTIVE"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* OWNER SUSPEND / ACTIVATE BUTTON */}
                  {selectedAccountType === "owner" && (
                    <div className="rounded-xl border border-gray-200 bg-white p-4">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-black">
                            Owner Account Status
                          </h3>

                          <p className="mt-1 text-xs leading-relaxed text-gray-600">
                            {selectedOwner.isActive !== false
                              ? "This owner account is currently active. Suspending it will also suspend all linked businesses."
                              : "This owner account is currently suspended. Activating it will also activate all linked businesses."}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setStatusTargetOwner(selectedOwner);
                            setShowStatusConfirmation(true);
                          }}
                          disabled={statusUpdating}
                          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
                            selectedOwner.isActive !== false
                              ? "bg-red-600 hover:bg-red-700"
                              : "bg-green-600 hover:bg-green-700"
                          }`}
                        >
                          {selectedOwner.isActive !== false ? (
                            <>
                              <Ban size={16} />
                              Suspend Owner
                            </>
                          ) : (
                            <>
                              <Power size={16} />
                              Activate Owner
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* PERSONAL INFORMATION */}
                  <DetailSection
                    title="Personal Information"
                    icon={UserRound}
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <DetailItem
                        label="Full Name"
                        value={
                          selectedOwner.name || selectedOwner.fullName
                        }
                        icon={UserRound}
                      />

                      <DetailItem
                        label="Email Address"
                        value={selectedOwner.email}
                        icon={Mail}
                      />

                      <DetailItem
                        label="Phone Number"
                        value={selectedOwner.phone}
                        icon={Phone}
                      />

                      <DetailItem
                        label="Account ID"
                        value={selectedOwner._id}
                      />

                      <DetailItem
                        label="Account Type"
                        value={selectedAccountType}
                      />

                      <DetailItem
                        label="Created At"
                        value={formatDate(selectedOwner.createdAt)}
                        icon={CalendarDays}
                      />

                      <DetailItem
                        label="Last Updated"
                        value={formatDate(selectedOwner.updatedAt)}
                        icon={CalendarDays}
                      />
                    </div>
                  </DetailSection>

                  {/* DOCTOR / STAFF INFORMATION */}
                  {selectedAccountType !== "owner" && (
                    <>
                      <DetailSection
                        title="Professional Information"
                        icon={Building2}
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <DetailItem
                            label="Designation"
                            value={selectedOwner.designation}
                          />

                          <DetailItem
                            label="Role"
                            value={selectedOwner.role}
                          />

                          <DetailItem
                            label="Category"
                            value={selectedOwner.category}
                          />

                          <DetailItem
                            label="Specialization"
                            value={selectedOwner.specialization}
                          />

                          <DetailItem
                            label="Experience"
                            value={
                              selectedOwner.experience != null
                                ? `${selectedOwner.experience} Years`
                                : "—"
                            }
                          />

                          <DetailItem
                            label="Consultation Duration"
                            value={
                              selectedOwner.duration != null
                                ? `${selectedOwner.duration} Minutes`
                                : "—"
                            }
                          />

                          <DetailItem
                            label="Fee"
                            value={
                              selectedOwner.fee != null
                                ? `₹${selectedOwner.fee}`
                                : "—"
                            }
                          />

                          <DetailItem
                            label="Booking Charge"
                            value={
                              selectedOwner.bookingCharge != null
                                ? `₹${selectedOwner.bookingCharge}`
                                : "—"
                            }
                          />

                          <DetailItem
                            label="Owner ID"
                            value={selectedOwner.ownerId}
                          />

                          <DetailItem
                            label="Business ID"
                            value={selectedOwner.businessId}
                          />

                          <DetailItem
                            label="Clinic ID"
                            value={selectedOwner.clinicId}
                          />
                        </div>
                      </DetailSection>

                      <DetailSection title="Services" icon={Store}>
                        <BusinessValue
                          value={selectedOwner.services}
                        />
                      </DetailSection>

                      {/* SCHEDULE & HOLIDAYS */}
                      <DetailSection
                        title="Schedule & Holidays"
                        icon={CalendarDays}
                      >
                        <div className="space-y-6">
                          <div>
                            <p className="mb-3 text-sm font-semibold text-black">
                              Weekly Schedule
                            </p>

                            <div className="divide-y divide-gray-200 rounded-xl border border-gray-200">
                              {[
                                "Monday",
                                "Tuesday",
                                "Wednesday",
                                "Thursday",
                                "Friday",
                                "Saturday",
                                "Sunday",
                              ].map((day) => {
                                const dayData =
                                  selectedOwner.schedule?.[day];

                                const slots = Array.isArray(
                                  dayData?.slots
                                )
                                  ? dayData.slots
                                  : [];

                                const isOpen =
                                  dayData?.active === true;

                                return (
                                  <div key={day} className="p-4">
                                    <div className="flex items-center justify-between">
                                      <p className="text-sm font-semibold text-black">
                                        {day}
                                      </p>

                                      <p className="text-sm font-medium text-black">
                                        {isOpen
                                          ? "Available"
                                          : "Closed"}
                                      </p>
                                    </div>

                                    {isOpen && slots.length > 0 ? (
                                      <div className="mt-3 space-y-3">
                                        {slots.map((slot, index) => (
                                          <div
                                            key={index}
                                            className="rounded-lg border border-gray-200 p-3"
                                          >
                                            <p className="mb-2 text-xs font-semibold text-black">
                                              Slot {index + 1}
                                            </p>

                                            <p className="text-sm font-semibold text-black">
                                              {slot.open || "—"} –{" "}
                                              {slot.close || "—"}
                                            </p>

                                            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
                                              <p className="text-xs text-black">
                                                Checkup:{" "}
                                                {slot.checkupStartTime ||
                                                  "—"}
                                              </p>

                                              <p className="text-xs text-black">
                                                Capacity:{" "}
                                                {slot.capacity ?? "—"}
                                              </p>

                                              <p className="text-xs text-black">
                                                Status:{" "}
                                                {slot.active
                                                  ? "Active"
                                                  : "Inactive"}
                                              </p>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="mt-2 text-xs text-black">
                                        No slots scheduled
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <p className="mb-3 text-sm font-semibold text-black">
                              Holiday Dates
                            </p>

                            {Array.isArray(
                              selectedOwner.holidayDates
                            ) &&
                            selectedOwner.holidayDates.length > 0 ? (
                              <div className="divide-y divide-gray-200 rounded-xl border border-gray-200">
                                {selectedOwner.holidayDates.map(
                                  (date, index) => (
                                    <div
                                      key={`${date}-${index}`}
                                      className="px-4 py-3"
                                    >
                                      <p className="text-sm font-medium text-black">
                                        {date}
                                      </p>
                                    </div>
                                  )
                                )}
                              </div>
                            ) : (
                              <p className="text-sm text-black">
                                No holidays configured
                              </p>
                            )}
                          </div>
                        </div>
                      </DetailSection>

                      {/* ACCOUNT SECURITY */}
                      <DetailSection
                        title="Account Security"
                        icon={ShieldCheck}
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <DetailItem
                            label="Password Configured"
                            value={
                              selectedOwner.passwordConfigured
                                ? "Yes"
                                : "No"
                            }
                          />

                          <DetailItem
                            label="Must Change Password"
                            value={
                              selectedOwner.mustChangePassword
                                ? "Yes"
                                : "No"
                            }
                          />

                          <DetailItem
                            label="Password Last Updated"
                            value={formatDate(
                              selectedOwner.passwordUpdatedAt
                            )}
                          />

                          <DetailItem
                            label="Account Status"
                            value={
                              selectedOwner.isActive === true
                                ? "Active"
                                : "Inactive"
                            }
                          />
                        </div>
                      </DetailSection>
                    </>
                  )}

                  {/* OWNER-ONLY SECTIONS */}
                  {selectedAccountType === "owner" && (
                    <>
                      {/* VERIFICATION */}
                      <DetailSection
                        title="Account Verification"
                        icon={ShieldCheck}
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <DetailItem
                            label="Verification Status"
                            value={
                              selectedOwner.isVerified
                                ? "Verified"
                                : "Not Verified"
                            }
                          />

                          <DetailItem
                            label="Phone Verification"
                            value={
                              selectedOwner.phoneVerified === true
                                ? "Phone Verified"
                                : "Not Verified"
                            }
                          />

                          <DetailItem
                            label="Configuration Status"
                            value={
                              selectedOwner.isConfigured
                                ? "Configured"
                                : "Not Configured"
                            }
                          />

                          <DetailItem
                            label="Account Status"
                            value={
                              selectedOwner.isActive !== false
                                ? "Active"
                                : "Suspended"
                            }
                          />

                          <DetailItem
                            label="Verified At"
                            value={formatDate(
                              selectedOwner.verifiedAt
                            )}
                            icon={CalendarDays}
                          />

                          <DetailItem
                            label="Password Last Updated"
                            value={formatDate(
                              selectedOwner.passwordUpdatedAt
                            )}
                            icon={CalendarDays}
                          />
                        </div>
                      </DetailSection>

                      {/* LINKED BUSINESSES */}
                      <section className="space-y-4">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                          <div className="flex items-center gap-2">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                              <Store size={17} />
                            </div>

                            <h3 className="text-sm font-bold text-gray-900">
                              Linked Business Records
                            </h3>
                          </div>

                          <span className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
                            {selectedOwner.business?.length || 0}{" "}
                            Businesses
                          </span>
                        </div>

                        {!selectedOwner.business?.length ? (
                          <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center">
                            <Store
                              size={28}
                              className="mx-auto text-gray-300"
                            />

                            <p className="mt-2 text-sm font-semibold text-gray-600">
                              No business linked to this owner.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {selectedOwner.business.map(
                              (item, index) => (
                                <BusinessRecord
                                  key={`${item.businessId || "business"}-${index}`}
                                  item={item}
                                />
                              )
                            )}
                          </div>
                        )}
                      </section>

                      {/* PAYMENT DETAILS */}
                      <DetailSection
                        title="Payment Details"
                        icon={CreditCard}
                      >
                        <div className="space-y-6">
                          {/* BANK ACCOUNTS */}
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                                Bank Accounts
                              </h4>

                              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
                                {selectedOwner.paymentDetails
                                  ?.bankAccounts?.length || 0}{" "}
                                Accounts
                              </span>
                            </div>

                            {selectedOwner.paymentDetails?.bankAccounts
                              ?.length ? (
                              <div className="grid grid-cols-1 gap-3">
                                {selectedOwner.paymentDetails.bankAccounts.map(
                                  (account, index) => {
                                    const accountKey = String(
                                      account.id ||
                                        account._id ||
                                        `account-${index}`
                                    );

                                    const isVisible =
                                      visibleBankAccounts[
                                        accountKey
                                      ] === true;

                                    return (
                                      <div
                                        key={accountKey}
                                        className="rounded-xl border border-gray-200 bg-white p-4"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <p className="text-sm font-bold text-gray-900">
                                            {account.bankName ||
                                              "Bank Account"}
                                          </p>

                                          {account.isPrimary && (
                                            <span className="rounded-full bg-green-50 px-3 py-1 text-[10px] font-bold text-green-700">
                                              PRIMARY
                                            </span>
                                          )}
                                        </div>

                                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                          <DetailItem
                                            label="Account Holder"
                                            value={
                                              account.accountHolderName
                                            }
                                          />

                                          <div className="min-w-0 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                                            <div className="flex items-center justify-between gap-2">
                                              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                                Account Number
                                              </p>

                                              <button
                                                type="button"
                                                onClick={() =>
                                                  toggleBankAccount(
                                                    accountKey
                                                  )
                                                }
                                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-violet-600 transition hover:bg-violet-50"
                                              >
                                                {isVisible ? (
                                                  <>
                                                    <EyeOff
                                                      size={14}
                                                    />
                                                    Hide
                                                  </>
                                                ) : (
                                                  <>
                                                    <Eye size={14} />
                                                    Show
                                                  </>
                                                )}
                                              </button>
                                            </div>

                                            <p className="mt-2 break-all font-mono text-sm font-semibold text-gray-800">
                                              {isVisible
                                                ? account.accountNumber ||
                                                  "—"
                                                : maskSensitiveValue(
                                                    account.accountNumber
                                                  )}
                                            </p>
                                          </div>

                                          <DetailItem
                                            label="IFSC Code"
                                            value={account.ifscCode}
                                          />

                                          <DetailItem
                                            label="Branch"
                                            value={account.branchName}
                                          />

                                          <DetailItem
                                            label="Account Type"
                                            value={account.accountType}
                                          />

                                          <DetailItem
                                            label="Added On"
                                            value={formatDate(
                                              account.createdAt
                                            )}
                                          />
                                        </div>
                                      </div>
                                    );
                                  }
                                )}
                              </div>
                            ) : (
                              <p className="rounded-xl bg-gray-50 p-4 text-center text-sm text-gray-400">
                                No bank accounts registered.
                              </p>
                            )}
                          </div>

                          {/* UPI IDS */}
                          <div className="space-y-3 border-t border-gray-100 pt-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                                UPI IDs
                              </h4>

                              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
                                {selectedOwner.paymentDetails?.upiIds
                                  ?.length || 0}{" "}
                                UPI IDs
                              </span>
                            </div>

                            {selectedOwner.paymentDetails?.upiIds
                              ?.length ? (
                              <div className="space-y-2">
                                {selectedOwner.paymentDetails.upiIds.map(
                                  (upi, index) => {
                                    const upiKey = `upi-${index}`;

                                    const isVisible =
                                      visibleUpiIds[upiKey] === true;

                                    const upiValue = getUpiValue(upi);

                                    return (
                                      <div
                                        key={upiKey}
                                        className="rounded-xl border border-gray-100 bg-gray-50 p-3"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                            UPI ID {index + 1}
                                          </p>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleUpi(upiKey)
                                            }
                                            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-violet-600 transition hover:bg-violet-50"
                                          >
                                            {isVisible ? (
                                              <>
                                                <EyeOff size={14} />
                                                Hide
                                              </>
                                            ) : (
                                              <>
                                                <Eye size={14} />
                                                Show
                                              </>
                                            )}
                                          </button>
                                        </div>

                                        <p className="mt-2 break-all font-mono text-sm font-semibold text-gray-800">
                                          {isVisible
                                            ? upiValue || "—"
                                            : maskSensitiveValue(
                                                upiValue
                                              )}
                                        </p>
                                      </div>
                                    );
                                  }
                                )}
                              </div>
                            ) : (
                              <p className="rounded-xl bg-gray-50 p-4 text-center text-sm text-gray-400">
                                No UPI IDs registered.
                              </p>
                            )}
                          </div>
                        </div>
                      </DetailSection>

                      {/* NOTIFICATION SETTINGS */}
                      <DetailSection
                        title="Push Notification Settings"
                        icon={Bell}
                      >
                        <div className="space-y-3">
                          <StatusItem
                            label="Web Push Notifications"
                            enabled={
                              selectedOwner.notifications
                                ?.webPushEnabled === true
                            }
                          />

                          <StatusItem
                            label="Mobile / Expo Push Notifications"
                            enabled={
                              selectedOwner.notifications
                                ?.expoPushEnabled === true
                            }
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <DetailItem
                            label="Web Push Last Updated"
                            value={formatDate(
                              selectedOwner.notifications
                                ?.webPushUpdatedAt
                            )}
                          />

                          <DetailItem
                            label="Expo Push Last Updated"
                            value={formatDate(
                              selectedOwner.notifications
                                ?.expoPushUpdatedAt
                            )}
                          />

                          <DetailItem
                            label="Web Push Subscription"
                            value={
                              selectedOwner.notifications
                                ?.webPushConfigured
                                ? "Registered"
                                : "Not Registered"
                            }
                          />

                          <DetailItem
                            label="Expo Registered Devices"
                            value={
                              selectedOwner.notifications
                                ?.expoPushTokenCount ?? 0
                            }
                          />
                        </div>
                      </DetailSection>
                    </>
                  )}

                  {/* SECURITY NOTICE */}
                  <div className="flex gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <ShieldCheck
                      size={19}
                      className="mt-0.5 shrink-0 text-gray-600"
                    />

                    <div>
                      <p className="text-xs font-bold text-gray-800">
                        Security Information
                      </p>

                      <p className="mt-1 text-xs leading-relaxed text-gray-600">
                        Passwords, password hashes, push subscription
                        credentials, authentication tokens and other
                        sensitive secrets are intentionally not
                        displayed.
                        {selectedAccountType === "owner" &&
                          " Bank account numbers and UPI IDs are hidden by default and can be revealed individually."}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* MODAL FOOTER */}
            <div className="flex shrink-0 items-center justify-between border-t border-gray-100 bg-gray-50/70 px-5 py-4 sm:px-7">
              <p className="hidden text-xs text-gray-400 sm:block">
                Account management · Zeriy Admin
              </p>

              <button
                type="button"
                onClick={closeModal}
                disabled={statusUpdating}
                className="ml-auto rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          SUSPEND / ACTIVATE CONFIRMATION MODAL
      ========================================== */}

      {showStatusConfirmation &&
        (statusTargetOwner || selectedOwner) &&
        (() => {
          const target = statusTargetOwner || selectedOwner;
          const isActive = target.isActive !== false;

          return (
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/50 p-4 backdrop-blur-sm"
              onMouseDown={(event) => {
                if (
                  event.target === event.currentTarget &&
                  !statusUpdating
                ) {
                  setShowStatusConfirmation(false);
                  setStatusTargetOwner(null);
                }
              }}
            >
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                      isActive
                        ? "bg-red-50 text-red-600"
                        : "bg-green-50 text-green-600"
                    }`}
                  >
                    {isActive ? (
                      <Ban size={22} />
                    ) : (
                      <Power size={22} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-black">
                      {isActive
                        ? "Suspend Owner?"
                        : "Activate Owner?"}
                    </h3>

                    <p className="mt-1 truncate text-xs text-gray-500">
                      {target.name || "Owner Account"}
                    </p>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-gray-600">
                  {isActive
                    ? "Are you sure you want to suspend this owner? All linked businesses will also be suspended."
                    : "Are you sure you want to activate this owner? All linked businesses will also be activated."}
                </p>

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowStatusConfirmation(false);
                      setStatusTargetOwner(null);
                    }}
                    disabled={statusUpdating}
                    className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleOwnerStatusChange}
                    disabled={statusUpdating}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      isActive
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-green-600 hover:bg-green-700"
                    }`}
                  >
                    {statusUpdating ? (
                      <>
                        <LoaderCircle
                          size={16}
                          className="animate-spin"
                        />
                        Updating...
                      </>
                    ) : isActive ? (
                      "Yes, Suspend"
                    ) : (
                      "Yes, Activate"
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}