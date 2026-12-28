
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import webpush from "web-push";

import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";



const DB_NAME = "rahul";
const HISTORY_COLLECTION = "notifications";
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

const PAGE_SIZE = 10;
const BATCH_SIZE = 100;

// ==========================================
// AUDIENCES
// ==========================================

const AUDIENCES = {
  users: [{ collection: "users", role: "user" }],
  owners: [{ collection: "owners", role: "owner" }],
  staff: [{ collection: "team", role: "staff" }],
  doctors: [{ collection: "team", role: "doctor" }],
  everyone: [
    { collection: "users", role: "user" },
    { collection: "owners", role: "owner" },
    { collection: "team", role: "staff" },
    { collection: "team", role: "doctor" },
  ],
};

const ACCOUNT_TYPES = {
  user: { collection: "users", role: "user" },
  owner: { collection: "owners", role: "owner" },
  staff: { collection: "team", role: "staff" },
  doctor: { collection: "team", role: "doctor" },
};

// ==========================================
// VAPID CONFIGURATION
// ==========================================

const publicKey =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

const privateKey =
  process.env.VAPID_PRIVATE_KEY?.trim();

const subject =
  process.env.VAPID_SUBJECT?.trim() ||
  "mailto:admin@zeriy.com";

let vapidConfigured = false;

if (publicKey && privateKey) {
  try {
    webpush.setVapidDetails(
      subject,
      publicKey,
      privateKey
    );

    vapidConfigured = true;
  } catch (error) {
    console.error("VAPID configuration error:", error.message);
  }
}

// ==========================================
// GENERAL HELPERS
// ==========================================

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

function isValidExpoToken(token) {
  return (
    typeof token === "string" &&
    /^(ExpoPushToken|ExponentPushToken)\[[^\]]+\]$/.test(
      token
    )
  );
}

function getExpoToken(item) {
  if (typeof item === "string") {
    return item;
  }

  if (item && typeof item === "object") {
    return (
      item.token ||
      item.pushToken ||
      item.expoPushToken ||
      item.value ||
      null
    );
  }

  return null;
}

function isValidSubscription(subscription) {
  return (
    typeof subscription?.endpoint === "string" &&
    subscription.endpoint.startsWith("https://") &&
    typeof subscription?.keys?.p256dh === "string" &&
    typeof subscription?.keys?.auth === "string"
  );
}

function getEmptyResult(totalAccounts = 0) {
  return {
    totalAccounts,
    sent: 0,
    failed: 0,
    expired: 0,
    withoutSubscription: 0,
  };
}

function getAccountRole(collectionName, account) {
  if (collectionName === "users") return "user";
  if (collectionName === "owners") return "owner";

  return String(account.role || "")
    .trim()
    .toLowerCase();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isMatchingRole(collectionName, account, expectedRole) {
  return (
    getAccountRole(collectionName, account) === expectedRole
  );
}

// ==========================================
// LATEST PUSH METHOD
// ==========================================

function getTimestamp(value) {
  if (!value) return 0;

  const timestamp = new Date(value).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getLatestPushMethod(recipient) {
  const webEnabled =
    recipient.webPushEnabled === true;

  const expoEnabled =
    recipient.expoPushEnabled === true;

  // Only one method enabled.
  if (webEnabled && !expoEnabled) {
    return "web";
  }

  if (expoEnabled && !webEnabled) {
    return "expo";
  }

  // Neither enabled.
  if (!webEnabled && !expoEnabled) {
    return null;
  }

  const webUpdatedAt = getTimestamp(
    recipient.webPushUpdatedAt
  );

  const expoUpdatedAt = getTimestamp(
    recipient.expoPushUpdatedAt
  );

  // Expo is newer.
  if (expoUpdatedAt > webUpdatedAt) {
    return "expo";
  }

  // Web is newer or timestamps are equal.
  return "web";
}

// ==========================================
// PUSH DEBUG INFORMATION
// ==========================================

function getPushDebugInfo(recipient) {
  const entries = Array.isArray(recipient.expoPushTokens)
    ? recipient.expoPushTokens
    : [];

  return {
    selectedMethod: getLatestPushMethod(recipient),
    webPushEnabled: recipient.webPushEnabled === true,
    expoPushEnabled: recipient.expoPushEnabled === true,
    webUpdatedAt: recipient.webPushUpdatedAt || null,
    expoUpdatedAt: recipient.expoPushUpdatedAt || null,
    hasWebSubscription: isValidSubscription(
      recipient.webPushSubscription
    ),
    expoTokenCount: entries.filter((item) =>
      isValidExpoToken(getExpoToken(item))
    ).length,
  };
}

// ==========================================
// ADMIN AUTHENTICATION
// ==========================================

async function authenticateAdmin() {
  const session = await getAdminSession();

  if (!session) return null;

  return session;
}

// ==========================================
// FIND ONE PARTICULAR ACCOUNT
// ==========================================

async function findIndividualAccount(db, email, accountType) {
  const accountConfig = ACCOUNT_TYPES[accountType];

  if (!accountConfig) {
    return null;
  }

  const collection = db.collection(
    accountConfig.collection
  );

  const account = await collection.findOne({
    email: {
      $regex: `^${escapeRegex(email)}$`,
      $options: "i",
    },
  });

  if (!account) {
    return null;
  }

  if (
    !isMatchingRole(
      accountConfig.collection,
      account,
      accountConfig.role
    )
  ) {
    return null;
  }

  return {
    account,
    collectionName: accountConfig.collection,
    role: accountConfig.role,
  };
}

// ==========================================
// WEB PUSH
// ==========================================

async function sendWebPush(
  collection,
  recipient,
  notification
) {
  if (recipient.webPushEnabled !== true) {
    return { status: "skipped" };
  }

  const subscription =
    recipient.webPushSubscription;

  if (!isValidSubscription(subscription)) {
    return { status: "missing" };
  }

  if (!vapidConfigured) {
    console.error(
      "Web Push failed: VAPID configuration is missing."
    );

    return { status: "failed" };
  }

  try {
    await webpush.sendNotification(
      subscription,
      JSON.stringify({
        title: notification.title,
        body: notification.body,
        url: notification.url,
        icon: "/logo.png",
        badge: "/logo.png",
        notificationId: notification.notificationId,
      }),
      {
        TTL: 3600,
        urgency: "high",
      }
    );

    return { status: "sent" };
  } catch (error) {
    console.error("Admin Web Push error:", {
      statusCode: error.statusCode || null,
      message: error.message,
    });

    if (
      error.statusCode === 404 ||
      error.statusCode === 410
    ) {
      await collection.updateOne(
        {
          _id: recipient._id,
          "webPushSubscription.endpoint":
            subscription.endpoint,
        },
        {
          $unset: {
            webPushSubscription: "",
          },
          $set: {
            webPushEnabled: false,
            webPushUpdatedAt: new Date(),
          },
        }
      );

      return { status: "expired" };
    }

    return { status: "failed" };
  }
}

// ==========================================
// REMOVE EXPIRED EXPO TOKENS
// ==========================================

async function removeExpiredExpoTokens(
  collection,
  recipient,
  invalidTokens
) {
  if (!invalidTokens.length) return;

  const uniqueTokens = [...new Set(invalidTokens)];

  await collection.updateOne(
    { _id: recipient._id },
    {
      $pull: {
        expoPushTokens: {
          $or: [
            { $in: uniqueTokens },
            { token: { $in: uniqueTokens } },
            { pushToken: { $in: uniqueTokens } },
            { expoPushToken: { $in: uniqueTokens } },
            { value: { $in: uniqueTokens } },
          ],
        },
      },
    }
  );

  console.log("Expired Expo tokens removed:", {
    accountId: recipient._id.toString(),
    count: uniqueTokens.length,
  });
}

// ==========================================
// EXPO PUSH
// ==========================================

async function sendExpoPush(
  collection,
  recipient,
  notification
) {
  if (recipient.expoPushEnabled !== true) {
    return {
      sent: 0,
      failed: 0,
      expired: 0,
    };
  }

  const entries = Array.isArray(recipient.expoPushTokens)
    ? recipient.expoPushTokens
    : [];

  const tokens = [
    ...new Set(
      entries
        .map(getExpoToken)
        .filter(isValidExpoToken)
    ),
  ];

  if (!tokens.length) {
    return {
      sent: 0,
      failed: 0,
      expired: 0,
    };
  }

  let sent = 0;
  let failed = 0;
  let expired = 0;

  for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
    const batch = tokens.slice(i, i + BATCH_SIZE);

    const payload = batch.map((token) => ({
      to: token,
      sound: "default",
      title: notification.title,
      body: notification.body,
      priority: "high",
      channelId: "default",
      data: {
        url: notification.url,
        notificationId: notification.notificationId,
      },
    }));

    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });

      let result = null;

      try {
        result = await response.json();
      } catch {
        result = null;
      }

      

      if (!response.ok || !Array.isArray(result?.data)) {
        console.error("Expo Push HTTP error:", {
          status: response.status,
          errors: result?.errors || null,
          message: result?.message || null,
        });

        failed += batch.length;
        continue;
      }

      const tickets = result.data;
      const invalidTokens = [];

      for (let index = 0; index < batch.length; index++) {
        const ticket = tickets[index];

        if (ticket?.status === "ok") {
          sent++;

          

          continue;
        }

        if (
          ticket?.details?.error === "DeviceNotRegistered"
        ) {
          expired++;
          invalidTokens.push(batch[index]);

          console.error("Expo device not registered:", {
            ticketIndex: index,
          });

          continue;
        }

        failed++;

        console.error("Expo ticket error:", {
          status: ticket?.status || "missing",
          message: ticket?.message || null,
          error: ticket?.details?.error || null,
        });
      }

      if (invalidTokens.length) {
        await removeExpiredExpoTokens(
          collection,
          recipient,
          invalidTokens
        );
      }
    } catch (error) {
      console.error("Expo Push request error:", {
        message: error.message,
        name: error.name,
      });

      failed += batch.length;
    }
  }

  return {
    sent,
    failed,
    expired,
  };
}

// ==========================================
// SEND TO ONE ACCOUNT
// USE ONLY THE LATEST PUSH METHOD
// ==========================================

async function sendToAccount(
  collection,
  recipient,
  notification
) {
  const selectedMethod = getLatestPushMethod(recipient);

  console.log("Admin notification transport selection:", {
    accountId: recipient._id.toString(),
    ...getPushDebugInfo(recipient),
  });

  if (!selectedMethod) {
    return {
      sent: 0,
      failed: 0,
      expired: 0,
      withoutSubscription: 1,
      selectedMethod: null,
    };
  }

  // ======================================
  // WEB PUSH SELECTED
  // ======================================

  if (selectedMethod === "web") {
    if (!isValidSubscription(recipient.webPushSubscription)) {
      return {
        sent: 0,
        failed: 0,
        expired: 0,
        withoutSubscription: 1,
        selectedMethod,
      };
    }

    const result = await sendWebPush(
      collection,
      recipient,
      notification
    );

    return {
      sent: result.status === "sent" ? 1 : 0,
      failed: result.status === "failed" ? 1 : 0,
      expired: result.status === "expired" ? 1 : 0,
      withoutSubscription:
        result.status === "missing" ||
        result.status === "skipped"
          ? 1
          : 0,
      selectedMethod,
    };
  }

  // ======================================
  // EXPO PUSH SELECTED
  // ======================================

  if (selectedMethod === "expo") {
    const entries = Array.isArray(recipient.expoPushTokens)
      ? recipient.expoPushTokens
      : [];

    const hasValidToken = entries.some((item) =>
      isValidExpoToken(getExpoToken(item))
    );

    if (!hasValidToken) {
      return {
        sent: 0,
        failed: 0,
        expired: 0,
        withoutSubscription: 1,
        selectedMethod,
      };
    }

    const result = await sendExpoPush(
      collection,
      recipient,
      notification
    );

    return {
      ...result,
      withoutSubscription: 0,
      selectedMethod,
    };
  }

  return {
    sent: 0,
    failed: 0,
    expired: 0,
    withoutSubscription: 1,
    selectedMethod: null,
  };
}

// ==========================================
// GET: NOTIFICATION HISTORY
// ==========================================

export async function GET(request) {
  try {
    const session = await authenticateAdmin();

    if (!session) {
      return json(
        {
          success: false,
          message: "Unauthorized",
        },
        401
      );
    }

    const { searchParams } = new URL(request.url);

    const page = Math.max(
      1,
      Number.parseInt(
        searchParams.get("page") || "1",
        10
      ) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(
          searchParams.get("limit") || String(PAGE_SIZE),
          10
        ) || PAGE_SIZE
      )
    );

    const client = await clientPromise;
    const db = client.db(DB_NAME);
    const history = db.collection(HISTORY_COLLECTION);

    const filter = { type: "history" };

    const total = await history.countDocuments(filter);

    const notifications = await history
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();

    return json({
      success: true,
      notifications: notifications.map((item) => ({
        ...item,
        _id: item._id.toString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(
          1,
          Math.ceil(total / limit)
        ),
      },
    });
  } catch (error) {
    console.error(
      "Admin notification history error:",
      error
    );

    return json(
      {
        success: false,
        message: "Unable to load notification history",
      },
      500
    );
  }
}

// ==========================================
// POST: SEND NOTIFICATIONS
// ==========================================

export async function POST(request) {
  try {
    const session = await authenticateAdmin();

    if (!session) {
      return json(
        {
          success: false,
          message: "Unauthorized",
        },
        401
      );
    }

    const requestBody = await request.json();

    const title =
      typeof requestBody.title === "string"
        ? requestBody.title.trim()
        : "";

    const message =
      typeof requestBody.body === "string"
        ? requestBody.body.trim()
        : "";

    const target =
      typeof requestBody.target === "string"
        ? requestBody.target.trim().toLowerCase()
        : "";

    const accountType =
      typeof requestBody.accountType === "string"
        ? requestBody.accountType.trim().toLowerCase()
        : "";

    const email =
      typeof requestBody.email === "string"
        ? requestBody.email.trim().toLowerCase()
        : "";

    if (
      !title ||
      title.length > 80 ||
      !message ||
      message.length > 240
    ) {
      return json(
        {
          success: false,
          message: "Invalid notification title or message.",
        },
        400
      );
    }

    const isIndividual = target === "individual";

    if (
      !isIndividual &&
      !Object.hasOwn(AUDIENCES, target)
    ) {
      return json(
        {
          success: false,
          message: "Invalid notification audience.",
        },
        400
      );
    }

    if (
      isIndividual &&
      !Object.hasOwn(ACCOUNT_TYPES, accountType)
    ) {
      return json(
        {
          success: false,
          message: "Please select a valid account type.",
        },
        400
      );
    }

    if (
      isIndividual &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return json(
        {
          success: false,
          message: "Please enter a valid registered email address.",
        },
        400
      );
    }

    const client = await clientPromise;
    const db = client.db(DB_NAME);
    const history = db.collection(HISTORY_COLLECTION);

    const notificationId = new ObjectId().toString();

    const notification = {
      notificationId,
      title,
      body: message,
      url: "/",
    };

    const result = getEmptyResult();
    const audienceResults = [];

    const transportResults = {
      web: 0,
      expo: 0,
      none: 0,
    };

    // ======================================
    // INDIVIDUAL ACCOUNT
    // ======================================

    if (isIndividual) {
      const matched = await findIndividualAccount(
        db,
        email,
        accountType
      );

      if (!matched) {
        const selectedLabel =
          accountType.charAt(0).toUpperCase() +
          accountType.slice(1);

        return json(
          {
            success: false,
            message: `No ${selectedLabel} account found with this email address.`,
          },
          404
        );
      }

      const collection = db.collection(
        matched.collectionName
      );

      result.totalAccounts = 1;

      const delivery = await sendToAccount(
        collection,
        matched.account,
        notification
      );

      result.sent += delivery.sent;
      result.failed += delivery.failed;
      result.expired += delivery.expired;
      result.withoutSubscription +=
        delivery.withoutSubscription;

      if (delivery.selectedMethod === "web") {
        transportResults.web++;
      } else if (delivery.selectedMethod === "expo") {
        transportResults.expo++;
      } else {
        transportResults.none++;
      }

      audienceResults.push({
        collection: matched.collectionName,
        role: matched.role,
        accounts: 1,
      });
    } else {
      // ======================================
      // GROUP / EVERYONE BROADCAST
      // ======================================

      const selectedGroups = AUDIENCES[target];

      for (const group of selectedGroups) {
        const collection = db.collection(group.collection);
        const cursor = collection.find({});

        let collectionAccounts = 0;

        for await (const recipient of cursor) {
          if (
            !isMatchingRole(
              group.collection,
              recipient,
              group.role
            )
          ) {
            continue;
          }

          collectionAccounts++;
          result.totalAccounts++;

          const delivery = await sendToAccount(
            collection,
            recipient,
            notification
          );

          result.sent += delivery.sent;
          result.failed += delivery.failed;
          result.expired += delivery.expired;
          result.withoutSubscription +=
            delivery.withoutSubscription;

          if (delivery.selectedMethod === "web") {
            transportResults.web++;
          } else if (delivery.selectedMethod === "expo") {
            transportResults.expo++;
          } else {
            transportResults.none++;
          }
        }

        audienceResults.push({
          collection: group.collection,
          role: group.role,
          accounts: collectionAccounts,
        });
      }
    }

    // ======================================
    // SAVE HISTORY
    // ======================================

    const historyRecord = {
      type: "history",
      notificationId,
      title,
      body: message,
      target,
      accountType: isIndividual ? accountType : null,
      recipientEmail: isIndividual ? email : null,

      sent: result.sent,
      failed: result.failed,
      expired: result.expired,
      withoutSubscription: result.withoutSubscription,
      totalAccounts: result.totalAccounts,

      transportResults,
      audienceResults,

      sentBy: String(
        session.user?.id ||
          session.user?._id ||
          session.id ||
          "admin"
      ),

      createdAt: new Date(),
    };

    await history.insertOne(historyRecord);

    // ======================================
    // FINAL RESPONSE
    // ======================================

    return json({
      success: true,
      notificationId,
      message: "Done.",
      result,
      transportResults,
    });
  } catch (error) {
    console.error("Admin send notification error:", {
      message: error.message,
      name: error.name,
    });

    return json(
      {
        success: false,
        message: "Unable to send notifications",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : undefined,
      },
      500
    );
  }
}
