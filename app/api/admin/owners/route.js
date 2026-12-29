
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

const DATABASE_NAME = process.env.MONGODB || "rahul";
const PAGE_LIMIT = 20;

const ALLOWED_BUSINESS_COLLECTIONS = new Set([
  "clinics",
  "saloons",
  "parlour",
  "diagnostic",
]);

const CATEGORY_COLLECTIONS = {
  clinic: "clinics",
  saloon: "saloons",
  beauty: "parlour",
  "beauty-parlour": "parlour",
  parlour: "parlour",
  "diagnostic-centre": "diagnostic",
  diagnostic: "diagnostic",
};

const BLOCKED_KEY =
  /^(password|passwordhash|temporarypassword|otp|otphash|verificationtoken|resettoken|resetpasswordtoken|webpushsubscription|expopushtokens|token|accesstoken|refreshtoken|authorization|secret|clientsecret|privatekey|apikey|webhooksecret|credentials|credential|salt|sessiontoken)$/i;

// ==========================================
// HELPERS
// ==========================================

function jsonError(message, status = 400) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status }
  );
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeKey(key) {
  return String(key).replace(/[\s_-]/g, "").toLowerCase();
}

function isBlockedKey(key) {
  const normalized = normalizeKey(key);

  return (
    BLOCKED_KEY.test(normalized) ||
    normalized.includes("password") ||
    normalized.includes("secret") ||
    normalized.includes("privatekey") ||
    normalized.includes("accesstoken") ||
    normalized.includes("refreshtoken")
  );
}

function toObjectId(value) {
  if (value instanceof ObjectId) return value;

  if (!value || !ObjectId.isValid(String(value))) {
    return null;
  }

  return new ObjectId(String(value));
}

function getTeamRole(member) {
  const role = String(member?.role || "").toLowerCase();
  const type = String(member?.type || "").toLowerCase();
  const memberType = String(member?.memberType || "").toLowerCase();

  if (["doctor", "staff"].includes(role)) return role;
  if (["doctor", "staff"].includes(type)) return type;
  if (["doctor", "staff"].includes(memberType)) return memberType;

  return "";
}

// ==========================================
// SANITIZE DOCUMENTS
// ==========================================

function sanitizeDocument(value, depth = 0) {
  if (value === null || value === undefined) return null;

  if (depth > 8) return null;

  if (value instanceof ObjectId) {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .slice(0, 100)
      .map((item) => sanitizeDocument(item, depth + 1));
  }

  if (
    Buffer.isBuffer(value) ||
    value?._bsontype === "Binary"
  ) {
    return null;
  }

  if (typeof value === "object") {
    const result = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      if (isBlockedKey(key)) continue;

      result[key] = sanitizeDocument(
        nestedValue,
        depth + 1
      );
    }

    return result;
  }

  return null;
}

// ==========================================
// BANK ACCOUNTS
// ==========================================

function getSafeBankAccounts(bankAccounts) {
  if (!Array.isArray(bankAccounts)) return [];

  return bankAccounts.slice(0, 50).map((account) => ({
    id: account?.id
      ? String(account.id)
      : account?._id
        ? String(account._id)
        : "",

    accountHolderName: account?.accountHolderName || "",

    accountNumber:
      account?.accountNumber === null ||
      account?.accountNumber === undefined
        ? ""
        : String(account.accountNumber),

    ifscCode: account?.ifscCode || "",
    bankName: account?.bankName || "",
    branchName: account?.branchName || "",
    accountType: account?.accountType || "",
    isPrimary: account?.isPrimary === true,

    createdAt: sanitizeDocument(account?.createdAt),
  }));
}

// ==========================================
// FETCH BUSINESS DOCUMENT
// ==========================================

async function getBusinessRecord(db, collectionName, businessId) {
  if (!ALLOWED_BUSINESS_COLLECTIONS.has(collectionName)) {
    return null;
  }

  const objectId = toObjectId(businessId);

  if (!objectId) return null;

  const document = await db
    .collection(collectionName)
    .findOne({ _id: objectId });

  if (!document) return null;

  return {
    index: 1,
    collection: collectionName,
    businessId: objectId.toString(),
    found: true,
    details: sanitizeDocument(document),
    message: "",
  };
}

// ==========================================
// OWNER LINKED BUSINESSES
// ==========================================

async function getOwnerBusinesses(db, businessReferences) {
  if (!Array.isArray(businessReferences)) return [];

  return Promise.all(
    businessReferences.map(async (reference, index) => {
      const collectionName = reference?.collection;
      const businessId = reference?.businessId;

      const result = {
        index: index + 1,
        collection: ALLOWED_BUSINESS_COLLECTIONS.has(collectionName)
          ? collectionName
          : "",
        businessId: "",
        found: false,
        details: null,
        message: "",
      };

      if (
        !ALLOWED_BUSINESS_COLLECTIONS.has(collectionName) ||
        !businessId
      ) {
        result.message = "Invalid business reference";
        return result;
      }

      const objectId = toObjectId(businessId);

      if (!objectId) {
        result.message = "Invalid business ID";
        return result;
      }

      result.businessId = objectId.toString();

      try {
        const document = await db
          .collection(collectionName)
          .findOne({ _id: objectId });

        if (!document) {
          result.message = "Business document not found";
          return result;
        }

        result.found = true;
        result.details = sanitizeDocument(document);

        return result;
      } catch (error) {
        console.error("Business lookup error:", error);
        result.message = "Unable to load this business";
        return result;
      }
    })
  );
}

// ==========================================
// TEAM MEMBER LINKED BUSINESS
// ==========================================

async function getTeamBusiness(db, member) {
  const category = String(member?.category || "").toLowerCase();

  const possibleReferences = [
    {
      collection: CATEGORY_COLLECTIONS[category],
      id: member?.businessId,
    },
    {
      collection: "clinics",
      id: member?.clinicId,
    },
    {
      collection: "saloons",
      id: member?.saloonId || member?.salonId,
    },
    {
      collection: "parlour",
      id: member?.parlourId || member?.beautyParlourId,
    },
    {
      collection: "diagnostic",
      id: member?.diagnosticId,
    },
  ];

  for (const reference of possibleReferences) {
    if (!reference.collection || !reference.id) continue;

    try {
      const result = await getBusinessRecord(
        db,
        reference.collection,
        reference.id
      );

      if (result) return [result];
    } catch (error) {
      console.error("Team business lookup error:", error);
    }
  }

  return [];
}

// ==========================================
// SAFE OWNER DETAILS
// ==========================================

async function getOwnerDetails(db, owner) {
  const businesses = await getOwnerBusinesses(
    db,
    owner.business
  );

  return {
    accountType: "owner",

    _id: owner._id.toString(),

    name: owner.name || "",
    phone: owner.phone || "",
    email: owner.email || "",
    image: owner.image || "",

    isVerified: owner.isVerified === true,
    isConfigured: owner.isConfigured === true,

    isActive: owner.isActive !== false,

    createdAt: sanitizeDocument(owner.createdAt),
    updatedAt: sanitizeDocument(owner.updatedAt),
    verifiedAt: sanitizeDocument(owner.verifiedAt),

    passwordUpdatedAt: sanitizeDocument(
      owner.passwordUpdatedAt
    ),

    passwordConfigured: Boolean(owner.password),

    business: businesses,

    notifications: {
      webPushEnabled: owner.webPushEnabled === true,

      webPushUpdatedAt: sanitizeDocument(
        owner.webPushUpdatedAt
      ),

      expoPushEnabled: owner.expoPushEnabled === true,

      expoPushUpdatedAt: sanitizeDocument(
        owner.expoPushUpdatedAt
      ),

      webPushConfigured: Boolean(
        owner.webPushSubscription?.endpoint
      ),

      expoPushTokenCount: Array.isArray(owner.expoPushTokens)
        ? owner.expoPushTokens.length
        : 0,
    },

    paymentDetails: {
      bankAccounts: getSafeBankAccounts(
        owner.paymentDetails?.bankAccounts
      ),

      upiIds: Array.isArray(owner.paymentDetails?.upiIds)
        ? sanitizeDocument(owner.paymentDetails.upiIds)
        : [],
    },
  };
}

// ==========================================
// SAFE DOCTOR / STAFF DETAILS
// ==========================================

async function getTeamMemberDetails(db, member) {
  const accountType = getTeamRole(member);

  if (!accountType) return null;

  const businesses = await getTeamBusiness(db, member);

  const name =
    member.name ||
    member.fullName ||
    "";

  const email =
    member.email ||
    member.emailAddress ||
    "";

  const phone =
    member.phone ||
    member.mobile ||
    "";

  const image =
    member.image ||
    member.imageUrl ||
    member.profileImage ||
    member.photo ||
    "";

  return {
    accountType,

    _id: member._id.toString(),

    name,
    fullName: name,
    email,
    phone,
    image,

    role: accountType,

    designation:
      member.designation ||
      member.jobTitle ||
      (accountType === "staff" &&
      !["staff", "doctor"].includes(
        String(member.role || "").toLowerCase()
      )
        ? member.role
        : ""),

    category: member.category || "",

    ownerId: member.ownerId
      ? String(member.ownerId)
      : "",

    businessId: member.businessId
      ? String(member.businessId)
      : "",

    clinicId: member.clinicId
      ? String(member.clinicId)
      : "",

    experience: sanitizeDocument(member.experience),

    specialization:
      accountType === "doctor"
        ? member.specialization || ""
        : "",

    duration:
      accountType === "doctor"
        ? sanitizeDocument(member.duration)
        : null,

    fee:
      accountType === "doctor"
        ? sanitizeDocument(member.fee ?? member.checkupFee)
        : null,

    bookingCharge:
      accountType === "doctor"
        ? sanitizeDocument(member.bookingCharge)
        : null,

    services: sanitizeDocument(member.services || []),

    schedule: sanitizeDocument(member.schedule || null),

    holidayDates: sanitizeDocument(
      member.holidayDates || []
    ),

    isActive: member.isActive !== false,

    status: member.status || "",

    isConfigured: member.isConfigured === true,

    mustChangePassword: member.mustChangePassword === true,

    passwordConfigured: Boolean(
      member.password ||
      member.passwordHash ||
      member.temporaryPassword
    ),

    createdAt: sanitizeDocument(member.createdAt),
    updatedAt: sanitizeDocument(member.updatedAt),

    passwordUpdatedAt: sanitizeDocument(
      member.passwordUpdatedAt
    ),

    business: businesses,

    paymentDetails: {
      bankAccounts: getSafeBankAccounts(
        member.paymentDetails?.bankAccounts
      ),

      upiIds: Array.isArray(member.paymentDetails?.upiIds)
        ? sanitizeDocument(member.paymentDetails.upiIds)
        : [],
    },
  };
}

// ==========================================
// GET API
// ==========================================

export async function GET(req) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return jsonError("Unauthorized", 403);
    }

    const { searchParams } = new URL(req.url);

    const recordId = searchParams.get("id");

    const requestedType = String(
      searchParams.get("type") || ""
    ).toLowerCase();

    const search = (
      searchParams.get("search") || ""
    ).trim();

    const requestedPage = Number(
      searchParams.get("page") || 1
    );

    const page =
      Number.isFinite(requestedPage) && requestedPage > 0
        ? Math.floor(requestedPage)
        : 1;

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    const ownersCollection = db.collection("owners");
    const teamCollection = db.collection("team");

    // --------------------------------------
    // FETCH ACCOUNT BY ID
    // --------------------------------------

    if (recordId) {
      const objectId = toObjectId(recordId);

      if (!objectId) {
        return jsonError("Invalid MongoDB ID", 400);
      }

      if (
        requestedType &&
        !["owner", "doctor", "staff"].includes(requestedType)
      ) {
        return jsonError(
          "Invalid account type. Use owner, doctor or staff.",
          400
        );
      }

      if (!requestedType || requestedType === "owner") {
        const owner = await ownersCollection.findOne({
          _id: objectId,
        });

        if (owner) {
          const safeOwner = await getOwnerDetails(db, owner);

          return NextResponse.json({
            success: true,
            accountType: "owner",
            owner: safeOwner,
          });
        }

        if (requestedType === "owner") {
          return jsonError("Owner not found", 404);
        }
      }

      if (
        !requestedType ||
        requestedType === "doctor" ||
        requestedType === "staff"
      ) {
        const member = await teamCollection.findOne({
          _id: objectId,
        });

        if (!member) {
          return jsonError(
            "Owner, doctor or staff record not found",
            404
          );
        }

        const actualRole = getTeamRole(member);

        if (!actualRole) {
          return jsonError(
            "This team record does not have a valid doctor or staff role",
            400
          );
        }

        if (
          requestedType &&
          requestedType !== actualRole
        ) {
          return jsonError(
            `This ID belongs to a ${actualRole}, not a ${requestedType}`,
            400
          );
        }

        const safeMember = await getTeamMemberDetails(
          db,
          member
        );

        return NextResponse.json({
          success: true,
          accountType: actualRole,
          member: safeMember,
        });
      }
    }

    // --------------------------------------
    // OWNERS LIST
    // --------------------------------------

    if (requestedType && requestedType !== "owner") {
      return jsonError(
        "Listing team members is not supported by this endpoint. Use an ID to fetch a specific member.",
        400
      );
    }

    const limit = PAGE_LIMIT;
    const skip = (page - 1) * limit;

    const query = {};

    if (search) {
      const safeSearch = escapeRegex(search);

      query.$or = [
        {
          name: {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          email: {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          phone: {
            $regex: safeSearch,
            $options: "i",
          },
        },
      ];
    }

    const [owners, total] = await Promise.all([
      ownersCollection
        .find(query, {
          projection: {
            name: 1,
            phone: 1,
            email: 1,
            image: 1,
            isVerified: 1,
            isConfigured: 1,
            deliveryMethod:1,
            isActive: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),

      ownersCollection.countDocuments(query),
    ]);

    const safeOwners = owners.map((owner) => ({
      _id: owner._id.toString(),

      name: owner.name || "",
      phone: owner.phone || "",
      email: owner.email || "",
      image: owner.image || "",

      isVerified: owner.isVerified === true,
      isConfigured: owner.isConfigured === true,

      isActive: owner.isActive !== false,
      deliveryMethod:owner.deliveryMethod,

      createdAt: sanitizeDocument(owner.createdAt),
      updatedAt: sanitizeDocument(owner.updatedAt),
    }));

    return NextResponse.json({
      success: true,

      owners: safeOwners,

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Admin owners API error:", error);

    return jsonError(
      "Something went wrong while loading account details",
      500
    );
  }
}

// ==========================================
// PATCH API - SUSPEND / ACTIVATE
// OWNER / DOCTOR / STAFF
// ==========================================

export async function PATCH(req) {
  let mongoSession = null;

  try {
    const session = await getAdminSession();

    if (!session) {
      return jsonError("Unauthorized", 403);
    }

    const body = await req.json();

    const accountId = toObjectId(body?.id);

    const accountType = String(
      body?.type || ""
    ).toLowerCase();

    const action = String(
      body?.action || ""
    ).toLowerCase();

    if (!accountId) {
      return jsonError("Invalid account ID", 400);
    }

    if (!["owner", "doctor", "staff"].includes(accountType)) {
      return jsonError(
        "Invalid account type. Use owner, doctor or staff.",
        400
      );
    }

    if (!["suspend", "activate"].includes(action)) {
      return jsonError(
        "Invalid action. Use suspend or activate.",
        400
      );
    }

    const isActive = action === "activate";

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    mongoSession = client.startSession();

    let updatedBusinessCount = 0;

    // --------------------------------------
    // OWNER STATUS
    // --------------------------------------

    if (accountType === "owner") {
      const ownersCollection = db.collection("owners");

      await mongoSession.withTransaction(async () => {
        const owner = await ownersCollection.findOne(
          { _id: accountId },
          { session: mongoSession }
        );

        if (!owner) {
          throw new Error("ACCOUNT_NOT_FOUND");
        }

        await ownersCollection.updateOne(
          { _id: accountId },
          {
            $set: {
              isActive,
              updatedAt: new Date(),
            },
          },
          {
            session: mongoSession,
          }
        );

        const businessIds = {
          clinics: new Set(),
          saloons: new Set(),
          parlour: new Set(),
          diagnostic: new Set(),
        };

        if (Array.isArray(owner.business)) {
          for (const reference of owner.business) {
            const collectionName = reference?.collection;

            if (
              !ALLOWED_BUSINESS_COLLECTIONS.has(collectionName)
            ) {
              continue;
            }

            const businessObjectId = toObjectId(
              reference?.businessId
            );

            if (businessObjectId) {
              businessIds[collectionName].add(
                businessObjectId.toString()
              );
            }
          }
        }

        for (const collectionName of ALLOWED_BUSINESS_COLLECTIONS) {
          const ids = [...businessIds[collectionName]].map(
            (id) => new ObjectId(id)
          );

          if (ids.length === 0) continue;

          const result = await db
            .collection(collectionName)
            .updateMany(
              {
                _id: {
                  $in: ids,
                },
              },
              {
                $set: {
                  isActive,
                  updatedAt: new Date(),
                },
              },
              {
                session: mongoSession,
              }
            );

          updatedBusinessCount += result.matchedCount || 0;
        }
      });
    }

    // --------------------------------------
    // DOCTOR / STAFF STATUS
    // --------------------------------------

    else {
      const teamCollection = db.collection("team");

      await mongoSession.withTransaction(async () => {
        const member = await teamCollection.findOne(
          { _id: accountId },
          { session: mongoSession }
        );

        if (!member) {
          throw new Error("ACCOUNT_NOT_FOUND");
        }

        const actualRole = getTeamRole(member);

        if (actualRole !== accountType) {
          throw new Error("ACCOUNT_TYPE_MISMATCH");
        }

        await teamCollection.updateOne(
          { _id: accountId },
          {
            $set: {
              isActive,
              updatedAt: new Date(),
            },
          },
          {
            session: mongoSession,
          }
        );
      });
    }

    return NextResponse.json({
      success: true,

      message: isActive
        ? `${accountType} account activated successfully`
        : `${accountType} account suspended successfully`,

      id: accountId.toString(),

      accountType,

      isActive,

      updatedBusinessCount,
    });
  } catch (error) {
    console.error("Admin account status update error:", error);

    if (error.message === "ACCOUNT_NOT_FOUND") {
      return jsonError("Account not found", 404);
    }

    if (error.message === "ACCOUNT_TYPE_MISMATCH") {
      return jsonError(
        "Account type does not match the requested type",
        400
      );
    }

    return jsonError(
      "Unable to update account status",
      500
    );
  } finally {
    if (mongoSession) {
      await mongoSession.endSession();
    }
  }
}
