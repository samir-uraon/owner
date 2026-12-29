import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

const REFUND_COLLECTION = "refunds";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

// --------------------------------------------------
// JSON RESPONSE
// --------------------------------------------------

function json(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function valueOf(...values) {
  return values.find(
    (value) =>
      value !== undefined &&
      value !== null &&
      value !== ""
  );
}

function asObject(value) {
  return value &&
    typeof value === "object" &&
    !Array.isArray(value)
    ? value
    : {};
}

function toText(value, fallback = "") {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  if (value instanceof ObjectId) {
    return value.toString();
  }

  if (typeof value === "object") {
    if (value.$oid) {
      return String(value.$oid);
    }

    if (value._id) {
      return toText(value._id, fallback);
    }

    return fallback;
  }

  return String(value);
}

function toNumber(value) {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

// --------------------------------------------------
// STATUS NORMALIZATION
// --------------------------------------------------

function normalizeStatus(status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/^refund-/, "");

  if (!normalized) {
    return "unknown";
  }

  if (
    ["processed", "completed", "success", "refunded"]
      .includes(normalized)
  ) {
    return "processed";
  }

  if (
    ["pending", "initiated", "processing", "created"]
      .includes(normalized)
  ) {
    return normalized === "created"
      ? "initiated"
      : normalized;
  }

  if (
    ["failed", "rejected"].includes(normalized)
  ) {
    return normalized;
  }

  return normalized;
}

// --------------------------------------------------
// CUSTOMER INFORMATION
// --------------------------------------------------

function getCustomer(record) {
  const customer = asObject(record.customer);
  const user = asObject(record.user);

  return {
    name: toText(
      valueOf(
        customer.name,
        customer.fullName,
        record.customerName,
        user.name,
        record.userName
      ),
      "Unknown"
    ),

    email: toText(
      valueOf(
        user.email,
        record.userEmail,
        record.customerEmail
      )
    ),

    phone: toText(
      valueOf(
        customer.phone,
        customer.mobile,
        record.customerPhone,
        user.phone
      )
    ),

    bookingFor: toText(
      valueOf(
        customer.bookingFor,
        record.bookingFor
      )
    ),

    age: valueOf(
      customer.age,
      record.customerAge
    ) ?? null,

    gender: toText(
      valueOf(
        customer.gender,
        record.customerGender
      )
    ),
  };
}

// --------------------------------------------------
// REFUND NORMALIZATION
// --------------------------------------------------

function normalizeRefund(document) {
  const record = asObject(document);

  const customer = getCustomer(record);

  // ----------------------------------------------
  // MONGODB DOCUMENT ID
  // ----------------------------------------------

  const sourceDocumentId = toText(
    record._id
  );

  // ----------------------------------------------
  // REFUND ID
  // ----------------------------------------------

  // Your current schema stores Razorpay IDs
  // in refundId, for example: rfnd_xxxxx.

  const refundId = toText(
    record.refundId,
    "Not available"
  );

  const razorpayRefundId = toText(
    valueOf(
      record.razorpayRefundId,
      record.razorpay_refund_id,
      record.refundId
    ),
    "Not available"
  );

  // ----------------------------------------------
  // PAYMENT INFORMATION
  // ----------------------------------------------

  const paymentId = toText(
    valueOf(
      record.razorpayPaymentId,
      record.paymentId,
      record.razorpay_payment_id
    ),
    "Not available"
  );

  const orderId = toText(
    valueOf(
      record.razorpayOrderId,
      record.orderId,
      record.razorpay_order_id
    ),
    "Not available"
  );

  // ----------------------------------------------
  // AMOUNT
  // ----------------------------------------------

  // Your refunds collection stores INR amounts.
  // Example: 1000 = ₹1,000.

  const refundAmount = toNumber(
    record.refundAmount
  );

  const originalPaymentAmount = toNumber(
    record.originalPaymentAmount
  );

  // Razorpay expects paise.

  const refundAmountPaise =
    refundAmount !== null
      ? Math.round(refundAmount * 100)
      : null;

  // ----------------------------------------------
  // STATUS
  // ----------------------------------------------

  const status = normalizeStatus(
    record.refundStatus
  );

  const paymentStatus = toText(
    record.paymentStatus,
    "unknown"
  );

  // ----------------------------------------------
  // BOOKING INFORMATION
  // ----------------------------------------------

  const appointment = asObject(
    record.appointment
  );

  const bookingId = toText(
    record.bookingId,
    "Not available"
  );

  const bookingReference = toText(
    record.bookingReference,
    "Not available"
  );

  // ----------------------------------------------
  // BUSINESS INFORMATION
  // ----------------------------------------------

  const businessName = toText(
    record.businessName,
    "Unknown"
  );

  const category = toText(
    record.category,
    "unknown"
  );

  // ----------------------------------------------
  // DATE INFORMATION
  // ----------------------------------------------

  const refundInitiatedAt = valueOf(
    record.refundInitiatedAt,
    record.createdAt
  );

  const refundProcessedAt = valueOf(
    record.refundProcessedAt,
    record.processedAt,
    null
  );

  // ----------------------------------------------
  // RETURN
  // ----------------------------------------------

  return {
    id: sourceDocumentId,

    // Database identifiers
    source: REFUND_COLLECTION,
    sourceDocumentId,

    // Refund identifiers
    refundId,
    razorpayRefundId,

    // Payment identifiers
    paymentId,
    razorpayPaymentId: paymentId,
    orderId,
    razorpayOrderId: orderId,

    // Booking
    bookingId,
    bookingReference,
    bookingType: toText(record.bookingType),
    token: toText(record.token, "—"),

    // Customer
    customer: customer.name,
    customerName: customer.name,
    customerEmail: customer.email,
    customerPhone: customer.phone,
    bookingFor: customer.bookingFor,
    customerAge: customer.age,
    customerGender: customer.gender,

    userId: toText(record.userId),
    userName: toText(record.userName),
    userEmail: toText(record.userEmail),

    // Business
    business: businessName,
    businessName,
    businessId: toText(record.businessId),
    category,
    collection: toText(record.collection),

    ownerId: toText(record.ownerId),
    ownerName: toText(record.ownerName),
    ownerEmail: toText(record.ownerEmail),

    providerId: toText(record.providerId),
    providerName: toText(record.providerName),

    serviceName: toText(record.serviceName),
    address: toText(record.address),

    // Appointment
    appointment: {
      date: toText(appointment.date),
      time: toText(appointment.time),
      slot: asObject(appointment.slot),
    },

    appointmentDate: toText(appointment.date),
    appointmentTime: toText(appointment.time),

    duration: toNumber(record.duration),
    priority: toText(record.priority),

    // Amounts in rupees
    amount: refundAmount,
    refundAmount,
    originalPaymentAmount,

    // Amount in paise for Razorpay API
    refundAmountPaise,

    currency: toText(record.currency, "INR"),

    // Status
    status,
    refundStatus: status,
    paymentStatus,

    // Cancellation
    reason: toText(
      valueOf(
        record.cancellationReason,
        record.refundReason,
        record.reason
      )
    ),

    cancellationReason: toText(
      record.cancellationReason
    ),

    cancelledBy: toText(record.cancelledBy),

    // Refund timing
    refundExpectedDays: toText(
      record.refundExpectedDays
    ),

    refundInitiatedAt:
      refundInitiatedAt || null,

    refundProcessedAt:
      refundProcessedAt || null,

    createdAt: record.createdAt || null,
    updatedAt: record.updatedAt || null,
  };
}

// --------------------------------------------------
// SEARCH
// --------------------------------------------------

function matchesSearch(refund, search) {
  if (!search) return true;

  const searchable = [
    refund.refundId,
    refund.razorpayRefundId,
    refund.paymentId,
    refund.orderId,
    refund.bookingId,
    refund.bookingReference,
    refund.token,
    refund.customer,
    refund.customerEmail,
    refund.customerPhone,
    refund.business,
    refund.businessId,
    refund.providerName,
    refund.serviceName,
    refund.reason,
    refund.address,
    refund.ownerName,
  ]
    .join(" ")
    .toLowerCase();

  return searchable.includes(search);
}

// --------------------------------------------------
// DATE
// --------------------------------------------------

function getDateValue(value) {
  if (!value) return 0;

  const date = new Date(value).getTime();

  return Number.isFinite(date) ? date : 0;
}

// --------------------------------------------------
// SUMMARY
// --------------------------------------------------

function getSummary(refunds) {
  const processed = refunds.filter(
    (item) => item.status === "processed"
  );

  const totalRefundAmount = processed.reduce(
    (total, item) =>
      total + (Number(item.refundAmount) || 0),
    0
  );

  return {
    total: refunds.length,

    processed: processed.length,

    pending: refunds.filter(
      (item) =>
        ["pending", "initiated", "processing"]
          .includes(item.status)
    ).length,

    failed: refunds.filter(
      (item) =>
        ["failed", "rejected"].includes(item.status)
    ).length,

    totalRefundAmount,

    // Amount is already in rupees.
    totalRefundAmountInRupees:
      totalRefundAmount,
  };
}

// --------------------------------------------------
// GET: ADMIN REFUNDS
// --------------------------------------------------

export async function GET(request) {
  // 1. ADMIN AUTHENTICATION (moved above try)
  const admin = await getAdminSession();
  const { searchParams } = new URL(request.url);

  try {
    if (!admin) {
      return json(
        {
          success: false,
          message: "Unauthorized",
        },
        401
      );
    }

    // 2. QUERY PARAMETERS
    const search = (
      searchParams.get("search") || ""
    )
      .trim()
      .toLowerCase();

    const statusFilter = (
      searchParams.get("status") || "all"
    )
      .trim()
      .toLowerCase();

    const page = Math.max(
      1,
      Number.parseInt(
        searchParams.get("page") || "1",
        10
      ) || 1
    );

    const limit = Math.min(
      MAX_LIMIT,
      Math.max(
        1,
        Number.parseInt(
          searchParams.get("limit") ||
            String(DEFAULT_LIMIT),
          10
        ) || DEFAULT_LIMIT
      )
    );

    // 3. DATABASE

    const client = await clientPromise;

    const db = client.db(
      process.env.MONGODB || "rahul"
    );

    const collection = db.collection(
      REFUND_COLLECTION
    );

    // 4. LOAD REFUND RECORDS

    const documents = await collection
      .find({
        $or: [
          { refundStatus: { $exists: true } },
          { refundId: { $exists: true } },
          { refundAmount: { $exists: true } },
        ],
      })
      .sort({
        refundInitiatedAt: -1,
        createdAt: -1,
        updatedAt: -1,
      })
      .limit(10000)
      .toArray();

    // 5. NORMALIZE

    let refunds = documents.map(
      normalizeRefund
    );

    // 6. REMOVE DUPLICATES

    const seen = new Set();

    refunds = refunds.filter((refund) => {
      if (!refund.sourceDocumentId) {
        return false;
      }

      if (seen.has(refund.sourceDocumentId)) {
        return false;
      }

      seen.add(refund.sourceDocumentId);

      return true;
    });

    // 7. SORT

    refunds.sort(
      (a, b) =>
        getDateValue(
          b.refundInitiatedAt || b.createdAt
        ) -
        getDateValue(
          a.refundInitiatedAt || a.createdAt
        )
    );

    // 8. SUMMARY
    // Summary is calculated before search/status filters.

    const summary = getSummary(refunds);

    // 9. SEARCH

    let filtered = refunds.filter(
      (refund) =>
        matchesSearch(refund, search)
    );

    // 10. STATUS FILTER

    if (statusFilter !== "all") {
      filtered = filtered.filter(
        (refund) =>
          refund.status === statusFilter
      );
    }

    // 11. PAGINATION

    const total = filtered.length;

    const totalPages = Math.max(
      1,
      Math.ceil(total / limit)
    );

    const safePage = Math.min(
      page,
      totalPages
    );

    const start = (safePage - 1) * limit;

    // 12. RESPONSE

    return json({
      success: true,

      refunds: filtered.slice(
        start,
        start + limit
      ),

      summary,

      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error(
      "ADMIN_REFUNDS_ERROR:",
      error
    );

    return json(
      {
        success: false,
        message: "Failed to load refund records.",
      },
      500
    );
  }
}