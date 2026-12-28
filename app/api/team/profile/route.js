
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

const TEAM_ROLES = ["doctor", "staff"];

const CATEGORY_CONFIG = {
  clinic: {
    collection: "clinics",
    idFields: ["clinicId"],
  },
  saloon: {
    collection: "saloons",
    idFields: ["saloonId", "salonId"],
  },
  salon: {
    collection: "saloons",
    idFields: ["saloonId", "salonId"],
  },
  "beauty-parlour": {
    collection: "parlour",
    idFields: ["parlourId", "beautyParlourId"],
  },
  "beauty-parlor": {
    collection: "parlour",
    idFields: ["parlourId", "beautyParlourId"],
  },
  diagnostic: {
    collection: "diagnostic",
    idFields: ["diagnosticId"],
  },
  "diagnostic-centre": {
    collection: "diagnostic",
    idFields: ["diagnosticId"],
  },
};

const BUSINESS_ID_FIELDS = [
  "clinicId",
  "saloonId",
  "salonId",
  "parlourId",
  "beautyParlourId",
  "diagnosticId",
  "businessId",
];

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const PROTECTED_BOOKING_STATUSES = [
  "completed",
  "cancelled",
  "skipped",
  "refunded",
  "failed",
  "rejected",
  "serving",
  "in-progress",
  "your-turn",
];

function json(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^[6-9]\d{9}$/.test(phone);
}

function isObjectId(value) {
  return (
    typeof value === "string" &&
    ObjectId.isValid(value) &&
    String(new ObjectId(value)) === value
  );
}

function getIndiaDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function normalizeHolidayDates(dates) {
  if (!Array.isArray(dates) || dates.length > 365) {
    return null;
  }

  const validDates = [];
  const seen = new Set();

  for (const value of dates) {
    if (typeof value !== "string") {
      return null;
    }

    const date = value.trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return null;
    }

    const parsed = new Date(`${date}T00:00:00.000Z`);

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      return null;
    }

    if (!seen.has(date)) {
      seen.add(date);
      validDates.push(date);
    }
  }

  return validDates.sort();
}

function getActiveHolidayDates(dates) {
  const today = getIndiaDateString();

  return (Array.isArray(dates) ? dates : [])
    .filter(
      (date) =>
        typeof date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        date >= today
    )
    .sort();
}

/* =========================================================
   DUPLICATE EMAIL / PHONE VALIDATION
========================================================= */


async function isContactAlreadyRegistered(
  db,
  { email, phone },
  role,
  currentMemberId
) {
  const conditions = [];

  if (email?.trim()) {
    const emailRegex = {
      $regex: `^${escapeRegex(email.trim())}$`,
      $options: "i",
    };

    conditions.push({
      $or: [
        { email: emailRegex },
        { emailAddress: emailRegex },
      ],
    });
  }

  if (phone?.trim()) {
    const cleanPhone = phone.trim();

    conditions.push({
      $or: [
        { phone: cleanPhone },
        { phoneNumber: cleanPhone },
        { mobile: cleanPhone },
      ],
    });
  }

  if (!conditions.length) {
    return {
      exists: false,
      field: null,
    };
  }

  const filter = {
    role: {
      $regex: `^${escapeRegex(role)}$`,
      $options: "i",
    },
    _id: {
      $ne: currentMemberId,
    },
    $or: conditions,
  };

  const existingMember = await db
    .collection("team")
    .findOne(filter, {
      projection: {
        _id: 1,
        email: 1,
        emailAddress: 1,
        phone: 1,
        phoneNumber: 1,
        mobile: 1,
      },
    });

  if (!existingMember) {
    return {
      exists: false,
      field: null,
    };
  }

  const emailMatched =
    email?.trim() &&
    [existingMember.email, existingMember.emailAddress].some(
      (value) =>
        value &&
        String(value).trim().toLowerCase() ===
          email.trim().toLowerCase()
    );

  const phoneMatched =
    phone?.trim() &&
    [
      existingMember.phone,
      existingMember.phoneNumber,
      existingMember.mobile,
    ].some(
      (value) =>
        value &&
        String(value).trim() === phone.trim()
    );

  return {
    exists: true,
    field:
      emailMatched && phoneMatched
        ? "email and phone number"
        : emailMatched
          ? "email"
          : "phone number",
  };
}


/* =========================================================
   TEAM MEMBER AUTHENTICATION
========================================================= */

async function getTeamMember(team, sessionUser) {
  const role = normalizeRole(sessionUser.role);

  const id = String(
    sessionUser.id || sessionUser._id || ""
  ).trim();

  if (id) {
    const identityConditions = [];

    if (isObjectId(id)) {
      identityConditions.push({
        _id: new ObjectId(id),
      });
    }

    identityConditions.push(
      { teamMemberId: id },
      { employeeId: id },
      { id }
    );

    const member = await team.findOne({
      $or: identityConditions,
    });

    if (member) {
      return normalizeRole(member.role) === role
        ? member
        : null;
    }
  }

  const email = String(sessionUser.email || "")
    .trim()
    .toLowerCase();

  if (!email) return null;

  return team.findOne({
    role: {
      $regex: `^${escapeRegex(role)}$`,
      $options: "i",
    },
    $or: [
      {
        email: {
          $regex: `^${escapeRegex(email)}$`,
          $options: "i",
        },
      },
      {
        emailAddress: {
          $regex: `^${escapeRegex(email)}$`,
          $options: "i",
        },
      },
    ],
  });
}

/* =========================================================
   BUSINESS NAME
========================================================= */

async function getBusinessName(db, member) {
  const category = String(member?.category || "")
    .trim()
    .toLowerCase();

  const config = CATEGORY_CONFIG[category];

  if (!config) return "";

  const businessId =
    config.idFields
      .map((field) => member[field])
      .find(
        (value) =>
          value != null && String(value).trim()
      ) ??
    BUSINESS_ID_FIELDS.map((field) => member[field]).find(
      (value) =>
        value != null && String(value).trim()
    );

  if (businessId == null) return "";

  const id = String(businessId).trim();

  const identityConditions = [
    { _id: id },
    { businessId: id },
    { clinicId: id },
    { saloonId: id },
    { salonId: id },
    { parlourId: id },
    { beautyParlourId: id },
    { diagnosticId: id },
  ];

  if (isObjectId(id)) {
    identityConditions.push({
      _id: new ObjectId(id),
    });
  }

  const business = await db
    .collection(config.collection)
    .findOne(
      { $or: identityConditions },
      {
        projection: {
          name: 1,
          businessName: 1,
          clinicName: 1,
          saloonName: 1,
          salonName: 1,
          parlourName: 1,
          diagnosticName: 1,
        },
      }
    );

  return (
    business?.businessName ||
    business?.name ||
    business?.clinicName ||
    business?.saloonName ||
    business?.salonName ||
    business?.parlourName ||
    business?.diagnosticName ||
    ""
  );
}

/* =========================================================
   PROFILE SERIALIZATION
========================================================= */

function serializeProfile(member, businessName = "") {
  if (!member) return null;

  return {
    id: String(member._id),

    name: member.name || member.fullName || "",

    email: member.email || member.emailAddress || "",

    phone: member.phone || member.mobile || "",

    role: normalizeRole(member.role),

    category: member.category || "",

    clinicId: member.clinicId
      ? String(member.clinicId)
      : "",

    businessName,

    profileImage:
      member.profileImage ||
      member.image ||
      member.imageUrl ||
      member.photo ||
      "",

    experience: member.experience ?? null,

    specialization: member.specialization || "",

    fee:
      member.fee ??
      member.checkupFee ??
      member.charge ??
      "",

    duration:
      member.duration ??
      member.checkupDuration ??
      null,

    services: Array.isArray(member.services)
      ? member.services
      : [],

    schedule: member.schedule || {},

    holidayDates: getActiveHolidayDates(
      member.holidayDates
    ),
  };
}

/* =========================================================
   SCHEDULE NORMALIZATION
========================================================= */

function normalizeSlotTime(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase();
}

function normalizeScheduleSlots(day) {
  if (!day || typeof day !== "object") {
    return [];
  }

  if (day.active === false) {
    return [];
  }

  const slots = Array.isArray(day)
    ? day
    : Array.isArray(day.slots)
      ? day.slots
      : [];

  return slots.filter(
    (slot) =>
      slot &&
      typeof slot === "object" &&
      slot.active !== false &&
      slot.open &&
      slot.close
  );
}

function normalizeWeeklySchedule(schedule) {
  const normalized = {};

  for (const day of WEEKDAYS) {
    const capitalizedDay =
      day.charAt(0).toUpperCase() + day.slice(1);

    const dayData =
      schedule?.[day] ?? schedule?.[capitalizedDay];

    const inputSlots = Array.isArray(dayData)
      ? dayData
      : Array.isArray(dayData?.slots)
        ? dayData.slots
        : [];

    const slots = inputSlots
      .filter(
        (slot) =>
          slot &&
          typeof slot === "object" &&
          !Array.isArray(slot) &&
          slot.active !== false &&
          slot.open &&
          slot.close
      )
      .map((slot) => ({
        ...slot,
        active: true,
      }));

    normalized[day] = {
      active: slots.length > 0,
      slots,
    };
  }

  return normalized;
}

/* =========================================================
   BOOKING MATCHING
========================================================= */

function getBookingSlot(booking) {
  const slot =
    booking.slot ??
    booking.timeSlot ??
    booking.appointmentSlot;

  if (
    slot &&
    typeof slot === "object" &&
    !Array.isArray(slot)
  ) {
    return {
      open: normalizeSlotTime(
        slot.open ??
        booking.slotOpen ??
        booking.openTime
      ),

      close: normalizeSlotTime(
        slot.close ??
        booking.slotClose ??
        booking.closeTime
      ),

      checkupStartTime: normalizeSlotTime(
        slot.checkupStartTime ??
        booking.checkupStartTime
      ),
    };
  }

  if (typeof slot === "string") {
    const match = slot.match(
      /^\s*(.*?)\s*-\s*(.*?)\s*$/
    );

    if (match) {
      return {
        open: normalizeSlotTime(match[1]),
        close: normalizeSlotTime(match[2]),
        checkupStartTime: normalizeSlotTime(
          booking.checkupStartTime
        ),
      };
    }
  }

  const open =
    booking.slotOpen ??
    booking.openTime ??
    booking.open;

  const close =
    booking.slotClose ??
    booking.closeTime ??
    booking.close;

  if (open && close) {
    return {
      open: normalizeSlotTime(open),
      close: normalizeSlotTime(close),
      checkupStartTime: normalizeSlotTime(
        booking.checkupStartTime
      ),
    };
  }

  return null;
}

function bookingSlotMatchesSchedule(
  booking,
  availableSlots
) {
  const bookingSlot = getBookingSlot(booking);

  if (
    !bookingSlot?.open ||
    !bookingSlot?.close
  ) {
    return false;
  }

  return availableSlots.some((scheduleSlot) => {
    const sameOpen =
      normalizeSlotTime(scheduleSlot.open) ===
      bookingSlot.open;

    const sameClose =
      normalizeSlotTime(scheduleSlot.close) ===
      bookingSlot.close;

    const sameCheckupStart =
      !bookingSlot.checkupStartTime ||
      normalizeSlotTime(
        scheduleSlot.checkupStartTime
      ) === bookingSlot.checkupStartTime;

    return (
      sameOpen &&
      sameClose &&
      sameCheckupStart
    );
  });
}

function getBookingWeekday(date) {
  const value = String(date || "");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const parsed = new Date(
    `${value}T00:00:00.000Z`
  );

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return WEEKDAYS[
    (parsed.getUTCDay() + 6) % 7
  ] === undefined
    ? "sunday"
    : [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ][parsed.getUTCDay()];
}

/* =========================================================
   BOOKING IDENTITY
========================================================= */

function getBookingIdentityFilter(member, role) {
  const identityField =
    role === "doctor" ? "doctorId" : "staffId";

  const ids = [
    member._id,
    member.teamMemberId,
    member.employeeId,
    member.id,
  ]
    .filter(
      (value) =>
        value != null && String(value).trim()
    )
    .map(String);

  const uniqueIds = [...new Set(ids)];

  const conditions = uniqueIds.map((id) => ({
    [identityField]: id,
  }));

  if (isObjectId(String(member._id))) {
    conditions.push({
      [identityField]: new ObjectId(
        String(member._id)
      ),
    });
  }

  return {
    $or: conditions,
  };
}

/* =========================================================
   BOOKING UPDATE HELPERS
========================================================= */

function getBookingUpdateFields(role, reason) {
  const updateFields = {
    status: "pending",
    byTeamMember: true,
    reason,
    updatedAt: new Date(),
  };

  if (role === "doctor") {
    updateFields.byDoctor = true;
  } else {
    updateFields.byStaff = true;
  }

  return updateFields;
}

async function updateScheduleAffectedBookings(
  db,
  member,
  newSchedule,
  role
) {
  const bookings = db.collection("bookings");

  const today = getIndiaDateString();

  const existingBookings = await bookings
    .find({
      $and: [
        getBookingIdentityFilter(member, role),
        {
          date: { $gte: today },
        },
        {
          status: {
            $nin: PROTECTED_BOOKING_STATUSES,
          },
        },
      ],
    })
    .toArray();

  const affectedIds = [];

  for (const booking of existingBookings) {
    const weekday = getBookingWeekday(
      booking.date
    );

    if (!weekday) continue;

    const capitalizedDay =
      weekday.charAt(0).toUpperCase() +
      weekday.slice(1);

    const daySchedule =
      newSchedule[weekday] ??
      newSchedule[capitalizedDay];

    const availableSlots =
      normalizeScheduleSlots(daySchedule);

    if (
      !bookingSlotMatchesSchedule(
        booking,
        availableSlots
      )
    ) {
      affectedIds.push(booking._id);
    }
  }

  if (!affectedIds.length) return 0;

  const result = await bookings.updateMany(
    {
      _id: { $in: affectedIds },
      status: {
        $nin: PROTECTED_BOOKING_STATUSES,
      },
    },
    {
      $set: getBookingUpdateFields(
        role,
        role === "doctor"
          ? "Doctor updated their availability."
          : "Staff member updated their availability."
      ),
    }
  );

  console.log(`${role} schedule booking update:`, {
    memberId: String(member._id),
    scannedBookings: existingBookings.length,
    affectedBookings: result.modifiedCount,
  });

  return result.modifiedCount || 0;
}

async function updateHolidayAffectedBookings(
  db,
  member,
  role,
  newlyAddedHolidays
) {
  if (!newlyAddedHolidays.length) return 0;

  const today = getIndiaDateString();

  const result = await db
    .collection("bookings")
    .updateMany(
      {
        $and: [
          getBookingIdentityFilter(member, role),
          {
            date: {
              $in: newlyAddedHolidays.filter(
                (date) => date >= today
              ),
            },
          },
          {
            status: {
              $nin: PROTECTED_BOOKING_STATUSES,
            },
          },
        ],
      },
      {
        $set: getBookingUpdateFields(
          role,
          role === "doctor"
            ? "Doctor declared this date as a holiday."
            : "Staff member declared this date as a holiday."
        ),
      }
    );

  console.log(`${role} holiday booking update:`, {
    memberId: String(member._id),
    holidays: newlyAddedHolidays,
    affectedBookings: result.modifiedCount,
  });

  return result.modifiedCount || 0;
}

/* =========================================================
   AUTHENTICATION CONTEXT
========================================================= */

async function getContext() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return {
      error: json(
        { message: "Please log in first." },
        401
      ),
    };
  }

  const role = normalizeRole(
    session.user.role
  );

  if (!TEAM_ROLES.includes(role)) {
    return {
      error: json(
        {
          message:
            "Only doctor and staff accounts can access this profile.",
        },
        403
      ),
    };
  }

  const client = await clientPromise;
  const db = client.db(process.env.MONGODB);
  const team = db.collection("team");

  const member = await getTeamMember(
    team,
    session.user
  );

  if (!member) {
    return {
      error: json(
        {
          message: "Team member account not found.",
        },
        404
      ),
    };
  }

  return {
    db,
    team,
    member,
    role,
  };
}

/* =========================================================
   GET /api/team/profile
========================================================= */

export async function GET() {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { db, member } = context;

    const businessName = await getBusinessName(
      db,
      member
    );

    return json({
      success: true,
      profile: serializeProfile(
        member,
        businessName
      ),
    });
  } catch (error) {
    console.error(
      "GET team profile error:",
      error
    );

    return json(
      {
        message: "Failed to load your profile.",
      },
      500
    );
  }
}

/* =========================================================
   PUT /api/team/profile
========================================================= */

export async function PUT(request) {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { db, team, member, role } = context;

    let body;

    try {
      body = await request.json();
    } catch {
      return json(
        {
          message: "Invalid JSON request body.",
        },
        400
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return json(
        { message: "Invalid request body." },
        400
      );
    }

    if (
      body.role !== undefined &&
      normalizeRole(body.role) !== role
    ) {
      return json(
        {
          message: "Forbidden: role mismatch.",
        },
        403
      );
    }

    const update = {};

    let emailToCheck = "";
    let phoneToCheck = "";

    let scheduleToUpdate = null;
    let holidayDatesToUpdate = null;

    /* =========================
       NAME
    ========================= */

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name || name.length > 100) {
        return json(
          {
            message:
              "Name is required and must be under 100 characters.",
          },
          400
        );
      }

      update.name = name;
    }

    /* =========================
       EMAIL
    ========================= */

    if (body.email !== undefined) {
      const email = String(body.email || "")
        .trim()
        .toLowerCase();

      if (email && !isValidEmail(email)) {
        return json(
          {
            message: "Please enter a valid email.",
          },
          400
        );
      }

      emailToCheck = email;

      update.email = email || null;

      if (Object.hasOwn(member, "emailAddress")) {
        update.emailAddress = email || null;
      }
    }

    /* =========================
       PHONE
    ========================= */

    if (body.phone !== undefined) {
      const phone = String(body.phone || "")
        .replace(/\s+/g, "");

      if (phone && !isValidPhone(phone)) {
        return json(
          {
            message:
              "Enter a valid 10-digit Indian mobile number.",
          },
          400
        );
      }

      phoneToCheck = phone;

      update.phone = phone || null;

      if (Object.hasOwn(member, "mobile")) {
        update.mobile = phone || null;
      }
    }

    /* =========================
       DUPLICATE CONTACT CHECK
    ========================= */

    if (emailToCheck || phoneToCheck) {
      const duplicateCheck =
        await isContactAlreadyRegistered(
          db,
          {
            email: emailToCheck,
            phone: phoneToCheck,
          },
          role,
          member._id
        );

      if (duplicateCheck.exists) {
        return json(
          {
            message: `This ${duplicateCheck.field} is already registered for another ${role} or account.`,
          },
          409
        );
      }
    }

    /* =========================
       EXPERIENCE
    ========================= */

    if (body.experience !== undefined) {
      if (
        body.experience === null ||
        body.experience === ""
      ) {
        update.experience = null;
      } else {
        const experience = Number(
          body.experience
        );

        if (
          !Number.isFinite(experience) ||
          experience < 0 ||
          experience > 100
        ) {
          return json(
            {
              message:
                "Experience must be between 0 and 100 years.",
            },
            400
          );
        }

        update.experience = experience;
      }
    }

    /* =========================
       PROFILE IMAGE
    ========================= */

    if (body.profileImage !== undefined) {
      const imageUrl = String(
        body.profileImage || ""
      ).trim();

      if (imageUrl) {
        try {
          const parsedUrl = new URL(imageUrl);

          const validCloudinaryHost =
            parsedUrl.hostname === "res.cloudinary.com" ||
            parsedUrl.hostname.endsWith(
              ".res.cloudinary.com"
            );

          if (
            parsedUrl.protocol !== "https:" ||
            !validCloudinaryHost ||
            parsedUrl.username ||
            parsedUrl.password ||
            parsedUrl.port
          ) {
            return json(
              {
                message:
                  "Please provide a valid Cloudinary image URL.",
              },
              400
            );
          }
        } catch {
          return json(
            {
              message: "Invalid profile image URL.",
            },
            400
          );
        }

        update.profileImage = imageUrl;

        if (Object.hasOwn(member, "image")) {
          update.image = imageUrl;
        }

        if (Object.hasOwn(member, "imageUrl")) {
          update.imageUrl = imageUrl;
        }

        if (Object.hasOwn(member, "photo")) {
          update.photo = imageUrl;
        }
      } else {
        update.profileImage = null;

        if (Object.hasOwn(member, "image")) {
          update.image = null;
        }

        if (Object.hasOwn(member, "imageUrl")) {
          update.imageUrl = null;
        }

        if (Object.hasOwn(member, "photo")) {
          update.photo = null;
        }
      }
    }

    /* =========================
       DOCTOR-ONLY FIELDS
    ========================= */

    if (role === "doctor") {
      if (body.specialization !== undefined) {
        const specialization = String(
          body.specialization || ""
        ).trim();

        if (specialization.length > 150) {
          return json(
            {
              message:
                "Specialization is too long.",
            },
            400
          );
        }

        update.specialization = specialization;
      }

      if (body.fee !== undefined) {
        if (
          body.fee === null ||
          body.fee === ""
        ) {
          update.fee = null;
        } else {
          const fee = Number(body.fee);

          if (
            !Number.isFinite(fee) ||
            fee < 0
          ) {
            return json(
              {
                message:
                  "Fee must be zero or greater.",
              },
              400
            );
          }

          update.fee = fee;
        }
      }

      if (body.duration !== undefined) {
        if (
          body.duration === null ||
          body.duration === ""
        ) {
          update.duration = null;
        } else {
          const duration = Number(
            body.duration
          );

          if (
            !Number.isInteger(duration) ||
            duration < 1 ||
            duration > 480
          ) {
            return json(
              {
                message:
                  "Duration must be between 1 and 480 minutes.",
              },
              400
            );
          }

          update.duration = duration;
        }
      }
    }

    /* =========================
       SERVICES
    ========================= */

    if (body.services !== undefined) {
      if (!Array.isArray(body.services)) {
        return json(
          {
            message: "Services must be an array.",
          },
          400
        );
      }

      if (body.services.length > 100) {
        return json(
          {
            message:
              "You can add up to 100 services.",
          },
          400
        );
      }

      const normalizedServices = [];
      const seen = new Set();

      for (const service of body.services) {
        let normalizedService;

        if (typeof service === "string") {
          const name = service.trim();

          if (!name) continue;

          normalizedService = name;
        } else if (
          service &&
          typeof service === "object" &&
          !Array.isArray(service) &&
          typeof service.name === "string"
        ) {
          const name = service.name.trim();

          if (!name) continue;

          normalizedService = {
            ...service,
            name,
          };
        } else {
          return json(
            {
              message:
                "Each service must be a string or an object with a name.",
            },
            400
          );
        }

        const key = (
          typeof normalizedService === "string"
            ? normalizedService
            : normalizedService.name
        ).toLowerCase();

        if (seen.has(key)) continue;

        seen.add(key);
        normalizedServices.push(
          normalizedService
        );
      }

      update.services = normalizedServices;
    }

    /* =========================
       SCHEDULE
    ========================= */

    if (body.schedule !== undefined) {
      if (
        !body.schedule ||
        typeof body.schedule !== "object" ||
        Array.isArray(body.schedule)
      ) {
        return json(
          {
            message: "Invalid schedule format.",
          },
          400
        );
      }

      const newSchedule =
        normalizeWeeklySchedule(body.schedule);

      const oldSchedule =
        normalizeWeeklySchedule(
          member.schedule || {}
        );

      if (
        JSON.stringify(oldSchedule) !==
        JSON.stringify(newSchedule)
      ) {
        scheduleToUpdate = newSchedule;
        update.schedule = newSchedule;
      }
    }

    /* =========================
       HOLIDAYS
    ========================= */

    if (body.holidayDates !== undefined) {
      const normalizedDates =
        normalizeHolidayDates(
          body.holidayDates
        );

      if (normalizedDates === null) {
        return json(
          {
            message:
              "Holiday dates must be an array of valid YYYY-MM-DD dates, with at most 365 entries.",
          },
          400
        );
      }

      const previousDates = Array.isArray(
        member.holidayDates
      )
        ? member.holidayDates.filter(
            (date) =>
              typeof date === "string" &&
              /^\d{4}-\d{2}-\d{2}$/.test(date) &&
              date < getIndiaDateString()
          )
        : [];

      const mergedDates = [
        ...new Set([
          ...previousDates,
          ...normalizedDates,
        ]),
      ].sort();

      const oldActiveDates =
        getActiveHolidayDates(
          member.holidayDates
        );

      const newActiveDates =
        getActiveHolidayDates(
          mergedDates
        );

      if (
        JSON.stringify(oldActiveDates) !==
        JSON.stringify(newActiveDates)
      ) {
        holidayDatesToUpdate = newActiveDates.filter(
          (date) => !oldActiveDates.includes(date)
        );

        update.holidayDates = mergedDates;
      }
    }

    /* =========================
       NO CHANGES
    ========================= */

    if (Object.keys(update).length === 0) {
      return json(
        {
          message:
            "No valid profile changes were provided.",
        },
        400
      );
    }

    update.updatedAt = new Date();

    /* =========================
       SAVE PROFILE
    ========================= */

    const result = await team.updateOne(
      {
        _id: member._id,
      },
      {
        $set: update,
      }
    );

    if (!result.matchedCount) {
      return json(
        {
          message:
            "Team member account was not found.",
        },
        404
      );
    }

    /* =========================
       UPDATE AFFECTED BOOKINGS
    ========================= */

    let affectedScheduleBookings = 0;
    let affectedHolidayBookings = 0;

    if (scheduleToUpdate) {
      affectedScheduleBookings =
        await updateScheduleAffectedBookings(
          db,
          member,
          scheduleToUpdate,
          role
        );
    }

    if (
      holidayDatesToUpdate &&
      holidayDatesToUpdate.length > 0
    ) {
      affectedHolidayBookings =
        await updateHolidayAffectedBookings(
          db,
          member,
          role,
          holidayDatesToUpdate
        );
    }

    /* =========================
       FETCH UPDATED PROFILE
    ========================= */

    const updatedMember = await team.findOne({
      _id: member._id,
    });

    const businessName = await getBusinessName(
      db,
      updatedMember
    );

    return json({
      success: true,
      message: "Profile updated successfully.",

      affectedBookings: {
        schedule: affectedScheduleBookings,
        holidays: affectedHolidayBookings,
        total:
          affectedScheduleBookings +
          affectedHolidayBookings,
      },

      profile: serializeProfile(
        updatedMember,
        businessName
      ),
    });
  } catch (error) {
    console.error(
      "PUT team profile error:",
      error
    );

    return json(
      {
        message:
          "Failed to process your profile update.",
      },
      500
    );
  }
}

/* =========================================================
   DELETE /api/team/profile
   REMOVE PROFILE IMAGE
========================================================= */

export async function DELETE() {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { db, team, member } = context;

    await team.updateOne(
      {
        _id: member._id,
      },
      {
        $unset: {
          profileImage: "",
          image: "",
          imageUrl: "",
          photo: "",
        },
        $set: {
          updatedAt: new Date(),
        },
      }
    );

    const updatedMember = await team.findOne({
      _id: member._id,
    });

    const businessName = updatedMember
      ? await getBusinessName(
          db,
          updatedMember
        )
      : "";

    return json({
      success: true,
      message:
        "Profile image removed successfully.",

      profile: serializeProfile(
        updatedMember,
        businessName
      ),
    });
  } catch (error) {
    console.error(
      "DELETE team profile image error:",
      error
    );

    return json(
      {
        message:
          "Failed to remove the profile image.",
      },
      500
    );
  }
}
