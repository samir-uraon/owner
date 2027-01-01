import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

const TEAM_ROLES = ["doctor", "staff"];

const CATEGORY_CONFIG = {
  clinic: {
    collection: "clinics",
    idField: "clinicId",
  },
  saloon: {
    collection: "saloons",
    idField: "storeId",
  },
  salon: {
    collection: "saloons",
    idField: "storeId",
  },
  "beauty-parlour": {
    collection: "parlour",
    idField: "storeId",
  },
  "beauty-parlor": {
    collection: "parlour",
    idField: "storeId",
  },
  diagnostic: {
    collection: "diagnostic",
    idField: "storeId",
  },
  "diagnostic-centre": {
    collection: "diagnostic",
    idField: "storeId",
  },
};

const BUSINESS_ID_FIELDS = ["clinicId", "storeId"];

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

function validId(value) {
  return typeof value === "string" && ObjectId.isValid(value);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSlotTime(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase();
}

function normalizeSchedule(schedule = {}) {
  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  return Object.fromEntries(
    days.map((day) => {
      const entry =
        schedule?.[day] ||
        schedule?.[day.toLowerCase()] ||
        {};

      const rawSlots = Array.isArray(entry)
        ? entry
        : Array.isArray(entry.slots)
          ? entry.slots
          : [];

      const slots = rawSlots
        .filter(
          (slot) =>
            slot &&
            typeof slot === "object" &&
            (slot.open || slot.start) &&
            (slot.close || slot.end)
        )
        .map((slot) => ({
          open: slot.open || slot.start || "",
          close: slot.close || slot.end || "",
          capacity: Number(slot.capacity ?? 0),
          checkupStartTime:
            slot.checkupStartTime ||
            slot.open ||
            slot.start ||
            "",
          active: slot.active ?? true,
        }));

      return [
        day,
        {
          active: slots.length > 0,
          slots,
        },
      ];
    })
  );
}

function getBookingSlot(booking) {
  const slot =
    booking.slot ??
    booking.timeSlot ??
    booking.appointmentSlot;

  if (slot && typeof slot === "object" && !Array.isArray(slot)) {
    return {
      open: normalizeSlotTime(slot.open),
      close: normalizeSlotTime(slot.close),
      checkupStartTime: normalizeSlotTime(slot.checkupStartTime),
    };
  }

  if (typeof slot === "string") {
    const match = slot.match(/^\s*(.*?)\s*-\s*(.*?)\s*$/);
    if (match) {
      return {
        open: normalizeSlotTime(match[1]),
        close: normalizeSlotTime(match[2]),
        checkupStartTime: "",
      };
    }
  }

  return null;
}

function bookingSlotMatchesSchedule(booking, availableSlots) {
  const bookingSlot = getBookingSlot(booking);
  if (!bookingSlot || !bookingSlot.open || !bookingSlot.close) {
    return false;
  }

  return availableSlots.some((scheduleSlot) => {
    const sameOpen = normalizeSlotTime(scheduleSlot.open) === bookingSlot.open;
    const sameClose = normalizeSlotTime(scheduleSlot.close) === bookingSlot.close;
    const sameCheckupStart =
      !bookingSlot.checkupStartTime ||
      normalizeSlotTime(scheduleSlot.checkupStartTime) === bookingSlot.checkupStartTime;

    return sameOpen && sameClose && sameCheckupStart;
  });
}

function getBookingWeekday(date) {
  const value = String(date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ][parsed.getUTCDay()];
}

function getBookingIdentityFilter(member, role) {
  const identityField = role === "doctor" ? "doctorId" : "staffId";

  const ids = [
    String(member._id),
    member.teamMemberId,
    member.employeeId,
    member.id,
  ]
    .filter((value) => value != null && String(value).trim())
    .map(String);

  const uniqueIds = [...new Set(ids)];
  const conditions = uniqueIds.map((id) => ({ [identityField]: id }));

  if (validId(String(member._id))) {
    conditions.push({ [identityField]: new ObjectId(String(member._id)) });
  }

  return { $or: conditions };
}

async function updateScheduleAffectedBookings(db, member, newSchedule, role) {
  const bookingsCollection = db.collection("bookings");
  const bookingIdentityFilter = getBookingIdentityFilter(member, role);
  const existingBookings = await bookingsCollection
    .find(bookingIdentityFilter)
    .toArray();

  const affectedIds = [];

  for (const booking of existingBookings) {
    const weekday = getBookingWeekday(booking.date);
    if (!weekday) continue;

    const daySchedule =
      newSchedule?.[weekday] ?? newSchedule?.[weekday.toLowerCase()];
    const availableSlots =
      daySchedule?.active === false
        ? []
        : (daySchedule?.slots || []).filter(
            (s) => s.active !== false && s.open && s.close
          );

    if (!bookingSlotMatchesSchedule(booking, availableSlots)) {
      affectedIds.push(booking._id);
    }
  }

  if (affectedIds.length === 0) return 0;

  const updateFields = {
    status: "pending",
    byTeamMember: true,
    updatedAt: new Date(),
    ...(role === "doctor" ? { byDoctor: true } : { byStaff: true }),
  };

  const result = await bookingsCollection.updateMany(
    {
      _id: { $in: affectedIds },
      status: { $nin: PROTECTED_BOOKING_STATUSES },
    },
    { $set: updateFields }
  );

  return result.modifiedCount || 0;
}

function buildMemberQuery(userId, email, role) {
  const identityConditions = [];

  if (validId(userId)) {
    identityConditions.push({ _id: new ObjectId(userId) });
  }

  if (userId) {
    identityConditions.push(
      { _id: userId },
      { userId },
      { teamMemberId: userId }
    );
  }

  if (email) {
    identityConditions.push({
      email: { $regex: `^${escapeRegex(email)}$`, $options: "i" },
    });
  }

  return {
    role: { $regex: `^${escapeRegex(role)}$`, $options: "i" },
    $or: identityConditions,
  };
}

async function findBusiness(db, member) {
  const category = String(member.category || "").trim().toLowerCase();
  const config = CATEGORY_CONFIG[category];
  if (!config) return null;

  const rawId =
    member[config.idField] ??
    BUSINESS_ID_FIELDS.map((field) => member[field]).find(
      (value) => value != null && String(value).trim()
    );

  if (!rawId) return null;

  const idString = String(rawId).trim();
  const idConditions = validId(idString)
    ? [
        { _id: new ObjectId(idString) },
        { _id: idString },
        { [config.idField]: new ObjectId(idString) },
        { [config.idField]: idString },
      ]
    : [{ _id: idString }, { [config.idField]: idString }];

  return db.collection(config.collection).findOne(
    { $or: idConditions },
    {
      projection: {
        name: 1,
        clinicName: 1,
        storeName: 1,
        businessName: 1,
        saloonName: 1,
        salonName: 1,
        parlourName: 1,
      },
    }
  );
}

function getBusinessName(business) {
  return (
    business?.name ||
    business?.clinicName ||
    business?.storeName ||
    business?.businessName ||
    business?.saloonName ||
    business?.salonName ||
    business?.parlourName ||
    ""
  );
}

async function getTeamMember(db, session, role) {
  const userId = String(session.user.id || "");
  const email = String(session.user.email || "").trim().toLowerCase();
  const query = buildMemberQuery(userId, email, role);
  if (!query.$or.length) return null;

  return db.collection("team").findOne(query);
}

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return json({ error: "Unauthorized" }, 401);
    }

    const { searchParams } = new URL(request.url);
    const role = String(searchParams.get("role") || "").trim().toLowerCase();
    const sessionRole = String(session.user.role || "").trim().toLowerCase();

    if (!TEAM_ROLES.includes(role)) {
      return json({ error: "Invalid team role" }, 400);
    }

    if (sessionRole !== role) {
      return json({ error: "Forbidden: role mismatch" }, 403);
    }

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB);
    const member = await getTeamMember(db, session, role);

    if (!member) {
      return json({ error: "Team member not found" }, 404);
    }

    const isDoctor = role === "doctor";
    const business = await findBusiness(db, member);
    const businessName = getBusinessName(business);

    return json({
      schedule: normalizeSchedule(member.schedule),
      businessName,
      category: member.category || "",
      profile: {
        id: String(member._id),
        name: member.name || member.fullName || "",
        email: member.email || session.user.email || "",
        phone: member.phone || member.mobile || "",
        image: member.image || member.imageUrl || member.profileImage || "",
        role: String(member.role || role).toLowerCase(),
        specialization: member.specialization || "",
        experience: member.experience ?? "",
        duration: member.duration ?? "",
        fee: member.fee ?? member.charge ?? "",
        bookingCharge: member.bookingCharge ?? "",
        clinicId: isDoctor && member.clinicId ? String(member.clinicId) : "",
        clinicName: isDoctor ? businessName : "",
        storeId: !isDoctor && member.storeId ? String(member.storeId) : "",
        storeName: !isDoctor ? businessName : "",
        businessName,
        services: Array.isArray(member.services) ? member.services : [],
        holidays: Array.isArray(member.holidayDates) ? member.holidayDates : [],
      },
    });
  } catch (error) {
    console.error("GET /api/team/schedule:", error);
    return json({ error: "Failed to load team schedule" }, 500);
  }
}

export async function PUT(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return json({ error: "Unauthorized" }, 401);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return json({ error: "Invalid request body" }, 400);
    }

    const { searchParams } = new URL(request.url);
    const role = String(body.role || searchParams.get("role") || "")
      .trim()
      .toLowerCase();
    const sessionRole = String(session.user.role || "").trim().toLowerCase();

    if (!TEAM_ROLES.includes(role)) {
      return json({ error: "Invalid team role" }, 400);
    }

    if (sessionRole !== role) {
      return json({ error: "Forbidden: role mismatch" }, 403);
    }

    if (
      !body.schedule ||
      typeof body.schedule !== "object" ||
      Array.isArray(body.schedule)
    ) {
      return json({ error: "Schedule payload is required" }, 400);
    }

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB);
    const member = await getTeamMember(db, session, role);

    if (!member) {
      return json({ error: "Team member not found" }, 404);
    }

    const cleanedSchedule = normalizeSchedule(body.schedule);

    const updateResult = await db.collection("team").updateOne(
      { _id: member._id, role: member.role },
      {
        $set: {
          schedule: cleanedSchedule,
          updatedAt: new Date(),
        },
      }
    );

    if (updateResult.matchedCount === 0) {
      return json({ error: "Team member not found" }, 404);
    }

    const affectedBookings = await updateScheduleAffectedBookings(
      db,
      member,
      cleanedSchedule,
      role
    );

    return json({
      message: "Schedule updated successfully",
      schedule: cleanedSchedule,
      affectedBookings,
    });
  } catch (error) {
    console.error("PUT /api/team/schedule:", error);
    return json({ error: "Failed to update team schedule" }, 500);
  }
}

export async function DELETE(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return json({ error: "Unauthorized" }, 401);
    }

    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const role = String(body?.role || searchParams.get("role") || "")
      .trim()
      .toLowerCase();
    const sessionRole = String(session.user.role || "").trim().toLowerCase();

    if (!TEAM_ROLES.includes(role)) {
      return json({ error: "Invalid team role" }, 400);
    }

    if (sessionRole !== role) {
      return json({ error: "Forbidden: role mismatch" }, 403);
    }

    const dayParam = String(body?.day || searchParams.get("day") || "").trim();
    const slotIndexRaw = body?.slotIndex ?? searchParams.get("slotIndex");

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB);
    const member = await getTeamMember(db, session, role);

    if (!member) {
      return json({ error: "Team member not found" }, 404);
    }

    const currentSchedule = normalizeSchedule(member.schedule);

    if (dayParam) {
      const matchedDay = Object.keys(currentSchedule).find(
        (d) => d.toLowerCase() === dayParam.toLowerCase()
      );

      if (!matchedDay) {
        return json({ error: "Invalid day provided" }, 400);
      }

      if (
        slotIndexRaw !== undefined &&
        slotIndexRaw !== null &&
        slotIndexRaw !== ""
      ) {
        const slotIndex = Number(slotIndexRaw);
        if (!Number.isInteger(slotIndex) || slotIndex < 0) {
          return json({ error: "Invalid slot index" }, 400);
        }

        const updatedSlots = currentSchedule[matchedDay].slots.filter(
          (_, idx) => idx !== slotIndex
        );

        currentSchedule[matchedDay] = {
          active: updatedSlots.length > 0,
          slots: updatedSlots,
        };
      } else {
        currentSchedule[matchedDay] = {
          active: false,
          slots: [],
        };
      }
    } else {
      for (const day of Object.keys(currentSchedule)) {
        currentSchedule[day] = { active: false, slots: [] };
      }
    }

    await db.collection("team").updateOne(
      { _id: member._id, role: member.role },
      {
        $set: {
          schedule: currentSchedule,
          updatedAt: new Date(),
        },
      }
    );

    const affectedBookings = await updateScheduleAffectedBookings(
      db,
      member,
      currentSchedule,
      role
    );

    return json({
      message: "Schedule slot deleted successfully",
      schedule: currentSchedule,
      affectedBookings,
    });
  } catch (error) {
    console.error("DELETE /api/team/schedule:", error);
    return json({ error: "Failed to delete schedule slot" }, 500);
  }
}