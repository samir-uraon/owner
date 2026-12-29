import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";

import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getAdminSession } from "@/lib/admin-auth";
import clientPromise from "@/lib/mongodb";

 

const DATABASE_NAME = "rahul";

const ROLE_COLLECTIONS = {
  owner: "owners",
  user: "users",
  doctor: "team",
  staff: "team",
};

async function getNativeAccount() {
  // 1. Check Admin session first
  const adminSession = await getAdminSession();

  if (adminSession) {
    const email = String(
      adminSession?.user?.email || adminSession?.email || ""
    )
      .trim()
      .toLowerCase();

    if (!email) {
      return {
        error: "Admin email not found in session",
        status: 400,
      };
    }

    return {
      role: "admin",
      email,
      collectionName: "adminNotifications",
      accountFilter: { email },
    };
  }

  // 2. Otherwise check NextAuth user/owner/doctor/staff session
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return { error: "Unauthorized", status: 401 };
  }

  const role = String(session.user.role || "")
    .toLowerCase()
    .trim();
  const collectionName = ROLE_COLLECTIONS[role];

  if (!collectionName) {
    return { error: "Role not authorized", status: 403 };
  }

  const userId = String(session.user.id || session.user._id || "").trim();

  if (!userId || !ObjectId.isValid(userId)) {
    return { error: "Invalid account ID", status: 400 };
  }

  return {
    role,
    email: "",
    collectionName,
    accountFilter: { _id: new ObjectId(userId) },
  };
}

// ============================================
// GET: CHECK SAVED NATIVE PUSH STATUS
// ============================================

export async function GET() {
  try {
    const auth = await getNativeAccount();

    if (auth.error) {
      return NextResponse.json(
        { success: false, enabled: false, message: auth.error },
        { status: auth.status }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);
    const account = await db
      .collection(auth.collectionName)
      .findOne(auth.accountFilter, {
        projection: {
          expoPushEnabled: 1,
          expoPushTokens: 1,
        },
      });

    if (!account) {
      if (auth.role === "admin") {
        return NextResponse.json({
          success: true,
          enabled: false,
          role: "admin",
        });
      }

      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 404 }
      );
    }

    const enabled =
      account.expoPushEnabled === true &&
      Array.isArray(account.expoPushTokens) &&
      account.expoPushTokens.length > 0;

    return NextResponse.json({
      success: true,
      enabled,
      role: auth.role,
    });
  } catch (error) {
    console.error("Native push status error:", error);

    return NextResponse.json(
      {
        success: false,
        enabled: false,
        message: "Unable to check native push status",
      },
      { status: 500 }
    );
  }
}

// ============================================
// POST: SAVE NATIVE EXPO PUSH TOKEN
// ============================================

export async function POST(request) {
  try {
    const auth = await getNativeAccount();

    if (auth.error) {
      return NextResponse.json(
        { success: false, enabled: false, message: auth.error },
        { status: auth.status }
      );
    }

    const { token } = await request.json();

    if (
      typeof token !== "string" ||
      token.length > 512 ||
      !/^(Expo(nent)?PushToken)\[[^\]]+\]$/.test(token)
    ) {
      return NextResponse.json(
        {
          success: false,
          enabled: false,
          message: "Invalid Expo push token",
        },
        { status: 400 }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);
    const collection = db.collection(auth.collectionName);
    const now = new Date();

    if (auth.role === "admin") {
      // Remove duplicate token if it already exists
      await collection.updateOne(auth.accountFilter, {
        $pull: {
          expoPushTokens: { token },
        },
      });

      await collection.updateOne(
        auth.accountFilter,
        {
          $push: {
            expoPushTokens: {
              token,
              platform: "expo",
              updatedAt: now,
            },
          },
          $set: {
            email: auth.email,
            role: "admin",
            expoPushEnabled: true,
            expoPushUpdatedAt: now,
            updatedAt: now,
          },
          $setOnInsert: {
            createdAt: now,
          },
        },
        { upsert: true }
      );

      return NextResponse.json({
        success: true,
        enabled: true,
        message: "Admin mobile notifications enabled successfully",
        role: "admin",
      });
    }

    // Avoid storing duplicate tokens for the same account.
    await collection.updateOne(auth.accountFilter, {
      $pull: {
        expoPushTokens: { token },
      },
    });

    const result = await collection.updateOne(auth.accountFilter, {
      $push: {
        expoPushTokens: {
          token,
          platform: "expo",
          updatedAt: now,
        },
      },
      $set: {
        expoPushEnabled: true,
        expoPushUpdatedAt: now,
      },
    });

    if (!result.matchedCount) {
      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      enabled: true,
      message: "Native push token saved successfully",
      role: auth.role,
    });
  } catch (error) {
    console.error("Native push subscription error:", error);

    return NextResponse.json(
      {
        success: false,
        enabled: false,
        message: "Unable to save native push token",
      },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE: REMOVE NATIVE EXPO PUSH TOKEN
// ============================================

export async function DELETE(request) {
  try {
    const auth = await getNativeAccount();

    if (auth.error) {
      return NextResponse.json(
        { success: false, enabled: false, message: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json().catch(() => ({}));
    const token = typeof body?.token === "string" ? body.token.trim() : "";

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);
    const collection = db.collection(auth.collectionName);
    const now = new Date();

    // If no token is provided, disable all native tokens for this account.
    if (!token) {
      const result = await collection.updateOne(auth.accountFilter, {
        $set: {
          expoPushTokens: [],
          expoPushEnabled: false,
          expoPushUpdatedAt: now,
          ...(auth.role === "admin" ? { updatedAt: now } : {}),
        },
      });

      if (!result.matchedCount && auth.role !== "admin") {
        return NextResponse.json(
          { success: false, enabled: false, message: "Account not found" },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        enabled: false,
        expoPushEnabled: false,
        message: "Native push notifications disabled successfully",
        role: auth.role,
      });
    }

    const result = await collection.updateOne(auth.accountFilter, {
      $pull: {
        expoPushTokens: { token },
      },
    });

    if (!result.matchedCount && auth.role !== "admin") {
      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 404 }
      );
    }

    // Check whether any Expo tokens remain.
    const account = await collection.findOne(auth.accountFilter, {
      projection: {
        expoPushTokens: 1,
      },
    });

    const hasTokens =
      Array.isArray(account?.expoPushTokens) &&
      account.expoPushTokens.length > 0;

    await collection.updateOne(auth.accountFilter, {
      $set: {
        expoPushEnabled: hasTokens,
        expoPushUpdatedAt: now,
        ...(auth.role === "admin" ? { updatedAt: now } : {}),
      },
    });

    return NextResponse.json({
      success: true,
      enabled: hasTokens,
      expoPushEnabled: hasTokens,
      message: "Native push token removed successfully",
      role: auth.role,
    });
  } catch (error) {
    console.error("Native push unsubscribe error:", error);

    return NextResponse.json(
      {
        success: false,
        enabled: false,
        message: "Unable to remove native push token",
      },
      { status: 500 }
    );
  }
}