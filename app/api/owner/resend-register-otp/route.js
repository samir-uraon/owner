
import { NextResponse } from "next/server";
import crypto from "node:crypto";

import clientPromise from "@/lib/mongodb";
import transporter from "@/lib/mailer";

// ==========================================
// CONFIGURATION
// ==========================================

const DATABASE_NAME = process.env.MONGODB || "rahul";

const OTP_EXPIRY_MINUTES = 5;
const RESEND_COOLDOWN_SECONDS = 30;

// ==========================================
// HELPERS
// ==========================================

function generateOTP() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOTP(otp) {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

// ==========================================
// SEND EMAIL OTP
// ==========================================

async function sendEmailOTP(email, otp) {
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: email,
    subject: "Zeriy - Your Verification OTP",
    text: `Your Zeriy verification OTP is ${otp}. It is valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this OTP with anyone.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px;">
        <h2 style="color:#6C3CE9;">Zeriy</h2>
        <p>Your owner account verification OTP is:</p>
        <h1 style="letter-spacing:8px;color:#222;">${otp}</h1>
        <p>This OTP is valid for ${OTP_EXPIRY_MINUTES} minutes.</p>
        <p style="color:#777;font-size:13px;">Do not share this OTP with anyone.</p>
      </div>
    `,
  });
}

// ==========================================
// SEND SMS OTP - SECUREOTP
// ==========================================

async function sendSMSOTP(mobile, otp) {
  const apiKey = process.env.SECUREOTP_API_KEY;

  if (!apiKey) {
    throw new Error("SecureOTP API key is not configured.");
  }

  const url = new URL("https://api.secureotp.cc/");

  url.searchParams.set("API", apiKey);
  url.searchParams.set("PHONE", mobile);
  url.searchParams.set("OTP", otp);
  url.searchParams.set(
    "APP",
    process.env.SECUREOTP_APP || "Zeriy"
  );

  const response = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });

  const responseText = await response.text();

  if (!response.ok) {
    console.error("SecureOTP error:", responseText);
    throw new Error("Unable to send SMS OTP. Please try again.");
  }

  return responseText;
}

// ==========================================
// POST - RESEND REGISTRATION OTP
// ==========================================

export async function POST(req) {
  try {
    const body = await req.json();

    const email = String(body.email || "")
      .trim()
      .toLowerCase();

    const mobile = String(body.mobile || "")
      .replace(/\D/g, "");

    const deliveryMethod = String(
      body.deliveryMethod || ""
    ).toLowerCase();

    // ==========================================
    // VALIDATION
    // ==========================================

    if (!["email", "sms"].includes(deliveryMethod)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid OTP delivery method.",
        },
        { status: 400 }
      );
    }

    if (deliveryMethod === "email") {
      if (
        !email ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Please provide a valid email address.",
          },
          { status: 400 }
        );
      }
    }

    if (deliveryMethod === "sms") {
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        return NextResponse.json(
          {
            success: false,
            error: "Please provide a valid Indian mobile number.",
          },
          { status: 400 }
        );
      }
    }

    // ==========================================
    // DATABASE CONNECTION
    // ==========================================

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    const owners = db.collection("owners");

    const now = new Date();

    const cooldownLimit = new Date(
      now.getTime() - RESEND_COOLDOWN_SECONDS * 1000
    );

    const otpExpiresAt = new Date(
      now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000
    );

    // ==========================================
    // GENERATE NEW OTP
    // ==========================================

    const otp = generateOTP();
    const otpHash = hashOTP(otp);

    // ==========================================
    // FIND PENDING OWNER AND ENFORCE COOLDOWN
    // ==========================================

    const accountIdentifier =
      deliveryMethod === "sms"
        ? { phone: mobile }
        : { email };

    const updateResult = await owners.findOneAndUpdate(
      {
        ...accountIdentifier,
        isVerified: false,
        expiresAt: { $gt: now },

        // Server-side 30-second cooldown
        $or: [
          { otpLastSentAt: { $exists: false } },
          { otpLastSentAt: null },
          { otpLastSentAt: { $lte: cooldownLimit } },
        ],
      },
      {
        $set: {
          otpHash,
          otpExpiresAt,
          otpLastSentAt: now,
          updatedAt: now,
        },
      },
      {
        returnDocument: "after",
      }
    );

    const owner = updateResult?.value ?? updateResult;

    if (!owner) {
      // Check whether the pending registration exists
      const pendingOwner = await owners.findOne({
        ...accountIdentifier,
        isVerified: false,
        expiresAt: { $gt: now },
      });

      if (!pendingOwner) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Registration not found or expired. Please register again.",
          },
          { status: 404 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error:
            "Please wait 30 seconds before requesting another OTP.",
        },
        { status: 429 }
      );
    }

    // ==========================================
    // SEND OTP USING SELECTED METHOD
    // ==========================================

    try {
      if (deliveryMethod === "sms") {
        await sendSMSOTP(mobile, otp);
      } else {
        await sendEmailOTP(email, otp);
      }
    } catch (sendError) {
      console.error("OTP delivery error:", sendError);

      // Invalidate the OTP if delivery failed
      await owners.updateOne(
        {
          _id: owner._id,
          otpHash,
        },
        {
          $unset: {
            otpHash: "",
            otpExpiresAt: "",
          },
          $set: {
            updatedAt: new Date(),
          },
        }
      );

      throw new Error(
        deliveryMethod === "sms"
          ? "Unable to send SMS OTP. Please try again later."
          : "Unable to send email OTP. Please try again later."
      );
    }

    // ==========================================
    // SUCCESS RESPONSE
    // ==========================================

    return NextResponse.json({
      success: true,
      message:
        deliveryMethod === "sms"
          ? "A new OTP has been sent to your mobile."
          : "A new OTP has been sent to your email.",
      deliveryMethod,
      expiresIn: OTP_EXPIRY_MINUTES * 60,
      resendAfter: RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error("Resend registration OTP error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error.message ||
          "Unable to resend OTP. Please try again.",
      },
      { status: 500 }
    );
  }
}
