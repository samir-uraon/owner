import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";

import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getAdminSession } from "@/lib/admin-auth";
import clientPromise from "@/lib/mongodb";
 

const DATABASE_NAME = "rahul";

const ROLE_COLLECTIONS = {
  owner: "owners",
  doctor: "team",
  staff: "team",
  user: "users",
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function emailFilter(email) {
  return {
    email: {
      $regex: `^${escapeRegex(email)}$`,
      $options: "i",
    },
  };
}

// ============================================
// AUTHENTICATION
// ============================================

async function getNotificationAccount() {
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
      userId: "",
    };
  }

  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return {
      error: "Unauthorized",
      status: 401,
    };
  }

  const role = String(session.user.role || "")
    .toLowerCase()
    .trim();

  const email = String(session.user.email || "")
    .trim()
    .toLowerCase();

  const userId = String(
    session.user.id || session.user._id || ""
  ).trim();

  if (!ROLE_COLLECTIONS[role]) {
    return {
      error: "Role not authorized",
      status: 403,
    };
  }

  if (!email && !userId) {
    return {
      error: "Account ID and email are missing",
      status: 400,
    };
  }

  return {
    role,
    email,
    userId,
  };
}

// ============================================
// ACCOUNT FILTER
// ============================================

function createAccountFilter(userId, email) {
  const conditions = [];

  if (userId) {
    if (ObjectId.isValid(userId)) {
      conditions.push({ _id: new ObjectId(userId) });
    }
    conditions.push({ _id: userId });
  }

  if (email) {
    conditions.push(emailFilter(email));
  }

  if (!conditions.length) {
    return null;
  }

  return conditions.length === 1 ? conditions[0] : { $or: conditions };
}

// ============================================
// GET: CHECK SAVED SUBSCRIPTION STATUS
// ============================================

export async function GET() {
  try {
    const auth = await getNotificationAccount();

    if (auth.error) {
      return NextResponse.json(
        { success: false, enabled: false, message: auth.error },
        { status: auth.status }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    if (auth.role === "admin") {
      const account = await db
        .collection("adminNotifications")
        .findOne(
          { email: auth.email },
          {
            projection: {
              webPushEnabled: 1,
              webPushSubscription: 1,
            },
          }
        );

      const enabled =
        account?.webPushEnabled === true &&
        Boolean(
          account?.webPushSubscription?.endpoint &&
            account?.webPushSubscription?.keys?.p256dh &&
            account?.webPushSubscription?.keys?.auth
        );

      return NextResponse.json({
        success: true,
        enabled,
        role: "admin",
      });
    }

    const collectionName = ROLE_COLLECTIONS[auth.role];
    const filter = createAccountFilter(auth.userId, auth.email);

    if (!filter) {
      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 400 }
      );
    }

    const account = await db.collection(collectionName).findOne(filter, {
      projection: {
        webPushEnabled: 1,
        webPushSubscription: 1,
      },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 404 }
      );
    }

    const enabled =
      account.webPushEnabled === true &&
      Boolean(
        account.webPushSubscription?.endpoint &&
          account.webPushSubscription?.keys?.p256dh &&
          account.webPushSubscription?.keys?.auth
      );

    return NextResponse.json({
      success: true,
      enabled,
      role: auth.role,
    });
  } catch (error) {
    console.error("Get notification status error:", error);
    return NextResponse.json(
      {
        success: false,
        enabled: false,
        message: "Unable to check notification status",
      },
      { status: 500 }
    );
  }
}

// ============================================
// POST: SAVE WEB PUSH SUBSCRIPTION
// ============================================

export async function POST(request) {
  try {
    const auth = await getNotificationAccount();

    if (auth.error) {
      return NextResponse.json(
        { success: false, enabled: false, message: auth.error },
        { status: auth.status }
      );
    }

    const subscription = await request.json();

    if (
      typeof subscription?.endpoint !== "string" ||
      !subscription.endpoint.startsWith("https://") ||
      typeof subscription?.keys?.p256dh !== "string" ||
      typeof subscription?.keys?.auth !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          enabled: false,
          message: "Invalid push subscription",
        },
        { status: 400 }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);
    const now = new Date();

    if (auth.role === "admin") {
      await db.collection("adminNotifications").updateOne(
        { email: auth.email },
        {
          $set: {
            email: auth.email,
            role: "admin",
            webPushSubscription: subscription,
            webPushEnabled: true,
            webPushUpdatedAt: now,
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
        message: "Admin notifications enabled successfully",
        role: "admin",
      });
    }

    const collectionName = ROLE_COLLECTIONS[auth.role];
    const collection = db.collection(collectionName);
    const accountFilter = createAccountFilter(auth.userId, auth.email);

    if (!accountFilter) {
      return NextResponse.json(
        {
          success: false,
          enabled: false,
          message: "Account ID and email are missing",
        },
        { status: 400 }
      );
    }

    const account = await collection.findOne(accountFilter, {
      projection: { _id: 1 },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 404 }
      );
    }

    await collection.updateOne(
      { _id: account._id },
      {
        $set: {
          webPushSubscription: subscription,
          webPushEnabled: true,
          webPushUpdatedAt: now,
          updatedAt: now,
        },
      }
    );

    return NextResponse.json({
      success: true,
      enabled: true,
      message: "Push notifications enabled successfully",
      role: auth.role,
    });
  } catch (error) {
    console.error("Subscribe notification error:", error);
    return NextResponse.json(
      {
        success: false,
        enabled: false,
        message: "Unable to subscribe to notifications",
      },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE: DISABLE WEB PUSH SUBSCRIPTION
// ============================================

export async function DELETE() {
  try {
    const auth = await getNotificationAccount();

    if (auth.error) {
      return NextResponse.json(
        { success: false, enabled: false, message: auth.error },
        { status: auth.status }
      );
    }

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);
    const now = new Date();

    if (auth.role === "admin") {
      await db.collection("adminNotifications").updateOne(
        { email: auth.email },
        {
          $set: {
            webPushEnabled: false,
            webPushUpdatedAt: now,
            updatedAt: now,
          },
          $unset: {
            webPushSubscription: "",
          },
        }
      );

      return NextResponse.json({
        success: true,
        enabled: false,
        message: "Admin notifications disabled successfully",
        role: "admin",
      });
    }

    const collectionName = ROLE_COLLECTIONS[auth.role];
    const accountFilter = createAccountFilter(auth.userId, auth.email);

    if (!accountFilter) {
      return NextResponse.json(
        {
          success: false,
          enabled: false,
          message: "Account ID and email are missing",
        },
        { status: 400 }
      );
    }

    const result = await db.collection(collectionName).updateOne(
      accountFilter,
      {
        $set: {
          webPushEnabled: false,
          webPushUpdatedAt: now,
          updatedAt: now,
        },
        $unset: {
          webPushSubscription: "",
        },
      }
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        { success: false, enabled: false, message: "Account not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      enabled: false,
      message: "Push notifications disabled successfully",
      role: auth.role,
    });
  } catch (error) {
    console.error("Unsubscribe notification error:", error);
    return NextResponse.json(
      {
        success: false,
        enabled: false,
        message: "Unable to disable notifications",
      },
      { status: 500 }
    );
  }
}