import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

const DATABASE_NAME = process.env.MONGODB || "rahul";
const PAGE_LIMIT = 10;

const BUSINESS_COLLECTIONS = [
  "clinics",
  "saloons",
  "parlour",
  "diagnostic",
];

const PRIVATE_FIELDS = {
  password: 0,
  passwordHash: 0,
  otp: 0,
  otpHash: 0,
  verificationToken: 0,
  resetToken: 0,
  webPushSubscription: 0,
  expoPushTokens: 0,
};

function getStatus(member) {
  if (member.isSuspended === true || member.status === "suspended") {
    return "Suspended";
  }

  if (member.isActive === false || member.status === "inactive") {
    return "Inactive";
  }

  return "Active";
}

function getObjectId(value) {
  return value?.toString?.() || "";
}

function getIdVariants(id) {
  if (!id) return [];

  const value = getObjectId(id);

  if (!value) return [];

  const variants = [value];

  if (ObjectId.isValid(value)) {
    variants.push(new ObjectId(value));
  }

  return variants;
}

function getBusinessCollection(category) {
  const normalized = String(category || "").toLowerCase();

  const categoryMap = {
    clinic: "clinics",
    clinics: "clinics",

    saloon: "saloons",
    saloons: "saloons",

    "beauty-parlour": "parlour",
    parlour: "parlour",

    "diagnostic-centre": "diagnostic",
    diagnostic: "diagnostic",
  };

  return categoryMap[normalized] || "";
}

function getBusinessName(business) {
  return (
    business?.name ||
    business?.clinicName ||
    business?.salonName ||
    business?.saloonName ||
    business?.parlourName ||
    business?.diagnosticName ||
    business?.centerName ||
    business?.storeName ||
    business?.businessName ||
    ""
  );
}

function getBusinessAddress(business) {
  if (typeof business?.address === "string") {
    return business.address;
  }

  return (
    business?.address?.fullAddress ||
    business?.fullAddress ||
    business?.location?.address ||
    ""
  );
}

// ============================================
// GET: Fetch team members
// ============================================

export async function GET(req) {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search")?.trim() || "";
    const role = searchParams.get("role") || "all";

    const page = Math.max(
      1,
      Number(searchParams.get("page")) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number(searchParams.get("limit")) || PAGE_LIMIT)
    );

    if (!["all", "doctor", "staff"].includes(role)) {
      return NextResponse.json(
        { success: false, message: "Invalid role" },
        { status: 400 }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    // ============================================
    // Search filter
    // ============================================

    const filter = {
      role:
        role === "all"
          ? { $in: ["doctor", "staff"] }
          : role,
    };

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const regex = {
        $regex: escaped,
        $options: "i",
      };

      filter.$or = [
        { name: regex },
        { phone: regex },
        { email: regex },
        { role: regex },
        { specialization: regex },
        { category: regex },
        { services: { $elemMatch: { name: regex } } },
      ];
    }

    // ============================================
    // Fetch team members
    // ============================================

    const collection = db.collection("team");

    const total = await collection.countDocuments(filter);

    const members = await collection
      .find(filter, {
        projection: PRIVATE_FIELDS,
      })
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();

    // ============================================
    // Collect owner IDs and clinic IDs
    // ============================================

    const ownerIds = [
      ...new Set(
        members
          .map((member) => getObjectId(member.ownerId))
          .filter(Boolean)
      ),
    ];

    const clinicIds = [
      ...new Set(
        members
          .map((member) => getObjectId(member.clinicId))
          .filter(Boolean)
      ),
    ];

    const ownerIdVariants = ownerIds.flatMap(getIdVariants);
    const clinicIdVariants = clinicIds.flatMap(getIdVariants);

    // ============================================
    // Fetch owners
    // ============================================

    let owners = [];

    if (ownerIdVariants.length > 0) {
      owners = await db
        .collection("owners")
        .find({
          $or: [
            { _id: { $in: ownerIdVariants } },
            { id: { $in: ownerIds } },
          ],
        })
        .project(PRIVATE_FIELDS)
        .toArray();
    }

    // ============================================
    // Fetch businesses from all collections
    // ============================================

    const businessesByCollection = {};

    if (clinicIdVariants.length > 0) {
      const businessResults = await Promise.all(
        BUSINESS_COLLECTIONS.map(async (collectionName) => {
          const results = await db
            .collection(collectionName)
            .find({
              _id: { $in: clinicIdVariants },
            })
            .project(PRIVATE_FIELDS)
            .toArray();

          return {
            collectionName,
            results,
          };
        })
      );

      for (const item of businessResults) {
        businessesByCollection[item.collectionName] = item.results;
      }
    }

    // ============================================
    // Create owner lookup map
    // ============================================

    const ownerMap = new Map();

    for (const owner of owners) {
      const ownerDocumentId = getObjectId(owner._id);

      if (ownerDocumentId) {
        ownerMap.set(ownerDocumentId, owner);
      }

      if (owner.id) {
        ownerMap.set(getObjectId(owner.id), owner);
      }
    }

    // ============================================
    // Create business lookup map
    // ============================================

    const businessMap = new Map();

    for (const [collectionName, businesses] of Object.entries(
      businessesByCollection
    )) {
      for (const business of businesses) {
        businessMap.set(
          `${collectionName}:${getObjectId(business._id)}`,
          business
        );
      }
    }

    // ============================================
    // Build response
    // ============================================

    const result = members.map((member) => {
      const ownerId = getObjectId(member.ownerId);
      const clinicId = getObjectId(member.clinicId);

      // Find owner
      const owner = ownerMap.get(ownerId) || null;

      // Find business collection using category
      const businessCollection = getBusinessCollection(
        member.category
      );

      // Find business
      const business =
        businessMap.get(`${businessCollection}:${clinicId}`) ||
        BUSINESS_COLLECTIONS
          .map((name) =>
            businessMap.get(`${name}:${clinicId}`)
          )
          .find(Boolean) ||
        null;

      return {
        id: getObjectId(member._id),

        // ========================================
        // Basic information
        // ========================================

        name: member.name || "Unnamed member",
        email: member.email || "",
        phone: member.phone || "",

        // ========================================
        // Account information
        // ========================================

        role: member.role || "staff",
        status: getStatus(member),

        isActive: member.isActive !== false,

        isSuspended:
          member.isSuspended === true ||
          member.status === "suspended",

        category: member.category || "",

        // ========================================
        // Relationship IDs
        // ========================================

        ownerId,
        clinicId,

        // ========================================
        // Owner information
        // ========================================

        ownerInfo: owner
          ? {
              id: getObjectId(owner._id || owner.id),
              name: owner.name || owner.ownerName || "",
              email: owner.email || "",
              phone: owner.phone || "",
              profileImage: owner.profileImage || "",
            }
          : null,

        // ========================================
        // Clinic / Business information
        // All categories use clinicInfo
        // ========================================

        clinicInfo: business
          ? {
              id: getObjectId(business._id),

              name: getBusinessName(business),

              category:
                business.category || member.category || "",

              address: getBusinessAddress(business),

              phone: business.phone || "",

              email: business.email || "",

              profileImage:
                business.profileImage ||
                business.logo ||
                business.image ||
                "",

              ownerId: getObjectId(business.ownerId),
            }
          : null,

        // ========================================
        // Profile
        // ========================================

        profileImage: member.profileImage || "",

        // ========================================
        // Professional information
        // ========================================

        experience: member.experience ?? null,
        specialization: member.specialization || "",
        duration: member.duration ?? null,
        fee: member.fee ?? null,
        bookingCharge: member.bookingCharge ?? null,

        // ========================================
        // Services
        // ========================================

        services: Array.isArray(member.services)
          ? member.services.map((service) => ({
              name: service.name || "",
              charge: service.charge ?? 0,
            }))
          : [],

        // ========================================
        // Schedule and holidays
        // ========================================

        schedule: member.schedule || {},

        holidayDates: Array.isArray(member.holidayDates)
          ? member.holidayDates
          : [],

        // ========================================
        // Emergency configuration
        // ========================================

        isEmergency: member.isEmergency === true,

        emergencyBookingCharge:
          member.emergencyBookingCharge ?? null,

        // ========================================
        // Account security
        // ========================================

        mustChangePassword:
          member.mustChangePassword === true,

        // ========================================
        // Notification settings
        // ========================================

        webPushEnabled: member.webPushEnabled === true,
        expoPushEnabled: member.expoPushEnabled === true,

        // ========================================
        // Timestamps
        // ========================================

        createdAt: member.createdAt || member.joinedAt || null,
        updatedAt: member.updatedAt || null,
      };
    });

    // ============================================
    // Return response
    // ============================================

    return NextResponse.json({
      success: true,
      members: result,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin team members API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load team members",
      },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH: Suspend / Activate team member
// ============================================

export async function PATCH(req) {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 403 }
      );
    }

    const body = await req.json();

    const { id, action } = body;

    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid team member ID is required",
        },
        { status: 400 }
      );
    }

    if (!["suspend", "activate"].includes(action)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid action. Use suspend or activate",
        },
        { status: 400 }
      );
    }

    const isActive = action === "activate";

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    const collection = db.collection("team");

    const result = await collection.updateOne(
      {
        _id: new ObjectId(id),
        role: { $in: ["doctor", "staff"] },
      },
      {
        $set: {
          isActive,
          isSuspended: !isActive,
          status: isActive ? "active" : "suspended",
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Team member not found",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,

      message: isActive
        ? "Team member activated successfully"
        : "Team member suspended successfully",

      id,
      isActive,
      isSuspended: !isActive,

      status: isActive ? "Active" : "Suspended",
    });
  } catch (error) {
    console.error("Admin team member status update error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update team member status",
      },
      { status: 500 }
    );
  }
}