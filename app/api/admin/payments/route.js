import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

const DATABASE_NAME = process.env.MONGODB || "rahul";
const PAYMENT_COLLECTION = "paymentRecord";

const PRIVATE_FIELDS = {
  password: 0,
  passwordHash: 0,
  otp: 0,
  otpHash: 0,
  verificationToken: 0,
  secret: 0,
};

function value(...values) {
  return (
    values.find(
      (item) =>
        item !== undefined &&
        item !== null &&
        item !== ""
    ) ?? null
  );
}

function normalizePayment(doc) {
  const customer = doc.customer || {};
  const createdBy = doc.createdBy || {};
  const slot = doc.slot || {};

  return {
    id: doc._id?.toString?.() || doc.id || null,
    source: PAYMENT_COLLECTION,

    // Customer information
    userId: value(doc.userId, createdBy.id),

    customerName: value(
      customer.name,
      customer.fullName,
      doc.customerName,
      doc.userName,
      createdBy.name
    ),

    customerEmail: value(
      customer.email,
      doc.customerEmail,
      doc.userEmail,
      createdBy.email,
      doc.email
    ),

    customerPhone: value(
      customer.phone,
      doc.customerPhone,
      doc.phone
    ),

    bookingFor: value(customer.bookingFor, doc.bookingFor),
    customerAge: value(customer.age, doc.customerAge),
    customerGender: value(customer.gender, doc.customerGender),

    // Business information
    category: value(doc.category),
    collection: value(doc.collection),

    businessId: value(doc.businessId, doc.clinicId),
    businessName: value(doc.businessName, doc.clinicName),

    clinicId: value(doc.clinicId),
    clinicName: value(doc.clinicName),

    ownerId: value(doc.ownerId),
    ownerName: value(doc.ownerName),
    ownerEmail: value(doc.ownerEmail),
    ownerPhone: value(doc.ownerPhone),

    address: value(doc.address),
    city: value(doc.city),
    pincode: value(doc.pincode),

    // Provider and service
    providerId: value(doc.providerId, doc.doctorId),
    providerName: value(doc.providerName, doc.doctorName),

    doctorId: value(doc.doctorId),
    doctorName: value(doc.doctorName),

    serviceName: value(doc.serviceName),
    duration: value(doc.duration),

    // Booking information
    bookingReference: value(
      doc.bookingReference,
      doc.reference,
      doc.bookingId,
      doc.tokenNumber
    ),

    bookingStatus: value(doc.bookingStatus),
    bookingType: value(doc.bookingType),
    priority: value(doc.priority),

    isEmergency: Boolean(doc.isEmergency),

    date: value(doc.date),
    time: value(doc.time),
    arrivalTime: value(doc.arrivalTime),

    slot: value(doc.slot),

    slotOpen: value(slot.open),
    slotClose: value(slot.close),
    checkupStartTime: value(slot.checkupStartTime),

    // Payment information
    paymentId: value(doc.paymentId, doc.razorpayPaymentId),

    orderId: value(doc.orderId, doc.razorpayOrderId),

    amount: value(
      doc.amount,
      doc.paymentAmount,
      doc.totalAmount
    ),

    currency: value(doc.currency, "INR"),

    status: value(
      doc.paymentStatus,
      doc.status,
      "unknown"
    ),

    paymentStatus: value(
      doc.paymentStatus,
      doc.status,
      "unknown"
    ),

    orderStatus: value(doc.status),

    provider: value(doc.provider, "Razorpay"),

    // Refund information
    refundId: value(doc.refundId),

    refundStatus: value(doc.refundStatus),

    refundAmount: value(doc.refundAmount),

    refundExpectedDays: value(doc.refundExpectedDays),

    refundInitiatedAt: value(doc.refundInitiatedAt),

    refundProcessedAt: value(doc.refundProcessedAt),

    // Timestamps
    paidAt: value(doc.paidAt),

    createdAt: value(
      doc.createdAt,
      doc.paidAt,
      doc.updatedAt
    ),

    updatedAt: value(doc.updatedAt),
  };
}

export async function GET(req) {
  // 1. Admin authentication (moved above try)
  const admin = await getAdminSession();
  const { searchParams } = new URL(req.url);

  try {
    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    // 2. Query parameters
    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status") || "all";

    const page = Math.max(
      1,
      Number(searchParams.get("page")) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number(searchParams.get("limit")) || 10)
    );

    // 3. MongoDB connection
    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    const collection = db.collection(PAYMENT_COLLECTION);

    // 4. Fetch payment records
    const docs = await collection
      .find({}, { projection: PRIVATE_FIELDS })
      .sort({ createdAt: -1, _id: -1 })
      .limit(5000)
      .toArray();

    // 5. Normalize records
    let payments = docs.map(normalizePayment);

    // 6. Filter by payment/refund status
    if (status !== "all") {
      const target = status.toLowerCase();

      payments = payments.filter((payment) => {
        return (
          String(payment.paymentStatus || "").toLowerCase() === target ||
          String(payment.refundStatus || "").toLowerCase() === target ||
          String(payment.orderStatus || "").toLowerCase() === target
        );
      });
    }

    // 7. Search
    if (search) {
      const query = search.toLowerCase();

      payments = payments.filter((payment) => {
        const searchableFields = [
          payment.customerName,
          payment.customerEmail,
          payment.customerPhone,

          payment.userId,

          payment.ownerName,
          payment.ownerEmail,
          payment.ownerPhone,

          payment.businessName,
          payment.category,

          payment.providerName,
          payment.serviceName,

          payment.bookingReference,
          payment.bookingStatus,

          payment.paymentId,
          payment.orderId,

          payment.paymentStatus,
          payment.refundId,
          payment.refundStatus,
        ];

        return searchableFields.some((item) =>
          String(item ?? "")
            .toLowerCase()
            .includes(query)
        );
      });
    }

    // 8. Sort newest first
    payments.sort((a, b) => {
      return (
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
      );
    });

    // 9. Pagination
    const total = payments.length;

    const start = (page - 1) * limit;

    const paginatedPayments = payments.slice(
      start,
      start + limit
    );

    // 10. Response
    return NextResponse.json(
      {
        success: true,
        payments: paginatedPayments,

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Admin payments API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load payments",
      },
      { status: 500 }
    );
  }
}