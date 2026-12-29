
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";
import transporter from "@/lib/mailer";

// ==========================================
// ACCOUNT CONFIGURATION
// ==========================================

const ACCOUNT_CONFIG = {
  owner: {
    collection: "owners",
    phoneFields: ["phone", "mobile", "mobileNumber"],
    emailFields: ["email"],
    label: "owner",
  },

  doctor: {
    collection: "team",
    phoneFields: ["phone", "mobile", "mobileNumber"],
    emailFields: ["email"],
    label: "doctor",
  },

  staff: {
    collection: "team",
    phoneFields: ["phone", "mobile", "mobileNumber"],
    emailFields: ["email"],
    label: "staff",
  },
};

const OTP_EXPIRY_MINUTES = 15;
const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;

const RESEND_COOLDOWN_SECONDS = 30;
const RESEND_COOLDOWN_MS = RESEND_COOLDOWN_SECONDS * 1000;

// ==========================================
// ESCAPE HTML
// ==========================================

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

// ==========================================
// HASH OTP
// ==========================================

function hashOTP(otp, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(otp)
    .digest("hex");
}

// ==========================================
// NORMALIZE INDIAN MOBILE NUMBER
// ==========================================

function normalizeIndianMobile(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  let phone = String(value).replace(/\D/g, "");

  if (phone.length === 12 && phone.startsWith("91")) {
    phone = phone.slice(2);
  }

  if (phone.length === 11 && phone.startsWith("0")) {
    phone = phone.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return null;
  }

  return phone;
}

// ==========================================
// VALIDATE EMAIL
// ==========================================

function normalizeEmail(value) {
  if (typeof value !== "string") return null;

  const email = value.trim().toLowerCase();

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
  ) {
    return null;
  }

  return email;
}

// ==========================================
// PHONE SEARCH VARIATIONS
// ==========================================

function getPhoneVariations(phone) {
  return [
    phone,
    `91${phone}`,
    `+91${phone}`,
    `0${phone}`,
  ];
}

// ==========================================
// SEND OTP THROUGH SECUREOTP
// ==========================================

async function sendSecureOTP(phone, otp) {
  const apiKey = process.env.SECUREOTP_API_KEY;
  const appName = process.env.SECUREOTP_APP || "Zeriy";

  if (!apiKey) {
    throw new Error("SecureOTP API key is missing.");
  }

  const params = new URLSearchParams({
    API: apiKey,
    PHONE: phone,
    OTP: otp,
    APP: appName,
  });

  const url = `https://api.secureotp.cc/?${params.toString()}`;

  const response = await fetch(url, {
    method: "GET",
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`SecureOTP HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (
    result?.status !== "SUCCESS" ||
    result?.message !== "OTP SENT SUCCESSFULLY"
  ) {
    throw new Error("SecureOTP rejected the SMS request.");
  }

  return result;
}

// ==========================================
// SEND OTP THROUGH GMAIL
// ==========================================

async function sendEmailOTP({
  email,
  otp,
  displayName,
  accountLabel,
}) {
  if (!email) {
    throw new Error("Registered email address is unavailable.");
  }

  const safeName = escapeHtml(displayName);
  const safeAccountLabel = escapeHtml(accountLabel);

  await transporter.sendMail({
    from: `"Zeriy" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Your Zeriy Password Reset OTP",

    text: `Hello ${displayName},

Your Zeriy ${accountLabel} password reset OTP is: ${otp}

This OTP expires in 15 minutes. Do not share it with anyone.

If you did not request this OTP, please ignore this email.`,

    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;color:#334155;">

        <h2 style="color:#0f172a;">
          Hello ${safeName} 👋
        </h2>

        <p>
          We received a request to reset your Zeriy
          ${safeAccountLabel} account password.
        </p>

        <p>Use this verification code to continue:</p>

        <div style="margin:28px 0;padding:20px;background:#f5f3ff;border-radius:12px;text-align:center;">

          <div style="font-size:12px;color:#64748b;margin-bottom:8px;">
            YOUR RESET OTP
          </div>

          <div style="font-size:34px;font-weight:bold;letter-spacing:10px;color:#4f46e5;">
            ${otp}
          </div>

        </div>

        <p>
          This OTP expires in <strong>15 minutes</strong>.
        </p>

        <p>Never share this code with anyone.</p>

        <p>
          If you did not request this reset,
          you can safely ignore this email.
        </p>

        <hr style="border:none;border-top:1px solid #e2e8f0;margin:30px 0;" />

        <p style="font-size:12px;color:#94a3b8;">
          Zeriy — Made Simpler &amp; Much Faster
        </p>

      </div>
    `,
  });
}

// ==========================================
// BUILD ACCOUNT QUERY
// ==========================================

function buildIdentifierQuery(config, deliveryMethod, identifier) {
  if (deliveryMethod === "sms") {
    const variations = getPhoneVariations(identifier);

    return {
      $or: config.phoneFields.map((field) => ({
        [field]: {
          $in: variations,
        },
      })),
    };
  }

  return {
    $or: config.emailFields.map((field) => ({
      [field]: {
        $regex: `^${identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    })),
  };
}

// ==========================================
// POST - FORGOT PASSWORD / RESEND OTP
// ==========================================

export async function POST(request) {
  let otpCollection = null;
  let otpDocumentId = null;

  try {
    const body = await request.json();

    // ==========================================
    // READ INPUT
    // ==========================================

    const rawIdentifier = String(body.identifier || "").trim();

    const accountType = String(
      body.accountType || body.role || ""
    )
      .trim()
      .toLowerCase();

    const deliveryMethod = String(
      body.deliveryMethod || "sms"
    )
      .trim()
      .toLowerCase();

    if (!rawIdentifier) {
      return NextResponse.json(
        {
          success: false,
          error: "Enter your registered mobile number or email address.",
        },
        { status: 400 }
      );
    }

    const config = ACCOUNT_CONFIG[accountType];

    if (!config) {
      return NextResponse.json(
        {
          success: false,
          error: "Select a valid account type.",
        },
        { status: 400 }
      );
    }

    if (!["sms", "email"].includes(deliveryMethod)) {
      return NextResponse.json(
        {
          success: false,
          error: "Select SMS or Email as your delivery method.",
        },
        { status: 400 }
      );
    }

    // ==========================================
    // STRICT IDENTIFIER VALIDATION
    // ==========================================

    let identifier;

    if (deliveryMethod === "sms") {
      identifier = normalizeIndianMobile(rawIdentifier);

      if (!identifier) {
        return NextResponse.json(
          {
            success: false,
            error: "Enter a valid 10-digit Indian mobile number.",
          },
          { status: 400 }
        );
      }
    } else {
      identifier = normalizeEmail(rawIdentifier);

      if (!identifier) {
        return NextResponse.json(
          {
            success: false,
            error: "Enter a valid email address.",
          },
          { status: 400 }
        );
      }
    }

    // ==========================================
    // OTP SECRET
    // ==========================================

    const secret = process.env.OTP_SECRET;

    if (!secret || secret.length < 32) {
      console.error("Invalid OTP_SECRET configuration.");

      return NextResponse.json(
        {
          success: false,
          error: "OTP service is not configured.",
        },
        { status: 500 }
      );
    }

    // ==========================================
    // DATABASE CONNECTION
    // ==========================================

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB);

    const collection = db.collection(config.collection);

    // ==========================================
    // IDENTIFIER QUERY
    // ONLY SELECTED CONTACT FIELD
    // ==========================================

    const identifierQuery = buildIdentifierQuery(
      config,
      deliveryMethod,
      identifier
    );

    // ==========================================
    // FIND ACCOUNT
    // ==========================================

    let account;

    if (accountType === "owner") {
      account = await collection.findOne(identifierQuery);
    } else {
      account = await collection.findOne({
        $and: [
          identifierQuery,
          {
            $or: [
              {
                role: {
                  $regex: `^${accountType}$`,
                  $options: "i",
                },
              },
              {
                accountType: {
                  $regex: `^${accountType}$`,
                  $options: "i",
                },
              },
            ],
          },
        ],
      });
    }

    if (!account) {
      return NextResponse.json(
        {
          success: false,
          error: `No matching ${config.label} account found with this ${
            deliveryMethod === "sms" ? "mobile number" : "email address"
          }.`,
        },
        { status: 404 }
      );
    }

    // ==========================================
    // GET REGISTERED CONTACT DETAILS
    // ==========================================

    const registeredEmail =
      typeof account.email === "string"
        ? account.email.trim()
        : "";

    const registeredPhoneValues = config.phoneFields
      .map((field) => account[field])
      .filter((value) => value !== undefined && value !== null);

    const matchingRegisteredPhone = registeredPhoneValues.find(
      (value) => normalizeIndianMobile(value) === identifier
    );

    const registeredPhone = matchingRegisteredPhone
      ? normalizeIndianMobile(matchingRegisteredPhone)
      : null;

    // ==========================================
    // VERIFY SELECTED CONTACT
    // ==========================================

    if (deliveryMethod === "sms" && !registeredPhone) {
      return NextResponse.json(
        {
          success: false,
          error: "The registered mobile number is unavailable.",
        },
        { status: 400 }
      );
    }

    if (deliveryMethod === "email" && !registeredEmail) {
      return NextResponse.json(
        {
          success: false,
          error: "The registered email address is unavailable.",
        },
        { status: 400 }
      );
    }

    // ==========================================
    // ACCOUNT DISPLAY NAME
    // ==========================================

    const displayName =
      account.name ||
      account.fullName ||
      account.doctorName ||
      account.staffName ||
      "User";

    // ==========================================
    // DATABASE COLLECTION
    // ==========================================

    otpCollection = db.collection("passwordResetOTPs");

    // ==========================================
    // SERVER-SIDE RESEND COOLDOWN
    // ==========================================

    const now = new Date();

    const previousOTP = await otpCollection.findOne(
      {
        accountId: account._id,
        collectionName: config.collection,
        accountType,
      },
      {
        sort: {
          createdAt: -1,
        },
        projection: {
          createdAt: 1,
        },
      }
    );

    if (previousOTP?.createdAt) {
      const lastSentAt = new Date(
        previousOTP.createdAt
      ).getTime();

      const elapsedSeconds = Math.floor(
        (now.getTime() - lastSentAt) / 1000
      );

      const remainingSeconds =
        RESEND_COOLDOWN_SECONDS - elapsedSeconds;

      if (remainingSeconds > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Please wait ${remainingSeconds} seconds before requesting another OTP.`,
            resendAfter: remainingSeconds,
          },
          { status: 429 }
        );
      }
    }

    // ==========================================
    // GENERATE OTP
    // ==========================================

    const otp = crypto.randomInt(100000, 1000000).toString();

    const otpHash = hashOTP(otp, secret);

    const expiresAt = new Date(
      now.getTime() + OTP_EXPIRY_MS
    );

    // ==========================================
    // REMOVE PREVIOUS OTP
    // ==========================================

    await otpCollection.deleteMany({
      accountId: account._id,
      collectionName: config.collection,
      accountType,
    });

    // ==========================================
    // SAVE NEW OTP
    // ==========================================

    const result = await otpCollection.insertOne({
      accountId: account._id,
      collectionName: config.collection,
      accountType,

      otpHash,
      attempts: 0,

      expiresAt,
      createdAt: now,

      deliveryMethod,
    });

    otpDocumentId = result.insertedId;

    // ==========================================
    // DELIVERY
    // NO AUTOMATIC FALLBACK
    // ==========================================

    if (deliveryMethod === "sms") {
      await sendSecureOTP(registeredPhone, otp);
    } else {
      await sendEmailOTP({
        email: registeredEmail,
        otp,
        displayName,
        accountLabel: config.label,
      });
    }

    // ==========================================
    // SUCCESS RESPONSE
    // ==========================================

    return NextResponse.json({
      success: true,

      message:
        deliveryMethod === "sms"
          ? "OTP sent to your registered mobile number."
          : "OTP sent to your registered email address.",

      deliveryMethod,
      requestedDeliveryMethod: deliveryMethod,

      expiresIn: OTP_EXPIRY_MS / 1000,

      // Frontend countdown
      resendAfter: RESEND_COOLDOWN_SECONDS,
    });

  } catch (error) {
    console.error(
      "Forgot password OTP error:",
      error.message
    );

    // ==========================================
    // DELETE OTP IF DELIVERY FAILED
    // ==========================================

    if (otpCollection && otpDocumentId) {
      try {
        await otpCollection.deleteOne({
          _id: otpDocumentId,
        });
      } catch (cleanupError) {
        console.error(
          "OTP cleanup error:",
          cleanupError.message
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: "Failed to send OTP. Please try again.",
      },
      { status: 500 }
    );
  }
}
