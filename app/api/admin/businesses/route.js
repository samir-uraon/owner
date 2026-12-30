import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

const DATABASE_NAME = process.env.MONGODB || "rahul";

const BUSINESS_COLLECTIONS = [
  { key: "clinic", collection: "clinics", label: "Clinic" },
  { key: "saloon", collection: "saloons", label: "Salon" },
  { key: "beauty-parlour", collection: "parlour", label: "Beauty Parlour" },
  {
    key: "diagnostic-centre",
    collection: "diagnostic",
    label: "Diagnostic Centre",
  },
];

const PROJECTION = {
  password: 0,
  passwordHash: 0,
  otp: 0,
  otpHash: 0,
  verificationToken: 0,
  secret: 0,
  apiKey: 0,
  accessToken: 0,
  refreshToken: 0,
  privateKey: 0,
};

const SENSITIVE_KEYS =
  /^(password|passwordHash|otp|otpHash|verificationToken|secret|apiKey|accessToken|refreshToken|privateKey)$/i;

function getBusinessName(doc) {
  return (
    doc.businessName ||
    doc.clinicName ||
    doc.saloonName ||
    doc.parlourName ||
    doc.diagnosticName ||
    doc.name ||
    doc.title ||
    "Unnamed business"
  );
}

function getBusinessAddress(doc) {
  if (typeof doc.address === "string") {
    return doc.address;
  }

  if (doc.address && typeof doc.address === "object") {
    return [
      doc.address.address,
      doc.address.city,
      doc.address.state,
      doc.address.pinCode,
    ]
      .filter(Boolean)
      .join(", ");
  }

  return [
    doc.locationName,
    doc.city,
    doc.state,
    doc.pinCode,
  ]
    .filter(Boolean)
    .join(", ");
}

// Safely convert MongoDB values and remove sensitive fields.
function sanitizeDocument(value) {
  if (value === null || value === undefined) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value?._bsontype === "ObjectId") {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeDocument);
  }

  if (typeof value === "object") {
    const result = {};

    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEYS.test(key)) continue;

      result[key] = sanitizeDocument(item);
    }

    return result;
  }

  return value;
}

function getBusinessStatus(doc) {
  if (doc.isActive === false) {
    return "Suspended";
  }

  if (doc.isActive === true) {
    return "Active";
  }

  return doc.status || "Pending";
}

function getBusinessVerification(doc) {
  return doc.isVerify === true;
}

function formatBusiness(doc, item) {
  const isVerify = getBusinessVerification(doc);

  return {
    id: doc._id.toString(),
    category: item.key,
    categoryLabel: item.label,
    name: getBusinessName(doc),
    address: getBusinessAddress(doc),
    city: doc.city || doc.address?.city || "",
    ownerId:
      doc.ownerId?.toString?.() ||
      doc.userId?.toString?.() ||
      "",
    isActive: doc.isActive === true,
    status: getBusinessStatus(doc),
    isVerify,
    verificationStatus: isVerify ? "Verified" : "Unverified",
    createdAt: doc.createdAt || null,
  };
}

// ==========================================
// UPDATE BUSINESS STATUS / VERIFICATION
// PATCH /api/admin/businesses
// ==========================================

export async function PATCH(req) {
  try {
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

    const body = await req.json();

    const id = String(body.id || "").trim();
    const category = String(body.category || "").trim();
    const action = String(body.action || "").trim().toLowerCase();

    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid business ID",
        },
        { status: 400 }
      );
    }

    const selectedBusiness = BUSINESS_COLLECTIONS.find(
      (item) => item.key === category
    );

    if (!selectedBusiness) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid business category",
        },
        { status: 400 }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);
    const collection = db.collection(selectedBusiness.collection);

    // VERIFY / UNVERIFY BUSINESS (only updates isVerify)
    if (["verify", "unverify"].includes(action)) {
      const isVerify = action === "verify";

      const result = await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            isVerify,
            updatedAt: new Date(),
          },
        }
      );

      if (result.matchedCount === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Business not found",
          },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: isVerify
          ? "Business verified successfully"
          : "Business marked as unverified successfully",
        id,
        category,
        isVerify,
        verificationStatus: isVerify ? "Verified" : "Unverified",
      });
    }

    // SUSPEND / ACTIVATE BUSINESS (only updates isActive)
    if (["suspend", "activate"].includes(action)) {
      const isActive = action === "activate";

      const result = await collection.updateOne(
        {
          _id: new ObjectId(id),
        },
        {
          $set: {
            isActive,
            updatedAt: new Date(),
          },
        }
      );

      if (result.matchedCount === 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Business not found",
          },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: isActive
          ? "Business activated successfully"
          : "Business suspended successfully",
        id,
        category,
        isActive,
        status: isActive ? "Active" : "Suspended",
      });
    }

    return NextResponse.json(
      {
        success: false,
        message: "Invalid action",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("Admin business update error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update business",
      },
      { status: 500 }
    );
  }
}

// ==========================================
// GET BUSINESS LIST / BUSINESS DETAILS
// ==========================================

export async function GET(req) {
  try {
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

    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search")?.trim() || "";
    const category = searchParams.get("category") || "all";
    const id = searchParams.get("id")?.trim() || "";

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    // ==========================================
    // BUSINESS DETAIL
    // GET ?id=BUSINESS_ID&category=clinic
    // ==========================================

    if (id) {
      if (!ObjectId.isValid(id)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid business ID",
          },
          { status: 400 }
        );
      }

      const selectedBusiness = BUSINESS_COLLECTIONS.find(
        (item) => item.key === category
      );

      if (!selectedBusiness) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid business category",
          },
          { status: 400 }
        );
      }

      const doc = await db
        .collection(selectedBusiness.collection)
        .findOne(
          { _id: new ObjectId(id) },
          { projection: PROJECTION }
        );

      if (!doc) {
        return NextResponse.json(
          {
            success: false,
            message: "Business not found",
          },
          { status: 404 }
        );
      }

      const business = {
        ...formatBusiness(doc, selectedBusiness),
        details: sanitizeDocument(doc),
      };

      return NextResponse.json({
        success: true,
        business,
      });
    }

    // ==========================================
    // BUSINESS LIST
    // ==========================================

    const page = Math.max(
      1,
      Number(searchParams.get("page")) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number(searchParams.get("limit")) || 10)
    );

    const selectedCollections =
      category === "all"
        ? BUSINESS_COLLECTIONS
        : BUSINESS_COLLECTIONS.filter(
            (item) => item.key === category
          );

    if (!selectedCollections.length) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid business category",
        },
        { status: 400 }
      );
    }

    const searchRegex = search
      ? {
          $regex: search.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
          ),
          $options: "i",
        }
      : null;

    const filter = searchRegex
      ? {
          $or: [
            { name: searchRegex },
            { businessName: searchRegex },
            { clinicName: searchRegex },
            { saloonName: searchRegex },
            { parlourName: searchRegex },
            { diagnosticName: searchRegex },
            { address: searchRegex },
            { locationName: searchRegex },
            { city: searchRegex },
            { state: searchRegex },
          ],
        }
      : {};

    const totalCounts = await Promise.all(
      selectedCollections.map(({ collection }) =>
        db.collection(collection).countDocuments(filter)
      )
    );

    const total = totalCounts.reduce(
      (sum, count) => sum + count,
      0
    );

    // Fetch bounded results from each collection.
    const fetchLimit = Math.min(page * limit, 2500);

    const collectionResults = await Promise.all(
      selectedCollections.map(async (item) => {
        const docs = await db
          .collection(item.collection)
          .find(filter, { projection: PROJECTION })
          .sort({ createdAt: -1, _id: -1 })
          .limit(fetchLimit)
          .toArray();

        return docs.map((doc) =>
          formatBusiness(doc, item)
        );
      })
    );

    const businesses = collectionResults
      .flat()
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();

        return dateB - dateA;
      });

    const startIndex = (page - 1) * limit;

    const paginatedBusinesses = businesses.slice(
      startIndex,
      startIndex + limit
    );

    return NextResponse.json({
      success: true,
      businesses: paginatedBusinesses,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin businesses API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load businesses",
      },
      { status: 500 }
    );
  }
}