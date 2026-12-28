
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

function jsonError(message, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function GET(req) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return jsonError("Unauthorized", 403);
    }

    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(searchParams.get("limit")) || 20)
    );

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB || "rahul");
    const users = db.collection("users");

    const filter = search
      ? {
          $or: [
            { name: { $regex: search, $options: "i" } },
            { fullName: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { phone: { $regex: search, $options: "i" } },
            { mobile: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const [data, total] = await Promise.all([
      users
        .find(filter)
        .project({
          password: 0,
          passwordHash: 0,
          otp: 0,
          otpHash: 0,
          verificationToken: 0,
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),

      users.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,

      users: data.map((user) => ({
        ...user,
        _id: user._id.toString(),
        name: user.name || user.fullName || "Unknown",
        email: user.email || "",
        phone: user.phone || user.mobile || "",
        status:
          user.status ||
          (user.isActive === false ? "suspended" : "active"),
      })),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin users GET:", error);

    return jsonError("Server error", 500);
  }
}

export async function PATCH(req) {
  try {
    const session = await getAdminSession();

    if (!session) {
      return jsonError("Unauthorized", 403);
    }

    const body = await req.json();

    const id = String(body.id || "").trim();
    const action = String(body.action || "").trim().toLowerCase();

    if (
      !ObjectId.isValid(id) ||
      !["suspend", "activate"].includes(action)
    ) {
      return jsonError("Invalid request", 400);
    }

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB || "rahul");
    const users = db.collection("users");

    const suspended = action === "suspend";

    const result = await users.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          isActive: !suspended,
          status: suspended ? "suspended" : "active",
          updatedAt: new Date(),
        },
      }
    );

    if (!result.matchedCount) {
      return jsonError("User not found", 404);
    }

    return NextResponse.json({
      success: true,
      message: suspended
        ? "User suspended successfully."
        : "User activated successfully.",
      user: {
        id,
        status: suspended ? "suspended" : "active",
        isActive: !suspended,
      },
    });
  } catch (error) {
    console.error("Admin users PATCH:", error);

    return jsonError("Server error", 500);
  }
}
