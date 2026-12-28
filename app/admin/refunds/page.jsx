
"use client";

import { useCallback, useEffect, useState } from "react";

import {
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  Clock3,
  XCircle,
  IndianRupee,
  AlertCircle,
  ReceiptText,
  CalendarDays,
  CreditCard,
  Building2,
  Filter,
  Mail,
  Phone,
  UserRound,
  Stethoscope,
  BriefcaseBusiness,
  MapPin,
  Ticket,
} from "lucide-react";

const PAGE_SIZE = 20;

// --------------------------------------------------
// DATA HELPERS
// --------------------------------------------------

function getCustomerName(refund) {
  return (
    (typeof refund.customer === "object"
      ? refund.customer?.name
      : refund.customer) ||
    refund.customerName ||
    refund.userName ||
    refund.user?.name ||
    "Unknown"
  );
}

function getCustomerEmail(refund) {
  return (
    refund.customerEmail ||
    refund.userEmail ||
    refund.user?.email ||
    "—"
  );
}

function getCustomerPhone(refund) {
  return (
    refund.customerPhone ||
    refund.customer?.phone ||
    "—"
  );
}

function getBookingFor(refund) {
  return (
    refund.bookingFor ||
    refund.customer?.bookingFor ||
    ""
  );
}

function getRefundStatus(refund) {
  return String(
    refund.refundStatus ||
      refund.status ||
      refund.paymentStatus ||
      "unknown"
  ).toLowerCase();
}

function getRefundAmount(refund) {
  return (
    refund.refundAmount ??
    refund.amountPaise ??
    refund.amount ??
    null
  );
}

function getBusinessName(refund) {
  return (
    refund.businessName ||
    refund.business ||
    refund.clinicName ||
    "Unknown"
  );
}

function getProviderName(refund) {
  return (
    refund.providerName ||
    refund.provider?.name ||
    refund.doctorName ||
    "—"
  );
}

function getPaymentId(refund) {
  return (
    refund.razorpayPaymentId ||
    refund.paymentId ||
    "—"
  );
}

function getOrderId(refund) {
  return (
    refund.razorpayOrderId ||
    refund.orderId ||
    "—"
  );
}

function getBookingId(refund) {
  return refund.bookingId || "—";
}

function getBookingToken(refund) {
  return refund.token || "—";
}

function getAppointmentDate(refund) {
  return (
    refund.appointment?.date ||
    refund.appointmentDate ||
    refund.date ||
    ""
  );
}

function getAppointmentTime(refund) {
  return (
    refund.appointment?.time ||
    refund.appointmentTime ||
    refund.time ||
    ""
  );
}

function getRefundDate(refund) {
  return (
    refund.refundProcessedAt ||
    refund.refundInitiatedAt ||
    refund.createdAt ||
    refund.updatedAt ||
    null
  );
}

function getCancellationReason(refund) {
  return (
    refund.cancellationReason ||
    refund.refundReason ||
    refund.reason ||
    ""
  );
}

function getRefundExpectedDays(refund) {
  return refund.refundExpectedDays || "";
}

// --------------------------------------------------
// FORMAT HELPERS
// --------------------------------------------------

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAppointmentDate(value) {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// MongoDB refund amounts are stored in paise.
// Example: 50000 paise = ₹500.
function formatAmount(amount, currency = "INR") {
  if (
    amount === null ||
    amount === undefined ||
    amount === ""
  ) {
    return "—";
  }

  const number = Number(amount);

  if (!Number.isFinite(number)) {
    return "—";
  }

  const rupees = number / 100;

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(rupees);
  } catch {
    return `₹${rupees.toFixed(2)}`;
  }
}

function formatCount(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

// --------------------------------------------------
// STATUS HELPERS
// --------------------------------------------------

function getStatusStyle(status) {
  const value = String(status || "").toLowerCase();

  if (
    ["processed", "completed", "success", "refunded"].includes(
      value
    )
  ) {
    return {
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: CheckCircle2,
      label:
        value === "success"
          ? "Successful"
          : value === "processed"
            ? "Processed"
            : value,
    };
  }

  if (
    ["pending", "initiated", "processing"].includes(value)
  ) {
    return {
      className:
        "border-amber-200 bg-amber-50 text-amber-700",
      icon: Clock3,
      label: value,
    };
  }

  if (["failed", "rejected"].includes(value)) {
    return {
      className:
        "border-red-200 bg-red-50 text-red-700",
      icon: XCircle,
      label: value,
    };
  }

  return {
    className:
      "border-gray-200 bg-gray-50 text-gray-600",
    icon: AlertCircle,
    label: value || "Unknown",
  };
}

// --------------------------------------------------
// STATUS BADGE
// --------------------------------------------------

function StatusBadge({ status }) {
  const config = getStatusStyle(status);
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize ${config.className}`}
    >
      <Icon size={12} />
      {config.label}
    </span>
  );
}

// --------------------------------------------------
// SUMMARY CARD
// --------------------------------------------------

function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
  accent,
}) {
  const accents = {
    violet: "bg-violet-50 text-violet-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
  };

  return (
    <div className="group rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-500">
            {title}
          </p>

          <p className="mt-3 text-2xl font-bold tracking-tight text-gray-900">
            {formatCount(value)}
          </p>

          <p className="mt-1.5 text-xs text-gray-400">
            {description}
          </p>
        </div>

        <div
          className={`rounded-xl p-3 transition-transform duration-200 group-hover:scale-105 ${accents[accent]}`}
        >
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------
// EMPTY STATE
// --------------------------------------------------

function EmptyState({ search, status }) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-50 text-violet-500">
        <ReceiptText size={30} />
      </div>

      <h3 className="mt-5 text-base font-bold text-gray-800">
        No refund records found
      </h3>

      <p className="mt-2 max-w-sm text-sm leading-6 text-gray-400">
        {search || status !== "all"
          ? "Try changing your search or status filter to find refund records."
          : "Refund records will appear here when they are available in your database."}
      </p>
    </div>
  );
}

// --------------------------------------------------
// LOADING STATE
// --------------------------------------------------

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-16">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50">
        <RefreshCw
          size={23}
          className="animate-spin text-violet-600"
        />
      </div>

      <p className="mt-4 text-sm font-medium text-gray-600">
        Loading refund records...
      </p>

      <p className="mt-1 text-xs text-gray-400">
        Please wait while we fetch the latest information.
      </p>
    </div>
  );
}

// --------------------------------------------------
// DETAIL ITEM
// --------------------------------------------------

function DetailItem({ icon: Icon, children }) {
  if (
    children === null ||
    children === undefined ||
    children === "" ||
    children === "—"
  ) {
    return null;
  }

  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-gray-400">
      <Icon size={12} className="shrink-0" />
      <span className="min-w-0 break-all">
        {children}
      </span>
    </p>
  );
}

// --------------------------------------------------
// MAIN PAGE
// --------------------------------------------------

export default function AdminRefundsPage() {
  const [refunds, setRefunds] = useState([]);

  const [summary, setSummary] = useState({
    total: 0,
    processed: 0,
    pending: 0,
    failed: 0,
    totalRefundAmount: 0,
    totalRefundAmountInRupees: 0,
  });

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Tracks the refund currently being processed.
  const [processingRefundId, setProcessingRefundId] =
    useState("");

  // ------------------------------------------------
  // FETCH REFUNDS
  // ------------------------------------------------

  const fetchRefunds = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        search: search.trim(),
        status,
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      const response = await fetch(
        `/api/admin/refunds?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load refund records."
        );
      }

      const records = Array.isArray(data.refunds)
        ? data.refunds
        : [];

      setRefunds(records);

      setSummary({
        total: Number(data.summary?.total || 0),
        processed: Number(data.summary?.processed || 0),
        pending: Number(data.summary?.pending || 0),
        failed: Number(data.summary?.failed || 0),
        totalRefundAmount:
          Number(data.summary?.totalRefundAmount || 0),
        totalRefundAmountInRupees:
          Number(
            data.summary?.totalRefundAmountInRupees || 0
          ),
      });

      const nextPagination = data.pagination || {
        page: 1,
        limit: PAGE_SIZE,
        total: records.length,
        totalPages: 1,
      };

      setPagination(nextPagination);

      if (
        nextPagination.page &&
        nextPagination.page !== page
      ) {
        setPage(nextPagination.page);
      }
    } catch (err) {
      setError(
        err.message || "Something went wrong."
      );

      setRefunds([]);

      setSummary({
        total: 0,
        processed: 0,
        pending: 0,
        failed: 0,
        totalRefundAmount: 0,
        totalRefundAmountInRupees: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);

  useEffect(() => {
    const timer = setTimeout(fetchRefunds, 300);

    return () => clearTimeout(timer);
  }, [fetchRefunds]);

  // ------------------------------------------------
  // PROCESS REFUND THROUGH RAZORPAY
  // ------------------------------------------------

  const handleProcessRefund = async (refund) => {
    const refundId = refund.refundId;
    const source = refund.source;
    const sourceDocumentId = refund.sourceDocumentId;

    if (!refundId || !source || !sourceDocumentId) {
      alert(
        "Refund cannot be processed. Required refund information is missing."
      );
      return;
    }

    const currentStatus = getRefundStatus(refund);

    if (
      !["pending", "initiated"].includes(currentStatus)
    ) {
      alert(
        "This refund is not eligible for processing."
      );
      return;
    }

    const amount = getRefundAmount(refund);

    if (
      amount === null ||
      amount === undefined ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0
    ) {
      alert("Invalid refund amount.");
      return;
    }

    if (processingRefundId) {
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to process this refund?\n\n` +
        `Customer: ${getCustomerName(refund)}\n` +
        `Refund ID: ${refundId}\n` +
        `Amount: ${formatAmount(
          amount,
          refund.currency || "INR"
        )}\n\n` +
        `The actual refund will be initiated through Razorpay.`
    );

    if (!confirmed) return;

    try {
      setProcessingRefundId(refundId);

      const response = await fetch(
        "/api/admin/refunds/process",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            source,
            sourceDocumentId,
            refundId,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to process refund."
        );
      }

      if (data.status === "processed") {
        alert(
          "Refund successfully processed through Razorpay."
        );
      } else {
        alert(
          "Refund request submitted successfully. The final refund status is still pending."
        );
      }

      await fetchRefunds();
    } catch (error) {
      console.error(
        "Refund processing error:",
        error
      );

      alert(
        error.message ||
          "Something went wrong while processing the refund."
      );

      await fetchRefunds();
    } finally {
      setProcessingRefundId("");
    }
  };

  // ------------------------------------------------
  // FILTER HANDLERS
  // ------------------------------------------------

  function handleSearchChange(value) {
    setSearch(value);
    setPage(1);
  }

  function handleStatusChange(value) {
    setStatus(value);
    setPage(1);
  }

  // ------------------------------------------------
  // RENDER
  // ------------------------------------------------

  return (
    <div className="min-h-screen bg-[#f8f9fc] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1600px] space-y-7">

        {/* PAGE HEADING */}

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
              <RotateCcw size={23} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
                  Refund Management
                </h1>

                <span className="rounded-full border border-violet-100 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-700">
                  Finance
                </span>
              </div>

              <p className="mt-1.5 text-sm text-gray-500">
                Monitor and review customer refunds across Zeriy.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchRefunds}
            disabled={loading || Boolean(processingRefundId)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh records
          </button>
        </div>

        {/* SUMMARY CARDS */}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Refunds"
            value={summary.total}
            description="All discovered refund records"
            icon={ReceiptText}
            accent="violet"
          />

          <SummaryCard
            title="Processed"
            value={summary.processed}
            description="Successfully refunded records"
            icon={CheckCircle2}
            accent="green"
          />

          <SummaryCard
            title="Pending"
            value={summary.pending}
            description="Awaiting refund completion"
            icon={Clock3}
            accent="amber"
          />

          <SummaryCard
            title="Failed"
            value={summary.failed}
            description="Failed or rejected records"
            icon={XCircle}
            accent="red"
          />
        </div>

        {/* PROCESSED REFUND TOTAL */}

        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-gray-500">
                Total successfully processed refund amount
              </p>

              <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-700">
                {summary.totalRefundAmountInRupees > 0
                  ? new Intl.NumberFormat("en-IN", {
                      style: "currency",
                      currency: "INR",
                      minimumFractionDigits: 2,
                    }).format(
                      summary.totalRefundAmountInRupees
                    )
                  : formatAmount(
                      summary.totalRefundAmount,
                      "INR"
                    )}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Calculated from successfully processed refund records.
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <IndianRupee size={23} />
            </div>
          </div>
        </div>

        {/* REFUND RECORDS */}

        <section className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm">

          {/* SECTION HEADING */}

          <div className="flex flex-col gap-2 border-b border-gray-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Refund records
              </h2>

              <p className="mt-1 text-xs text-gray-400">
                Search and review refund transactions.
              </p>
            </div>

            <span className="w-fit rounded-lg bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-500">
              {formatCount(pagination.total)} records
            </span>
          </div>

          {/* SEARCH AND FILTERS */}

          <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/50 p-4 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-md">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) =>
                  handleSearchChange(event.target.value)
                }
                placeholder="Search refund ID, customer, booking..."
                className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-50"
              />
            </div>

            <div className="relative sm:ml-auto sm:w-52">
              <Filter
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <select
                value={status}
                onChange={(event) =>
                  handleStatusChange(event.target.value)
                }
                className="w-full appearance-none rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 text-sm font-medium text-gray-700 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-50"
              >
                <option value="all">All statuses</option>
                <option value="initiated">Initiated</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="processed">Processed</option>
                <option value="completed">Completed</option>
                <option value="refunded">Refunded</option>
                <option value="failed">Failed</option>
                <option value="rejected">Rejected</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
          </div>

          {/* ERROR */}

          {error && (
            <div className="m-4 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle
                size={19}
                className="mt-0.5 shrink-0"
              />

              <div className="flex-1">
                <p className="font-semibold">
                  Unable to load refunds
                </p>

                <p className="mt-1 text-xs leading-5">
                  {error}
                </p>
              </div>

              <button
                type="button"
                onClick={fetchRefunds}
                className="shrink-0 text-xs font-bold underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* TABLE */}

          <div className="overflow-x-auto">
<table className="w-full min-w-[1550px] table-fixed text-left text-sm">
  <colgroup>
    <col className="w-[220px]" />
    <col className="w-[190px]" />
    <col className="w-[220px]" />
    <col className="w-[220px]" />
    <col className="w-[145px]" />
    <col className="w-[190px]" />
    <col className="w-[165px]" />
  </colgroup>             
  <thead>
  <tr className="border-b border-gray-100 bg-gray-50/80 text-[10px] font-bold uppercase tracking-wider text-gray-500">
    <th className="px-4 py-4 text-left align-middle">Refund details</th>
    <th className="px-4 py-4 text-left align-middle">Customer</th>
    <th className="px-4 py-4 text-left align-middle">Booking details</th>
    <th className="px-4 py-4 text-left align-middle">Business / Provider</th>
    <th className="px-4 py-4 text-left align-middle">Refund amount</th>
    <th className="px-4 py-4 text-left align-middle">Status / Action</th>
    <th className="px-4 py-4 text-left align-middle">Refund date</th>
  </tr>
</thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={7}>
                      <LoadingState />
                    </td>
                  </tr>
                ) : refunds.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        search={search}
                        status={status}
                      />
                    </td>
                  </tr>
                ) : (
                  refunds.map((refund, index) => {
                    const refundStatus =
                      getRefundStatus(refund);

                    const canProcess = [
                      "pending",
                      "initiated",
                    ].includes(refundStatus);

                    const isProcessing =
                      processingRefundId === refund.refundId;

                    return (
                      <tr
                        key={
                          refund.sourceDocumentId ||
                          refund._id ||
                          refund.id ||
                          refund.refundId ||
                          index
                        }
                        className="group transition-colors hover:bg-violet-50/30"
                      >
                        {/* REFUND DETAILS */}

                        <td className="px-5 py-4">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                              <RotateCcw size={17} />
                            </div>

                            <div className="min-w-0">
                              <p className="font-semibold text-gray-900">
                                {refund.refundId || "No refund ID"}
                              </p>

                              <DetailItem icon={CreditCard}>
                                Payment: {getPaymentId(refund)}
                              </DetailItem>

                              <DetailItem icon={CreditCard}>
                                Order: {getOrderId(refund)}
                              </DetailItem>

                              {refund.razorpayRefundId && (
                                <p className="mt-1 max-w-[190px] break-all text-[10px] text-emerald-600">
                                  Razorpay refund:{" "}
                                  {refund.razorpayRefundId}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* CUSTOMER */}

                        <td className="px-5 py-4">
                          <p className="flex items-center gap-1.5 font-semibold text-gray-800">
                            <UserRound
                              size={14}
                              className="text-gray-400"
                            />
                            {getCustomerName(refund)}
                          </p>

                          <DetailItem icon={Mail}>
                            {getCustomerEmail(refund)}
                          </DetailItem>

                          <DetailItem icon={Phone}>
                            {getCustomerPhone(refund)}
                          </DetailItem>

                          {getBookingFor(refund) && (
                            <p className="mt-1 text-xs capitalize text-gray-400">
                              Booking for: {getBookingFor(refund)}
                            </p>
                          )}
                        </td>

                        {/* BOOKING DETAILS */}

                        <td className="px-5 py-4">
                          <p className="max-w-[210px] break-all font-semibold text-gray-800">
                            {refund.bookingReference || "—"}
                          </p>

                          <DetailItem icon={Ticket}>
                            Token: {getBookingToken(refund)}
                          </DetailItem>

                          <DetailItem icon={CalendarDays}>
                            {formatAppointmentDate(
                              getAppointmentDate(refund)
                            )}
                          </DetailItem>

                        {(refund.appointment.slot?.open || refund.appointment.slotOpen || refund.appointment.slot?.close || refund.appointment.slotClose) && (
  <p className="mt-1 pl-5 text-xs text-gray-400">
    {refund.appointment.slot?.open || refund.appointment.slotOpen || "—"}
    {" - "}
    {refund.appointment.slot?.close || refund.appointment.slotClose || "—"}
  </p>
)}

                          {refund.serviceName && (
                            <p className="mt-1 text-xs font-medium text-gray-500">
                              {refund.serviceName}
                            </p>
                          )}

                          <DetailItem icon={CreditCard}>
                            Booking ID: {getBookingId(refund)}
                          </DetailItem>
                        </td>

                        {/* BUSINESS AND PROVIDER */}

                        <td className="px-5 py-4">
                          <p className="flex items-center gap-2 font-medium text-gray-800">
                            <Building2
                              size={14}
                              className="shrink-0 text-gray-400"
                            />

                            {getBusinessName(refund)}
                          </p>

                          <p className="mt-1 pl-5 text-xs capitalize text-gray-400">
                            {refund.category || "Unknown"}
                          </p>

                          <DetailItem icon={Stethoscope}>
                            {getProviderName(refund)}
                          </DetailItem>

                          {refund.ownerName && (
                            <DetailItem icon={BriefcaseBusiness}>
                              Owner: {refund.ownerName}
                            </DetailItem>
                          )}

                          {refund.address && (
                            <DetailItem icon={MapPin}>
                              {refund.address}
                            </DetailItem>
                          )}
                        </td>

                        {/* REFUND AMOUNT */}

                        <td className="px-5 py-4">
                          <p className="font-bold text-gray-900">
                            {formatAmount(
                              getRefundAmount(refund),
                              refund.currency || "INR"
                            )}
                          </p>

                          {refund.originalPaymentAmount != null && (
                            <p className="mt-1 text-xs text-gray-400">
                              Original:{" "}
                              {formatAmount(
                                refund.originalPaymentAmount,
                                refund.currency || "INR"
                              )}
                            </p>
                          )}

                          {getRefundExpectedDays(refund) && (
                            <p className="mt-1 max-w-[140px] text-xs text-gray-400">
                              Expected:{" "}
                              {getRefundExpectedDays(refund)}
                            </p>
                          )}
                        </td>

                        {/* STATUS AND PROCESS BUTTON */}

                        <td className="px-5 py-4">
                          <div className="flex flex-col items-start gap-2">
                            <StatusBadge
                              status={refundStatus}
                            />

                            {refund.cancelledBy && (
                              <p className="text-xs capitalize text-gray-400">
                                By: {refund.cancelledBy}
                              </p>
                            )}

                            {getCancellationReason(refund) && (
                              <p
                                title={getCancellationReason(refund)}
                                className="max-w-[170px] truncate text-xs text-gray-400"
                              >
                                {getCancellationReason(refund)}
                              </p>
                            )}

                            {canProcess && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleProcessRefund(refund)
                                }
                                disabled={
                                  Boolean(processingRefundId) ||
                                  !refund.source ||
                                  !refund.sourceDocumentId ||
                                  !refund.refundId
                                }
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isProcessing ? (
                                  <>
                                    <RefreshCw
                                      size={13}
                                      className="animate-spin"
                                    />
                                    Processing...
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw size={13} />
                                    Process Refund
                                  </>
                                )}
                              </button>
                            )}

                            {refund.razorpayRefundId && (
                              <p className="max-w-[170px] break-all text-[10px] text-gray-400">
                                Razorpay ID:{" "}
                                {refund.razorpayRefundId}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* REFUND DATE */}

                        <td className="px-5 py-4">
                          <div className="flex items-start gap-2 text-xs text-gray-500">
                            <CalendarDays
                              size={14}
                              className="mt-0.5 shrink-0 text-gray-400"
                            />

                            <span>
                              {formatDate(
                                getRefundDate(refund)
                              )}
                            </span>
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

          <div className="flex flex-col gap-3 border-t border-gray-100 bg-gray-50/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-500">
              Showing{" "}
              <span className="font-bold text-gray-800">
                {refunds.length}
              </span>{" "}
              of{" "}
              <span className="font-bold text-gray-800">
                {pagination.total}
              </span>{" "}
              refund records
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() =>
                  setPage((current) =>
                    Math.max(1, current - 1)
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft size={17} />
              </button>

              <span className="min-w-[90px] text-center text-xs font-semibold text-gray-600">
                Page {pagination.page || page} of{" "}
                {pagination.totalPages || 1}
              </span>

              <button
                type="button"
                disabled={
                  page >= (pagination.totalPages || 1) ||
                  loading
                }
                onClick={() =>
                  setPage((current) =>
                    Math.min(
                      pagination.totalPages || 1,
                      current + 1
                    )
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>

        {/* INFORMATION */}

       
      </div>
    </div>
  );
}
