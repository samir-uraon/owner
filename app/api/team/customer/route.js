import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

const TIME_ZONE = "Asia/Kolkata";
const VALID_ROLES = ["doctor", "staff"];

const CATEGORY_COLLECTION_MAP = {
  clinic: "clinics",
  clinics: "clinics",
  saloon: "saloons",
  salon: "saloons",
  saloons: "saloons",
  parlour: "parlour",
  "beauty parlour": "parlour",
  "beauty-parlour": "parlour",
  "beauty-parlor": "parlour",
  parlor: "parlour",
  diagnostic: "diagnostic",
  diagnostics: "diagnostic",
  "diagnostic-centre": "diagnostic",
};

function getBusinessCollectionName(category) {
  const key = String(category || "clinic").toLowerCase();
  return CATEGORY_COLLECTION_MAP[key] || "clinics";
}

function json(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

function validId(value) {
  return (
    typeof value === "string" &&
    ObjectId.isValid(value) &&
    String(new ObjectId(value)) === value.toLowerCase()
  );
}

function idVariants(value) {
  if (value == null || value === "") return [];
  const stringId = String(value);
  if (!stringId) return [];
  const variants = [stringId];
  if (validId(stringId)) {
    variants.push(new ObjectId(stringId));
  }
  return variants;
}

function dateKey(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function normalizeSlot(slot) {
  if (!slot) return "";
  if (typeof slot === "string") return slot;

  if (typeof slot === "object") {
    const open = String(slot.open || slot.start || slot.from || "");
    const close = String(slot.close || slot.end || slot.to || "");

    if (slot.value) return String(slot.value);
    if (open && close) return `${open}-${close}`;
    return open || close || slot.label || "";
  }

  return String(slot);
}

async function fetchWebPush(db, booking) {
  try {
    if (!booking?.userId || !ObjectId.isValid(String(booking.userId))) {
      return false;
    }
    const user = await db.collection("users").findOne(
      { _id: new ObjectId(String(booking.userId)) },
      { projection: { webPushEnabled: 1 } }
    );
    return Boolean(user?.webPushEnabled);
  } catch (error) {
    console.error("Fetch Web Push status error:", error);
    return false;
  }
}

async function fetchExpoPush(db, booking) {
  try {
    if (!booking?.userId || !ObjectId.isValid(String(booking.userId))) {
      return false;
    }
    const user = await db.collection("users").findOne(
      { _id: new ObjectId(String(booking.userId)) },
      { projection: { expoPushEnabled: 1 } }
    );
    return Boolean(user?.expoPushEnabled);
  } catch (error) {
    console.error("Fetch Expo Push status error:", error);
    return false;
  }
}

async function normalizeBooking(db, booking) {
  const customerObj = booking.customer || booking.patient || {};
  const slotObject = booking.slot && typeof booking.slot === "object" ? booking.slot : {};
  const slotLabel = normalizeSlot(booking.slotTime || booking.slot);

  const [webPushEnabled, expoPushEnabled] = await Promise.all([
    fetchWebPush(db, booking),
    fetchExpoPush(db, booking),
  ]);

  const isEmergency =
    booking.isEmergency === true ||
    String(booking.priority || "").toLowerCase().includes("emergency");

  const createdByRole =
    booking.createdBy?.role ||
    booking.createdByRole ||
    booking.bookingSource ||
    "customer";

  return {
    id: String(booking._id),
    _id: String(booking._id),

    bookingReference: booking.bookingReference || "",
    token:
      booking.token ||
      booking.tokenNumber ||
      (booking.sequence != null
        ? `A${String(booking.sequence).padStart(3, "0")}`
        : "—"),
    sequence: booking.sequence ?? null,

    userId: booking.userId ? String(booking.userId) : "",
    userName: booking.userName || "",
    userEmail: booking.userEmail || "",

    createdBy: booking.createdBy || null,
    createdByRole,
    isDoctorCreated: createdByRole === "doctor" || Boolean(booking.isDoctorCreated),
    bookingSource: createdByRole,
    bookingType: booking.bookingType || "appointment",

    ownerId: booking.ownerId ? String(booking.ownerId) : "",
    ownerName: booking.ownerName || "",
    ownerEmail: booking.ownerEmail || "",
    ownerPhone: booking.ownerPhone || "",

    address: booking.address || "",
    city: booking.city || "",
    pincode: booking.pincode || "",
    category: booking.category || "clinic",
    collection: booking.collection || "clinics",

    clinicId: booking.clinicId ? String(booking.clinicId) : "",
    clinicName: booking.clinicName || "",
    storeId: booking.storeId ? String(booking.storeId) : "",
    storeName: booking.storeName || "",

    doctorId: booking.doctorId ? String(booking.doctorId) : "",
    doctorName: booking.doctorName || "",
    providerId: booking.providerId ? String(booking.providerId) : "",
    providerName: booking.providerName || "",
    staffId: booking.staffId ? String(booking.staffId) : "",
    staffName: booking.staffName || "",

    serviceName: booking.serviceName || "General Consultation",
    duration: booking.duration ?? null,

    date: dateKey(
      booking.date || booking.bookingDate || booking.createdAt || booking.expectedTurnAt
    ),
    time: booking.time || slotObject.checkupStartTime || slotObject.open || "",
    slot: slotLabel,
    slotValue: slotLabel,
    slotOpen: slotObject.open || "",
    slotClose: slotObject.close || "",
    checkupStartTime: slotObject.checkupStartTime || "",

    name:
      customerObj.name ||
      booking.customerName ||
      booking.patientName ||
      booking.name ||
      "Customer",
    phone:
      customerObj.phone ||
      booking.customerPhone ||
      booking.patientPhone ||
      booking.phone ||
      "",
    email: customerObj.email || booking.userEmail || "",
    age: customerObj.age ?? booking.customerAge ?? booking.age ?? "",
    gender: customerObj.gender || booking.customerGender || booking.gender || "",
    bookingFor: customerObj.bookingFor || booking.bookingFor || "other",

    priority: isEmergency ? "emergency" : "normal",
    isEmergency,
    arrivalTime: booking.arrivalTime ?? null,

    status: String(booking.status || "waiting").toLowerCase(),
    paymentStatus: String(booking.paymentStatus || "unpaid").toLowerCase(),
    razorpayOrderId: booking.razorpayOrderId || null,
    paymentId: booking.paymentId || null,
    amount: booking.amount ?? null,
    currency: booking.currency || "INR",

    webPushEnabled: Boolean(webPushEnabled),
    expoPushEnabled: Boolean(expoPushEnabled),

    expectedTurnAt:
      booking.expectedTurnAt || booking.expectedTurn || booking.checkupTime || null,
    createdAt: booking.createdAt || booking.bookingDate || null,
    updatedAt: booking.updatedAt || null,
  };
}

function buildBookingQuery(userId, role) {
  const variants = idVariants(userId);
  if (!variants.length) return null;

  const assignmentField = role === "doctor" ? "doctorId" : "staffId";
  return {
    $or: variants.map((id) => ({ [assignmentField]: id })),
  };
}

function isValidDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function bookingDateQuery(date) {
  const start = new Date(`${date}T00:00:00.000+05:30`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);

  return {
    $or: [
      { date },
      { bookingDate: date },
      { createdAt: { $gte: start, $lt: end } },
      { bookingDate: { $gte: start, $lt: end } },
    ],
  };
}

async function getAuthorizedContext() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return { response: json({ error: "Unauthorized" }, 401) };
  }

  const role = String(session.user.role || "").toLowerCase();
  if (!VALID_ROLES.includes(role)) {
    return { response: json({ error: "Forbidden" }, 403) };
  }

  const client = await clientPromise;
  const db = client.db(process.env.MONGODB);

  return {
    session,
    role,
    userId: String(session.user.id),
    client,
    db,
  };
}

// ======================================================
// GET: Fetch assigned customers
// ======================================================

export async function GET(request) {
  try {
    const context = await getAuthorizedContext();
    if (context.response) return context.response;

    const { session, userId, db } = context;
    const { searchParams } = new URL(request.url);

    const requestedRole = String(searchParams.get("role") || "").toLowerCase();
    const date = String(searchParams.get("date") || "");
    const requestedSlot = String(searchParams.get("slot") || "");

    if (!VALID_ROLES.includes(requestedRole)) {
      return json({ error: "Invalid team role" }, 400);
    }

    if (!isValidDate(date)) {
      return json({ error: "A valid date is required (YYYY-MM-DD)" }, 400);
    }

    if (String(session.user.role || "").toLowerCase() !== requestedRole) {
      return json({ error: "Forbidden" }, 403);
    }

    const bookingQuery = buildBookingQuery(userId, requestedRole);
    if (!bookingQuery) {
      return json({ error: "Invalid team member ID" }, 400);
    }

    const rawBookings = await db
      .collection("bookings")
      .find(bookingQuery)
      .sort({ sequence: 1, createdAt: 1 })
      .toArray();

    const filteredBookings = rawBookings.filter((booking) => {
      const bookingDate = dateKey(
        booking.date || booking.bookingDate || booking.createdAt || booking.expectedTurnAt
      );
      if (bookingDate !== date) return false;

      if (requestedSlot) {
        const slot = normalizeSlot(booking.slotTime || booking.slot);
        if (slot !== requestedSlot) return false;
      }

      return true;
    });

    const customers = await Promise.all(
      filteredBookings.map((booking) => normalizeBooking(db, booking))
    );

    const aheadCount = customers.filter(
      (c) => c.status === "waiting" || c.status === "serving"
    ).length;

    return json({
      customers,
      total: customers.length,
      aheadCount,
      date,
      slot: requestedSlot,
    });
  } catch (error) {
    console.error("GET /api/team/customer:", error);
    return json({ error: "Failed to load slot customers" }, 500);
  }
}

// ======================================================
// POST: Create manual booking (Doctor / Staff)
// ======================================================

export async function POST(request) {
  try {
    const context = await getAuthorizedContext();
    if (context.response) return context.response;

    const { session, role, userId, db } = context;
    const isDoctor = role === "doctor";
    const entityLabel = isDoctor ? "Patient" : "Customer";

    // 1. Validate JSON body
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON body" }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Invalid request data" }, 400);
    }

    const requestedRole = String(body.role || role).toLowerCase();
    if (!VALID_ROLES.includes(requestedRole) || requestedRole !== role) {
      return json({ error: "Forbidden: role mismatch" }, 403);
    }

    // 2. Customer / patient details
    const customerInput =
      body.customer && typeof body.customer === "object" && !Array.isArray(body.customer)
        ? body.customer
        : body.patient && typeof body.patient === "object" && !Array.isArray(body.patient)
          ? body.patient
          : {};

    const customerName = String(
      customerInput.name || body.customerName || body.patientName || body.name || ""
    ).trim();

    const rawPhone = String(
      customerInput.phone || body.customerPhone || body.phone || body.patientPhone || ""
    ).trim();

    const gender = String(
      customerInput.gender || body.customerGender || body.gender || ""
    ).trim();

    const rawAge =
      customerInput.age !== undefined && customerInput.age !== null && customerInput.age !== ""
        ? customerInput.age
        : body.customerAge ?? body.age;

    const bookingFor = String(
      customerInput.bookingFor || body.bookingFor || "other"
    ).toLowerCase();

    // Name validation
    if (!customerName) {
      return json({ error: `${entityLabel} name is required` }, 400);
    }
    if (customerName.length < 2 || customerName.length > 100) {
      return json({ error: `${entityLabel} name must contain 2 to 100 characters` }, 400);
    }
    if (!/^[\p{L}\p{M}\s.'-]+$/u.test(customerName)) {
      return json({ error: `${entityLabel} name contains invalid characters` }, 400);
    }

    // 3. Indian mobile validation
    if (!rawPhone) {
      return json({ error: `${entityLabel} mobile number is required` }, 400);
    }
    if (!/^[+\d\s()-]+$/.test(rawPhone)) {
      return json({ error: "Invalid mobile number format" }, 400);
    }

    let phoneDigits = rawPhone.replace(/[\s()-]/g, "");
    if (phoneDigits.startsWith("+91")) phoneDigits = phoneDigits.slice(3);
    else if (phoneDigits.startsWith("0091")) phoneDigits = phoneDigits.slice(4);
    else if (phoneDigits.startsWith("91") && phoneDigits.length === 12) phoneDigits = phoneDigits.slice(2);
    else if (phoneDigits.startsWith("0") && phoneDigits.length === 11) phoneDigits = phoneDigits.slice(1);

    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      return json(
        { error: "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9" },
        400
      );
    }
    const customerPhone = phoneDigits;

    // 4. Age validation
    if (rawAge === undefined || rawAge === null || String(rawAge) === "") {
      return json({ error: `${entityLabel} age is required` }, 400);
    }
    const customerAge = Number(rawAge);
    if (!Number.isInteger(customerAge) || customerAge < 0 || customerAge > 130) {
      return json(
        { error: `${entityLabel} age must be a whole number between 0 and 130` },
        400
      );
    }

    // 5. Gender validation
    if (!["Male", "Female", "Other"].includes(gender)) {
      return json({ error: `Select a valid ${entityLabel.toLowerCase()} gender` }, 400);
    }

    // 6. Date validation
    const date = String(body.date || "");
    if (!date || !isValidDate(date)) {
      return json({ error: "A valid appointment date is required (YYYY-MM-DD)" }, 400);
    }

    // 7. Priority validation
    const rawPriority =
      body.isEmergency === true
        ? "emergency"
        : String(body.priority || "normal").toLowerCase();

    if (!["normal", "emergency"].includes(rawPriority)) {
      return json({ error: "Select a valid booking priority" }, 400);
    }
    const priority = rawPriority;
    const isEmergency = priority === "emergency";

    // 8. Service validation
    const serviceName = String(body.serviceName || body.service || "").trim();
    if (!serviceName) {
      return json({ error: "Appointment service is required" }, 400);
    }

    // 9. Slot validation
    const rawSlot =
      body.slot && typeof body.slot === "object" && !Array.isArray(body.slot)
        ? body.slot
        : {};
    const normalizedSlot = normalizeSlot(body.slot);
    if (!normalizedSlot) {
      return json({ error: "A valid appointment session slot is required" }, 400);
    }

    const slotDetails = {
      open: String(rawSlot.open || ""),
      close: String(rawSlot.close || ""),
      checkupStartTime: String(
        rawSlot.checkupStartTime || rawSlot.checkupStart || rawSlot.open || ""
      ),
    };

    const time = String(
      body.time ||
        slotDetails.checkupStartTime ||
        slotDetails.open ||
        (typeof body.slot === "string" ? body.slot : "") ||
        ""
    );

    if (!time) {
      return json({ error: "Appointment time is required" }, 400);
    }

    // 10. Find authorized team profile in `team`
    const teamFilter = validId(userId)
      ? { _id: new ObjectId(userId), role }
      : { id: userId, role };

    const teamProfile = await db.collection("team").findOne(teamFilter);
    if (!teamProfile) {
      return json(
        { error: `${isDoctor ? "Doctor" : "Staff"} profile not found` },
        404
      );
    }

    const actorName = String(
      teamProfile.name ||
        teamProfile.fullName ||
        session?.user?.name ||
        (isDoctor ? "Doctor" : "Staff")
    );

    const actorEmail = String(session?.user?.email || teamProfile.email || "");

    // 11. Fetch clinic/store & owner details using clinicId (doctor) or storeId (staff)
    const category = String(teamProfile.category || (isDoctor ? "clinic" : "salon")).toLowerCase();
    const collectionName = getBusinessCollectionName(category);

    const rawPlaceId = isDoctor ? teamProfile.clinicId : teamProfile.storeId;
    const rawOwnerId = teamProfile.ownerId;

    const placeIdStr = rawPlaceId ? String(rawPlaceId) : "";
    const ownerIdStr = rawOwnerId ? String(rawOwnerId) : "";

    const placeFilter =
      placeIdStr && ObjectId.isValid(placeIdStr)
        ? { _id: new ObjectId(placeIdStr) }
        : { _id: placeIdStr };

    const ownerFilter =
      ownerIdStr && ObjectId.isValid(ownerIdStr)
        ? { _id: new ObjectId(ownerIdStr) }
        : { _id: ownerIdStr };

    const [placeDoc, ownerDoc] = await Promise.all([
      placeIdStr ? db.collection(collectionName).findOne(placeFilter) : null,
      ownerIdStr ? db.collection("owners").findOne(ownerFilter) : null,
    ]);

    if (!placeDoc) {
      return json(
        {
          error: `Linked ${category} details not found in "${collectionName}" collection`,
        },
        404
      );
    }

    const placeId = String(placeDoc._id);
    const placeName = String(
      placeDoc.name ||
        placeDoc.clinicName ||
        placeDoc.storeName ||
        placeDoc.businessName ||
        ""
    );

    const address = String(placeDoc.address || "");
    const city = String(placeDoc.city || "");
    const pincode = String(placeDoc.pincode || "");

    const ownerName = String(
      ownerDoc?.name || ownerDoc?.ownerName || placeDoc.ownerName || placeName
    );
    const ownerEmail = String(
      ownerDoc?.email || ownerDoc?.ownerEmail || placeDoc.ownerEmail || ""
    );
    const ownerPhone = String(
      ownerDoc?.phone || ownerDoc?.ownerPhone || placeDoc.phone || ""
    );

    // 12. Provider info (doctorId for doctor, staffId for staff)
    const assignmentField = isDoctor ? "doctorId" : "staffId";
    const providerId = String(userId);
    const providerName = actorName;

    // 13. Calculate amount from request or default to 0
    const amount = Number(body.amount ?? 0) || 0;

    // 14. Sequence & Token calculation
    const providerVariants = idVariants(providerId);
    const existingBookings = await db
      .collection("bookings")
      .find({
        [assignmentField]: { $in: providerVariants },
        ...bookingDateQuery(date),
      })
      .toArray();

    const slotBookings = existingBookings.filter(
      (booking) => normalizeSlot(booking.slotTime || booking.slot) === normalizedSlot
    );

    const aheadCount = slotBookings.filter((booking) => {
      const status = String(booking.status || "waiting").toLowerCase();
      return ["waiting", "serving", "in-progress"].includes(status);
    }).length;

    const sequence = slotBookings.length + 1;
    const token = `A${String(sequence).padStart(3, "0")}`;
    const duration = Math.max(1, Number(teamProfile.duration) || 20);
    const bookingType = String(body.bookingType || "appointment").toLowerCase();
    const now = new Date();

    // 15. Build MongoDB booking document
    const newBooking = {
      bookingReference: crypto.randomUUID(),
      token,
      sequence,

      userId: String(userId),
      userName: actorName,
      userEmail: actorEmail,

      createdBy: {
        id: String(userId),
        role,
        name: actorName,
        email: actorEmail,
      },

      ownerId: ownerIdStr,
      ownerName,
      ownerEmail,
      ownerPhone,

      address,
      city,
      pincode,
      category,
      collection: collectionName,

      ...(isDoctor
        ? {
            clinicId: placeId,
            clinicName: placeName,
            doctorId: providerId,
            doctorName: providerName,
          }
        : {
            storeId: placeId,
            storeName: placeName,
            staffId: validId(userId) ? new ObjectId(userId) : userId,
            staffName: providerName,
          }),

      providerId,
      providerName,

      serviceName,
      duration,

      date,
      time,
      slot: slotDetails,

      customer: {
        name: customerName,
        phone: customerPhone,
        bookingFor,
        age: customerAge,
        gender,
      },

      customerName,
      customerPhone,
      bookingFor,
      customerAge,
      customerGender: gender,

      priority,
      isEmergency,
      bookingType,
      arrivalTime: null,

      status: "waiting",
      paymentStatus: String(body.paymentStatus || "unpaid").toLowerCase(),
      razorpayOrderId: null,
      paymentId: null,
      amount,
      currency: "INR",

      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await db.collection("bookings").insertOne(newBooking);
    const createdBooking = {
      ...newBooking,
      _id: insertResult.insertedId,
    };

    const customer = await normalizeBooking(db, createdBooking);

    return json(
      {
        success: true,
        message: isDoctor
          ? "Patient booked successfully by doctor"
          : "Customer booked successfully by staff",
        role,
        createdBy: newBooking.createdBy,
        ...(isDoctor
          ? {
              clinicId: placeId,
              clinicName: placeName,
              doctorId: providerId,
              doctorName: providerName,
            }
          : {
              storeId: placeId,
              storeName: placeName,
              staffId: providerId,
              staffName: providerName,
            }),
        tokenNumber: token,
        aheadCount,
        amount,
        customer,
      },
      201
    );
  } catch (error) {
    console.error("POST /api/team/customer:", error);
    return json({ error: "Failed to book appointment" }, 500);
  }
}

// ======================================================
// PATCH: Start, complete or cancel booking
// ======================================================

export async function PATCH(request) {
  let mongoSession;

  try {
    const context = await getAuthorizedContext();
    if (context.response) return context.response;

    const { role, userId, client, db } = context;
    const isDoctor = role === "doctor";
    const entityLabel = isDoctor ? "patient" : "customer";

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON body" }, 400);
    }

    const requestedRole = String(body.role || role).toLowerCase();
    const bookingId = String(body.bookingId || body.customerId || "");
    let action = String(body.action || "").toLowerCase();

    if (!action && body.status) {
      const statusMap = {
        serving: "start",
        "in-progress": "start",
        completed: "complete",
        cancelled: "cancel",
        canceled: "cancel",
      };
      action = statusMap[String(body.status).toLowerCase()] || "";
    }

    const date = String(body.date || "");
    let requestedSlot = String(body.slot || "");

    if (!VALID_ROLES.includes(requestedRole) || requestedRole !== role) {
      return json({ error: "Forbidden: role mismatch" }, 403);
    }
    if (!validId(bookingId)) {
      return json({ error: "A valid bookingId is required" }, 400);
    }
    if (!["start", "complete", "cancel"].includes(action)) {
      return json({ error: 'Action must be "start", "complete", or "cancel"' }, 400);
    }
    if (!isValidDate(date)) {
      return json({ error: "A valid date is required (YYYY-MM-DD)" }, 400);
    }

    const assignmentField = isDoctor ? "doctorId" : "staffId";
    const assigneeVariants = idVariants(userId);
    if (!assigneeVariants.length) {
      return json({ error: "Invalid team member ID" }, 400);
    }

    const assignmentFilter = {
      _id: new ObjectId(bookingId),
      [assignmentField]: { $in: assigneeVariants },
    };

    const bookings = db.collection("bookings");
    const target = await bookings.findOne(assignmentFilter);

    if (!target) {
      return json({ error: "Booking not found or not assigned to you" }, 404);
    }

    const normalizedTarget = await normalizeBooking(db, target);
    if (normalizedTarget.date !== date) {
      return json({ error: "Booking does not belong to this date" }, 409);
    }

    if (!requestedSlot) requestedSlot = normalizedTarget.slot;
    const currentStatus = String(target.status || "waiting").toLowerCase();

    if (action === "start" && currentStatus !== "waiting") {
      return json({ error: `Cannot start a booking with status "${currentStatus}"` }, 409);
    }
    if (action === "complete" && currentStatus !== "serving") {
      return json(
        { error: `Only a ${entityLabel} with status "serving" can be completed` },
        409
      );
    }
    if (action === "cancel" && currentStatus === "completed") {
      return json({ error: "Completed bookings cannot be cancelled" }, 409);
    }

    const nextStatus =
      action === "start" ? "serving" : action === "complete" ? "completed" : "cancelled";

    const now = new Date();
    let updatedBooking = null;
    let conflict = null;
    let useTransaction = true;

    try {
      mongoSession = client.startSession();

      await mongoSession.withTransaction(async () => {
        conflict = null;
        updatedBooking = null;

        const freshTarget = await bookings.findOne(assignmentFilter, { session: mongoSession });
        if (!freshTarget) {
          conflict = { status: 404, error: "Booking not found or not assigned to you" };
          return;
        }

        const freshStatus = String(freshTarget.status || "waiting").toLowerCase();

        if (action === "start") {
          if (freshStatus !== "waiting") {
            conflict = {
              status: 409,
              error: `Booking is no longer waiting (current status: ${freshStatus})`,
            };
            return;
          }

          const activeBookings = await bookings
            .find(
              {
                [assignmentField]: { $in: assigneeVariants },
                status: { $in: ["serving", "in-progress"] },
                ...bookingDateQuery(date),
              },
              { session: mongoSession }
            )
            .toArray();

          const otherActive = activeBookings.find((booking) => {
            if (String(booking._id) === bookingId) return false;
            const activeDate = dateKey(
              booking.date || booking.bookingDate || booking.createdAt || booking.expectedTurnAt
            );
            const activeSlot = normalizeSlot(booking.slotTime || booking.slot);
            return activeDate === date && (!requestedSlot || activeSlot === requestedSlot);
          });

          if (otherActive) {
            conflict = {
              status: 409,
              error: `Another ${entityLabel} is already being served. Mark that ${entityLabel} Done first.`,
              activeBookingId: String(otherActive._id),
            };
            return;
          }
        } else if (action === "complete" && freshStatus !== "serving") {
          conflict = {
            status: 409,
            error: `Only a serving ${entityLabel} can be completed (current status: ${freshStatus})`,
          };
          return;
        } else if (action === "cancel" && freshStatus === "completed") {
          conflict = { status: 409, error: "Completed bookings cannot be cancelled" };
          return;
        }

        const updateFields = {
          status: nextStatus,
          updatedAt: now,
          ...(action === "start"
            ? { checkupStartedAt: now }
            : action === "complete"
              ? { checkupCompletedAt: now }
              : { cancelledAt: now }),
        };

        const result = await bookings.updateOne(
          {
            _id: freshTarget._id,
            [assignmentField]: { $in: assigneeVariants },
            status: freshTarget.status ?? "waiting",
          },
          { $set: updateFields },
          { session: mongoSession }
        );

        if (result.modifiedCount !== 1) {
          conflict = {
            status: 409,
            error: "Booking changed concurrently. Refresh and try again.",
          };
          return;
        }

        updatedBooking = await bookings.findOne(
          { _id: freshTarget._id },
          { session: mongoSession }
        );
      });
    } catch (txError) {
      useTransaction = false;

      if (
        txError?.code === 20 ||
        /transaction numbers are only allowed|replica set|does not support transactions/i.test(
          String(txError?.message || "")
        )
      ) {
        if (action === "start") {
          const activeBookings = await bookings
            .find({
              [assignmentField]: { $in: assigneeVariants },
              status: { $in: ["serving", "in-progress"] },
              ...bookingDateQuery(date),
            })
            .toArray();

          const otherActive = activeBookings.find((booking) => {
            if (String(booking._id) === bookingId) return false;
            const activeDate = dateKey(
              booking.date || booking.bookingDate || booking.createdAt || booking.expectedTurnAt
            );
            const activeSlot = normalizeSlot(booking.slotTime || booking.slot);
            return activeDate === date && (!requestedSlot || activeSlot === requestedSlot);
          });

          if (otherActive) {
            return json(
              {
                error: `Another ${entityLabel} is already being served. Mark that ${entityLabel} Done first.`,
                activeBookingId: String(otherActive._id),
              },
              409
            );
          }
        }

        const updateFields = {
          status: nextStatus,
          updatedAt: now,
          ...(action === "start"
            ? { checkupStartedAt: now }
            : action === "complete"
              ? { checkupCompletedAt: now }
              : { cancelledAt: now }),
        };

        const expectedStatus =
          action === "start"
            ? "waiting"
            : action === "complete"
              ? "serving"
              : currentStatus;

        const result = await bookings.updateOne(
          {
            _id: new ObjectId(bookingId),
            [assignmentField]: { $in: assigneeVariants },
            status: expectedStatus,
          },
          { $set: updateFields }
        );

        if (result.modifiedCount === 1) {
          updatedBooking = await bookings.findOne({ _id: new ObjectId(bookingId) });
        }
      } else {
        throw txError;
      }
    }

    if (useTransaction && conflict) {
      return json(
        {
          error: conflict.error,
          ...(conflict.activeBookingId ? { activeBookingId: conflict.activeBookingId } : {}),
        },
        conflict.status
      );
    }

    if (!updatedBooking) {
      return json({ error: "Could not update booking status" }, 409);
    }

    const customer = await normalizeBooking(db, updatedBooking);

    return json({
      success: true,
      action,
      status: nextStatus,
      customer,
      message:
        action === "start"
          ? isDoctor
            ? "Checkup started"
            : "Service started"
          : action === "complete"
            ? isDoctor
              ? "Patient marked as completed"
              : "Customer marked as completed"
            : "Booking cancelled",
    });
  } catch (error) {
    console.error("PATCH /api/team/customer:", error);
    return json({ error: "Failed to update booking status" }, 500);
  } finally {
    if (mongoSession) {
      await mongoSession.endSession();
    }
  }
}