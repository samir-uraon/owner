 
import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

 

const SOURCES = [
  { category: "clinic", label: "Clinic" },
  { category: "saloon", label: "Salon" },
  { category: "beauty-parlour", label: "Beauty Parlour" },
  { category: "diagnostic-centre", label: "Diagnostic Centre" },
];

const PRIVATE_FIELDS = {
  password: 0,
  passwordHash: 0,
  otp: 0,
  otpHash: 0,
  verificationToken: 0,
};

function firstValue(...values) {
  return (
    values.find(
      (value) =>
        value !== undefined &&
        value !== null &&
        value !== ""
    ) ?? null
  );
}

function textValue(value) {
  if (value === undefined || value === null) return "";

  if (typeof value === "object") {
    return String(
      value.name ||
      value.fullName ||
      value.email ||
      ""
    );
  }

  return String(value);
}

function normalizeBooking(doc) {
  const customer = doc.customer || {};
  const createdBy = doc.createdBy || {};

  const payment =
    doc.paymentRecord ||
    doc.payment ||
    doc.paymentDetails ||
    {};

  const source = SOURCES.find(
    (item) => item.category === doc.category
  );

  const bookingId = firstValue(
    doc.bookingReference,
    doc.bookingId,
    doc.reference,
    doc.tokenNumber,
    doc.token,
    doc._id
  );

  return {
    id: String(doc._id),

    bookingId: textValue(bookingId),
    bookingReference: textValue(doc.bookingReference),
    token: textValue(
      firstValue(
        doc.tokenNumber,
        doc.token,
        doc.sequence
      )
    ),

    category: doc.category || "",
    categoryLabel: source?.label || doc.category || "Unknown",

    // Logged-in account
    userId: textValue(doc.userId),
    userName: textValue(
      firstValue(
        doc.userName,
        createdBy.name
      )
    ),
    userEmail: textValue(
      firstValue(
        doc.userEmail,
        createdBy.email
      )
    ),

    createdBy: {
      id: textValue(createdBy.id),
      role: textValue(createdBy.role),
      name: textValue(createdBy.name),
      email: textValue(createdBy.email),
    },

    // Customer / Patient
    customerName: textValue(
      firstValue(
        customer.name,
        customer.fullName,
        doc.customerName,
        doc.patientName,
        doc.userName
      )
    ),

    customerEmail: textValue(
      firstValue(
        customer.email,
        doc.customerEmail,
        doc.email,
        doc.userEmail
      )
    ),

    customerPhone: textValue(
      firstValue(
        customer.phone,
        customer.mobile,
        doc.customerPhone,
        doc.phone
      )
    ),

    bookingFor: textValue(
      firstValue(
        customer.bookingFor,
        doc.bookingFor
      )
    ),

    customerAge: firstValue(
      customer.age,
      doc.customerAge,
      doc.age
    ),

    customerGender: textValue(
      firstValue(
        customer.gender,
        doc.customerGender,
        doc.gender
      )
    ),

    // Owner
    ownerId: textValue(doc.ownerId),
    ownerName: textValue(doc.ownerName),
    ownerEmail: textValue(doc.ownerEmail),
    ownerPhone: textValue(doc.ownerPhone),

    // Business
    businessId: textValue(
      firstValue(
        doc.businessId,
        doc.clinicId,
        doc.storeId
      )
    ),

    businessName: textValue(
      firstValue(
        doc.businessName,
        doc.clinicName,
        doc.saloonName,
        doc.parlourName,
        doc.diagnosticName,
        doc.ownerName
      )
    ),

    address: textValue(doc.address),
    city: textValue(doc.city),
    pincode: textValue(
      firstValue(doc.pincode, doc.pinCode)
    ),

    // Doctor / Staff / Provider
    providerId: textValue(
      firstValue(
        doc.providerId,
        doc.doctorId,
        doc.staffId
      )
    ),

    providerName: textValue(
      firstValue(
        doc.providerName,
        doc.doctorName,
        doc.staffName
      )
    ),

    doctorName: textValue(
      firstValue(
        doc.doctorName,
        doc.providerName,
        doc.staffName
      )
    ),

    serviceName: textValue(doc.serviceName),
    duration: firstValue(doc.duration),

    // Appointment
    appointmentDate: firstValue(
      doc.date,
      doc.appointmentDate,
      doc.appointment?.date
    ),

    appointmentTime: firstValue(
      doc.time,
      doc.appointmentTime,
      doc.appointment?.time
    ),

    slot: doc.slot || doc.appointment?.slot || null,

    arrivalTime: firstValue(doc.arrivalTime),

    // Booking
    priority: textValue(
      firstValue(doc.priority, "normal")
    ),

    isEmergency: doc.isEmergency === true,

    bookingType: textValue(
      firstValue(doc.bookingType, "appointment")
    ),

    status: textValue(
      firstValue(doc.status, "unknown")
    ),

    // Payment
    paymentStatus: textValue(
      firstValue(
        doc.paymentStatus,
        payment.status,
        "unknown"
      )
    ),

    paymentId: textValue(
      firstValue(
        doc.paymentId,
        payment.paymentId
      )
    ),

    razorpayOrderId: textValue(
      firstValue(
        doc.razorpayOrderId,
        payment.razorpayOrderId
      )
    ),

    amount: firstValue(
      doc.amount,
      doc.paymentAmount,
      doc.totalAmount,
      doc.fee,
      payment.amount
    ),

    currency: textValue(
      firstValue(
        doc.currency,
        payment.currency,
        "INR"
      )
    ),

    // Timestamps
    createdAt: firstValue(
      doc.createdAt,
      doc.bookingDate
    ),

    updatedAt: firstValue(doc.updatedAt),
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req) {
  try {
    // -----------------------------------------
    // 1. ADMIN AUTHENTICATION
    // -----------------------------------------

    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    // -----------------------------------------
    // 2. QUERY PARAMETERS
    // -----------------------------------------

    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search")?.trim() || "";

    const category = (
      searchParams.get("category") || "all"
    ).trim().toLowerCase();

    const status = (
      searchParams.get("status") || "all"
    ).trim().toLowerCase();

    const requestedPage = Number(searchParams.get("page"));
    const requestedLimit = Number(searchParams.get("limit"));

    const page = Math.max(
      1,
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.isSafeInteger(requestedLimit) && requestedLimit > 0
          ? requestedLimit
          : 10
      )
    );

    // -----------------------------------------
    // 3. CATEGORY VALIDATION
    // -----------------------------------------

    if (
      category !== "all" &&
      !SOURCES.some((item) => item.category === category)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid category",
        },
        { status: 400 }
      );
    }

    // -----------------------------------------
    // 4. CONNECT TO MONGODB
    // -----------------------------------------

    const client = await clientPromise;

    const db = client.db(
      process.env.MONGODB || "rahul"
    );

    // IMPORTANT:
    // Each booking is now a separate document
    // inside the bookings collection.

    const bookingsCollection = db.collection("bookings");

    // -----------------------------------------
    // 5. BUILD DATABASE QUERY
    // -----------------------------------------

    const conditions = [];

    // Category filter
    if (category !== "all") {
      conditions.push({
        category,
      });
    }

    // Booking status filter
    if (status !== "all") {
      conditions.push({
        status: {
          $regex: `^${escapeRegex(status)}$`,
          $options: "i",
        },
      });
    }

    // Search filter
    if (search) {
      const regex = {
        $regex: escapeRegex(search),
        $options: "i",
      };

      conditions.push({
        $or: [
          { bookingReference: regex },
          { bookingId: regex },
          { reference: regex },
          { token: regex },
          { tokenNumber: regex },

          { userName: regex },
          { userEmail: regex },
          { "createdBy.name": regex },
          { "createdBy.email": regex },

          { customerName: regex },
          { customerPhone: regex },
          { customerEmail: regex },
          { "customer.name": regex },
          { "customer.phone": regex },
          { "customer.email": regex },

          { ownerName: regex },
          { ownerEmail: regex },
          { ownerPhone: regex },

          { businessName: regex },
          { clinicName: regex },
          { saloonName: regex },
          { parlourName: regex },
          { diagnosticName: regex },

          { doctorName: regex },
          { providerName: regex },
          { staffName: regex },

          { razorpayOrderId: regex },
          { paymentId: regex },
        ],
      });
    }

    const query =
      conditions.length > 0
        ? { $and: conditions }
        : {};

    // -----------------------------------------
    // 6. GET TOTAL COUNT
    // -----------------------------------------

    const total = await bookingsCollection.countDocuments(
      query
    );

    // -----------------------------------------
    // 7. FETCH PAGINATED BOOKINGS
    // -----------------------------------------

    const docs = await bookingsCollection
      .find(query, {
        projection: PRIVATE_FIELDS,
      })
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();

    // -----------------------------------------
    // 8. NORMALIZE BOOKING DOCUMENTS
    // -----------------------------------------

    const bookings = docs.map(normalizeBooking);

    // -----------------------------------------
    // 9. RESPONSE
    // -----------------------------------------

    return NextResponse.json(
      {
        success: true,

        bookings,

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error(
      "Admin bookings API error:",
      error?.message || error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load bookings",
      },
      { status: 500 }
    );
  }
}
