
"use client";

import { useCallback, useEffect, useState } from "react";

import {
  CreditCard,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Receipt,
  UserRound,
  Hash,
  Building2,
  CalendarDays,
  Clock,
  Wallet,
  RotateCcw,
  Stethoscope,
  MapPin,
  Mail,
  Phone,
  UserCog,
  Eye,
  X,
  Copy,
  ShieldCheck,
  Activity,
  CalendarClock,
} from "lucide-react";

import { toast } from "react-hot-toast";

const STATUSES = [
  "all",
  "created",
  "authorized",
  "captured",
  "paid",
  "success",
  "failed",
  "refunded",
  "pending",
  "refund-pending",
  "refund-processed",
  "refund-failed",
];

const EMPTY_PAGINATION = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
};

const getValue = (...values) =>
  values.find(
    (value) =>
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
  );

const formatLabel = (value) => {
  if (!value || value === "—") return "Unknown";

  return String(value)
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const formatDate = (value) => {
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
};

const formatAppointmentDate = (value) => {
  if (!value) return "—";

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value)
  );

  if (match) {
    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    ).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  return formatDate(value).split(",")[0];
};

// MongoDB amount is stored in RUPEES.
const formatMoney = (payment,value=payment.amount) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const amount = Number(value);

  if (!Number.isFinite(amount)) return "—";

  // Razorpay stores INR amounts in paise.
  return (amount / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const getStatusClass = (value) => {
  const normalized = String(value || "").toLowerCase();

  if (
    [
      "captured",
      "paid",
      "success",
      "completed",
      "processed",
      "refund-processed",
    ].includes(normalized)
  ) {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100";
  }

  if (
    ["refunded", "refund-completed"].includes(normalized)
  ) {
    return "bg-blue-50 text-blue-700 ring-1 ring-blue-100";
  }

  if (
    ["failed", "rejected", "refund-failed"].includes(normalized)
  ) {
    return "bg-red-50 text-red-700 ring-1 ring-red-100";
  }

  if (
    [
      "created",
      "authorized",
      "pending",
      "processing",
      "refund-pending",
    ].includes(normalized)
  ) {
    return "bg-amber-50 text-amber-700 ring-1 ring-amber-100";
  }

  return "bg-gray-100 text-gray-600";
};

function StatusBadge({ value }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusClass(value)}`}
    >
      {formatLabel(value)}
    </span>
  );
}

function InfoItem({ icon: Icon, label, value, copy = false }) {
  const displayValue =
    value === undefined || value === null || value === ""
      ? "—"
      : String(value);

  return (
    <div className="min-w-0 rounded-xl border border-gray-100 bg-gray-50 p-3">
      <p className="flex items-center gap-2 text-xs font-medium text-gray-400">
        {Icon && <Icon size={14} />}
        {label}
      </p>

      <div className="mt-2 flex items-start justify-between gap-2">
        <p className="min-w-0 break-all text-sm font-semibold text-gray-800">
          {displayValue}
        </p>

        {copy && displayValue !== "—" && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(displayValue);
              toast.success("Copied");
            }}
            className="shrink-0 text-gray-400 hover:text-violet-600"
            title="Copy"
          >
            <Copy size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

// API normalized data.
const getPaymentDetails = (payment) => ({
  id: payment.id,

  userId: payment.userId,

  customerName: payment.customerName,
  customerEmail: payment.customerEmail,
  customerPhone: payment.customerPhone,
  bookingFor: payment.bookingFor,
  customerAge: payment.customerAge,
  customerGender: payment.customerGender,

  ownerId: payment.ownerId,
  ownerName: payment.ownerName,
  ownerEmail: payment.ownerEmail,
  ownerPhone: payment.ownerPhone,

  businessId: payment.businessId,
  businessName: payment.businessName,
  category: payment.category,
  collection: payment.collection,

  clinicId: payment.clinicId,
  clinicName: payment.clinicName,

  address: payment.address,
  city: payment.city,
  pincode: payment.pincode,

  providerId: payment.providerId,
  providerName: payment.providerName,
  doctorId: payment.doctorId,
  doctorName: payment.doctorName,

  serviceName: payment.serviceName,
  duration: payment.duration,

  bookingReference: payment.bookingReference,
  bookingStatus: payment.bookingStatus,
  bookingType: payment.bookingType,
  priority: payment.priority,
  isEmergency: payment.isEmergency,

  date: payment.date,
  time: payment.time,
  arrivalTime: payment.arrivalTime,

  slot: payment.slot,
  slotOpen: payment.slotOpen,
  slotClose: payment.slotClose,
  checkupStartTime: payment.checkupStartTime,

  paymentId: payment.paymentId,
  orderId: payment.orderId,

  amount: payment.amount,
  currency: payment.currency,

  paymentStatus: payment.paymentStatus,
  orderStatus: payment.orderStatus,
  provider: payment.provider,

  refundId: payment.refundId,
  refundStatus: payment.refundStatus,
  refundAmount: payment.refundAmount,
  refundExpectedDays: payment.refundExpectedDays,
  refundInitiatedAt: payment.refundInitiatedAt,
  refundProcessedAt: payment.refundProcessedAt,

  paidAt: payment.paidAt,
  createdAt: payment.createdAt,
  updatedAt: payment.updatedAt,
});

function PaymentDetailsModal({ payment, onClose }) {
  if (!payment) return null;

  const d = getPaymentDetails(payment);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Transaction Details
            </h2>

            <p className="mt-1 text-xs text-gray-400">
              Complete payment record information
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-gray-100 p-2 text-gray-600 hover:bg-gray-200"
          >
            <X size={19} />
          </button>
        </div>

        <div className="space-y-6 p-5">

          {/* PAYMENT SUMMARY */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <Wallet size={17} className="text-violet-600" />
              Payment Summary
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                icon={CreditCard}
                label="Payment ID"
                value={d.paymentId}
                copy
              />

              <InfoItem
                icon={Hash}
                label="Order ID"
                value={d.orderId}
                copy
              />

              <InfoItem
                icon={Wallet}
                label="Amount"
                value={formatMoney(payment)}
              />

              <InfoItem
                label="Currency"
                value={d.currency}
              />

              <InfoItem
                label="Payment Provider"
                value={d.provider}
              />

              <InfoItem
                icon={Activity}
                label="Payment Status"
                value={formatLabel(d.paymentStatus)}
              />
            </div>
          </section>

          {/* CUSTOMER */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <UserRound size={17} className="text-violet-600" />
              Customer Information
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                icon={UserRound}
                label="Customer Name"
                value={d.customerName}
              />

              <InfoItem
                icon={Mail}
                label="Email"
                value={d.customerEmail}
              />

              <InfoItem
                icon={Phone}
                label="Phone"
                value={d.customerPhone}
              />

              <InfoItem
                label="User ID"
                value={d.userId}
                copy
              />

              <InfoItem
                label="Booking For"
                value={formatLabel(d.bookingFor)}
              />

              <InfoItem
                label="Age / Gender"
                value={
                  d.customerAge || d.customerGender
                    ? `${d.customerAge || "—"} / ${d.customerGender || "—"}`
                    : "—"
                }
              />
            </div>
          </section>

          {/* OWNER */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <UserCog size={17} className="text-violet-600" />
              Business Owner
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <InfoItem
                label="Owner Name"
                value={d.ownerName}
              />

              <InfoItem
                label="Owner ID"
                value={d.ownerId}
                copy
              />

              <InfoItem
                icon={Mail}
                label="Owner Email"
                value={d.ownerEmail}
              />

              <InfoItem
                icon={Phone}
                label="Owner Phone"
                value={d.ownerPhone}
              />
            </div>
          </section>

          {/* BUSINESS */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <Building2 size={17} className="text-violet-600" />
              Business Information
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                label="Business Name"
                value={d.businessName}
              />

              <InfoItem
                label="Category"
                value={formatLabel(d.category)}
              />

              <InfoItem
                label="Collection"
                value={d.collection}
              />

              <InfoItem
                label="Business ID"
                value={d.businessId}
                copy
              />

              <InfoItem
                label="Clinic ID"
                value={d.clinicId}
                copy
              />

              <InfoItem
                label="Clinic Name"
                value={d.clinicName}
              />

              <InfoItem
                icon={MapPin}
                label="Address"
                value={d.address}
              />

              <InfoItem
                label="City"
                value={d.city}
              />

              <InfoItem
                label="Pincode"
                value={d.pincode}
              />
            </div>
          </section>

          {/* PROVIDER */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <Stethoscope size={17} className="text-violet-600" />
              Provider & Service
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                label="Provider Name"
                value={d.providerName}
              />

              <InfoItem
                label="Provider ID"
                value={d.providerId}
                copy
              />

              <InfoItem
                label="Doctor Name"
                value={d.doctorName}
              />

              <InfoItem
                label="Doctor ID"
                value={d.doctorId}
                copy
              />

              <InfoItem
                label="Service"
                value={d.serviceName}
              />

              <InfoItem
                label="Duration"
                value={
                  d.duration != null
                    ? `${d.duration} minutes`
                    : "—"
                }
              />
            </div>
          </section>

          {/* BOOKING */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <CalendarDays size={17} className="text-violet-600" />
              Booking & Appointment
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                label="Booking Reference"
                value={d.bookingReference}
                copy
              />

              <InfoItem
                label="Booking Type"
                value={formatLabel(d.bookingType)}
              />

              <InfoItem
                label="Booking Status"
                value={formatLabel(d.bookingStatus)}
              />

              <InfoItem
                icon={CalendarDays}
                label="Appointment Date"
                value={formatAppointmentDate(d.date)}
              />

              <InfoItem
                icon={Clock}
                label="Appointment Time"
                value={d.time}
              />

              <InfoItem
                label="Arrival Time"
                value={d.arrivalTime}
              />

              <InfoItem
                label="Slot Opening"
                value={d.slotOpen}
              />

              <InfoItem
                label="Slot Closing"
                value={d.slotClose}
              />

              <InfoItem
                label="Checkup Start Time"
                value={d.checkupStartTime}
              />

              <InfoItem
                label="Priority"
                value={formatLabel(d.priority)}
              />

              <InfoItem
                label="Emergency"
                value={d.isEmergency ? "Yes" : "No"}
              />
            </div>
          </section>

          {/* REFUND */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <RotateCcw size={17} className="text-violet-600" />
              Refund Information
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                label="Refund ID"
                value={d.refundId}
                copy
              />

              <InfoItem
                label="Refund Status"
                value={d.refundStatus ? formatLabel(d.refundStatus) : "No Refund"}
              />

              <InfoItem
                label="Refund Amount"
                value={
                  d.refundAmount != null
                    ? formatMoney(payment, d.refundAmount)
                    : "—"
                }
              />

              <InfoItem
                label="Expected Refund Time"
                value={d.refundExpectedDays}
              />

              <InfoItem
                icon={CalendarClock}
                label="Refund Initiated"
                value={formatDate(d.refundInitiatedAt)}
              />

              <InfoItem
                icon={CalendarClock}
                label="Refund Processed"
                value={formatDate(d.refundProcessedAt)}
              />
            </div>
          </section>

          {/* TIMESTAMPS */}
          <section>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
              <Clock size={17} className="text-violet-600" />
              Transaction Timeline
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InfoItem
                label="Created At"
                value={formatDate(d.createdAt)}
              />

              <InfoItem
                label="Paid At"
                value={formatDate(d.paidAt)}
              />

              <InfoItem
                label="Last Updated"
                value={formatDate(d.updatedAt)}
              />
            </div>
          </section>

          {/* DATABASE ID */}
          <section>
            <InfoItem
              label="MongoDB Document ID"
              value={d.id}
              copy
            />
          </section>

        </div>

        <div className="sticky bottom-0 border-t border-gray-100 bg-white px-5 py-4 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState(
    EMPTY_PAGINATION
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [selectedPayment, setSelectedPayment] = useState(null);

  const fetchPayments = useCallback(
    async (signal) => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          search: search.trim(),
          status,
          page: String(page),
          limit: "10",
        });

        const response = await fetch(
          `/api/admin/payments?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal,
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to load payments"
          );
        }

        setPayments(
          Array.isArray(data.payments)
            ? data.payments
            : []
        );

        setPagination(
          data.pagination || EMPTY_PAGINATION
        );

      } catch (error) {
        if (error.name === "AbortError") return;

        setError(
          error.message || "Failed to load payments"
        );

        setPayments([]);
        setPagination(EMPTY_PAGINATION);

        toast.error(
          error.message || "Failed to load payments"
        );

      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [search, status, page]
  );

  useEffect(() => {
    const controller = new AbortController();

    const timer = setTimeout(() => {
      fetchPayments(controller.signal);
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchPayments, refreshKey]);

  const handleRefresh = () => {
    setRefreshKey((current) => current + 1);
  };

  const totalPages = pagination.totalPages || 0;

  return (
    <div className="min-h-screen bg-[#f7f8fc] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* HEADER */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-violet-600">
              <CreditCard size={17} />
              Financial Management
            </div>

            <h1 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">
              Payments
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Complete payment, customer, business and refund management.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* STATISTICS */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Matching transactions
              </p>
              <Receipt size={19} className="text-violet-600" />
            </div>

            <p className="mt-3 text-3xl font-bold text-gray-900">
              {pagination.total.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Current page
              </p>
              <CalendarDays size={19} className="text-blue-600" />
            </div>

            <p className="mt-3 text-3xl font-bold text-gray-900">
              {totalPages ? pagination.page : 0}
              <span className="ml-2 text-base font-medium text-gray-400">
                / {totalPages}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Displayed transactions
              </p>
              <Wallet size={19} className="text-emerald-600" />
            </div>

            <p className="mt-3 text-3xl font-bold text-gray-900">
              {payments.length}
            </p>
          </div>
        </div>

        {/* SEARCH */}
        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search customer, owner, business, payment ID, order ID, refund ID..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>

            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            >
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item === "all"
                    ? "All Statuses"
                    : formatLabel(item)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* TRANSACTIONS */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">

          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h2 className="font-semibold text-gray-900">
                Transaction History
              </h2>

              <p className="mt-1 text-xs text-gray-400">
                Payment, customer, appointment and refund information
              </p>
            </div>

            <span className="text-xs font-medium text-gray-400">
              {pagination.total.toLocaleString("en-IN")} records
            </span>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-gray-500">
              <RefreshCw
                size={19}
                className="animate-spin text-violet-600"
              />
              Loading payments...
            </div>
          ) : error ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <CreditCard size={28} className="text-red-500" />

              <h3 className="mt-4 font-semibold text-gray-800">
                Unable to load payments
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                {error}
              </p>

              <button
                type="button"
                onClick={handleRefresh}
                className="mt-4 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Try again
              </button>
            </div>
          ) : payments.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <CreditCard size={30} className="text-violet-600" />

              <h3 className="mt-4 font-semibold text-gray-800">
                No payment records found
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                Try another search or status filter.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1550px] text-left">
                  <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Customer</th>
                      <th className="px-5 py-4 font-semibold">Payment ID</th>
                      <th className="px-5 py-4 font-semibold">Order ID</th>
                      <th className="px-5 py-4 font-semibold">Booking</th>
                      <th className="px-5 py-4 font-semibold">Business / Provider</th>
                      <th className="px-5 py-4 font-semibold">Appointment</th>
                      <th className="px-5 py-4 font-semibold">Amount</th>
                      <th className="px-5 py-4 font-semibold">Payment Status</th>
                      <th className="px-5 py-4 font-semibold">Refund</th>
                      <th className="px-5 py-4 font-semibold">Created</th>
                      <th className="px-5 py-4 font-semibold">Details</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {payments.map((payment, index) => {
                      const d = getPaymentDetails(payment);

                      return (
                        <tr
                          key={d.id || d.paymentId || d.orderId || index}
                          className="transition hover:bg-violet-50/30"
                        >
                          <td className="px-5 py-4">
                            <div className="flex items-start gap-2">
                              <UserRound size={17} className="mt-0.5 shrink-0 text-gray-400" />

                              <div>
                                <p className="text-sm font-semibold text-gray-800">
                                  {d.customerName || "Unknown"}
                                </p>

                                <p className="mt-1 text-xs text-gray-500">
                                  {d.customerEmail || "—"}
                                </p>

                                <p className="mt-1 text-xs text-gray-400">
                                  {d.customerPhone || "—"}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <p className="max-w-[170px] break-all text-xs font-medium text-gray-600">
                              {d.paymentId || "Not generated"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="max-w-[170px] break-all text-xs font-medium text-gray-600">
                              {d.orderId || "—"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="max-w-[180px] break-all text-xs font-semibold text-violet-600">
                              {d.bookingReference || "Not linked"}
                            </p>

                            <p className="mt-1 text-xs text-gray-400">
                              {formatLabel(d.bookingType)}
                            </p>

                            <p className="mt-1 text-xs text-gray-400">
                              {formatLabel(d.bookingStatus)}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <Building2 size={14} className="shrink-0 text-gray-400" />
                              {d.businessName || "—"}
                            </p>

                            <p className="mt-1 text-xs text-gray-400">
                              {formatLabel(d.category)}
                            </p>

                            {d.providerName && (
                              <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
                                <Stethoscope size={12} />
                                {d.providerName}
                              </p>
                            )}

                            {d.serviceName && (
                              <p className="mt-1 text-xs text-gray-400">
                                {d.serviceName}
                              </p>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <p className="flex items-center gap-2 text-sm text-gray-700">
                              <CalendarDays size={14} className="text-gray-400" />
                              {formatAppointmentDate(d.date)}
                            </p>

                            <p className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                              <Clock size={13} />
                              {d.slot?.open || "—"} - {d.slot?.close || "—"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="whitespace-nowrap text-sm font-bold text-gray-900">
                              {formatMoney(payment)}
                            </p>

                            {d.refundAmount != null && (
                              <p className="mt-1 whitespace-nowrap text-xs font-medium text-blue-600">
                                Refund: {formatMoney(payment, d.refundAmount)}
                              </p>
                            )}

                            <p className="mt-1 text-xs text-gray-400">
                              {d.provider || "Razorpay"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <StatusBadge value={d.paymentStatus} />

                            <p className="mt-2 text-xs text-gray-400">
                              Booking: {formatLabel(d.bookingStatus)}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            {d.refundStatus ? (
                              <div className="space-y-2">
                                <StatusBadge value={
                                  d.refundStatus === "processed"
                                    ? "refund-processed"
                                    : d.refundStatus
                                } />

                                <p className="max-w-[150px] break-all text-xs text-gray-400">
                                  {d.refundId || "—"}
                                </p>

                                {d.refundExpectedDays && (
                                  <p className="text-xs text-gray-400">
                                    {d.refundExpectedDays}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">
                                No refund
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-start gap-2 text-sm text-gray-500">
                              <Receipt size={15} className="mt-0.5 shrink-0 text-gray-400" />

                              <span className="whitespace-nowrap">
                                {formatDate(d.createdAt)}
                              </span>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => setSelectedPayment(payment)}
                              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100"
                            >
                              <Eye size={14} />
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION */}
              <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-500">
                  Showing{" "}
                  <span className="font-semibold text-gray-800">
                    {payments.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-gray-800">
                    {pagination.total}
                  </span>{" "}
                  transactions
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                    disabled={page <= 1 || loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <span className="px-2 text-sm font-medium text-gray-600">
                    {totalPages ? pagination.page : 0} / {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setPage((current) =>
                        Math.min(totalPages, current + 1)
                      )
                    }
                    disabled={page >= totalPages || loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* DETAILS MODAL */}
      {selectedPayment && (
        <PaymentDetailsModal
          payment={selectedPayment}
          onClose={() => setSelectedPayment(null)}
        />
      )}
    </div>
  );
}
