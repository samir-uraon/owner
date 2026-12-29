
import { NextResponse } from "next/server";
import crypto from "node:crypto";

import clientPromise from "@/lib/mongodb";

const DATABASE_NAME = process.env.MONGODB || "rahul";

// ==========================================
// VERIFY OTP + GENERATE AUTOMATIC LOGIN TOKEN
// ==========================================

export async function POST(req) {
  try {
    // ======================================
    // READ REQUEST
    // ======================================

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid request body.",
        },
        { status: 400 }
      );
    }

    const email = String(body.email || "")
      .trim()
      .toLowerCase();

    const mobile = String(body.mobile || "")
      .replace(/\D/g, "");

    const otp = String(body.otp || "").trim();

    const deliveryMethod = String(
      body.deliveryMethod || "email"
    ).trim().toLowerCase();

    // ======================================
    // VALIDATE DELIVERY METHOD
    // ======================================

    if (!["email", "sms"].includes(deliveryMethod)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid verification method.",
        },
        { status: 400 }
      );
    }

    // ======================================
    // VALIDATE SELECTED DESTINATION
    // ======================================

    if (deliveryMethod === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return NextResponse.json(
          {
            success: false,
            error: "Enter a valid email address.",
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
            error: "Enter a valid Indian mobile number.",
          },
          { status: 400 }
        );
      }
    }

    // ======================================
    // VALIDATE OTP
    // ======================================

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          success: false,
          error: "Enter a valid 6-digit OTP.",
        },
        { status: 400 }
      );
    }

    // ======================================
    // DATABASE CONFIGURATION
    // ======================================

    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    const owners = db.collection("owners");
    const loginTokens = db.collection("otpLoginTokens");

    const now = new Date();

    // ======================================
    // GENERATE OTP HASH
    // ======================================

    const otpHash = crypto
      .createHash("sha256")
      .update(otp)
      .digest("hex");

    // ======================================
    // IDENTIFY ACCOUNT
    // ======================================

    const accountIdentifier =
      deliveryMethod === "sms"
        ? { phone: mobile }
        : { email };

    // ======================================
    // VERIFY OTP AND ACTIVATE OWNER
    // ======================================

    const result = await owners.updateOne(
      {
        ...accountIdentifier,
        isVerified: false,
        expiresAt: { $gt: now },
        otpExpiresAt: { $gt: now },
        otpHash,
      },
      {
        $set: {
          isVerified: true,
          verifiedAt: now,
           deliveryMethod, // "sms" or "email"
          updatedAt: now,
        },
        $unset: {
          expiresAt: "",
          otpExpiresAt: "",
          otpHash: "",
        },
      }
    );

    // ======================================
    // INVALID OR EXPIRED OTP
    // ======================================

    if (result.modifiedCount !== 1) {
      return NextResponse.json(
        {
          success: false,
          error:
            "OTP is invalid or expired. Please request a new OTP.",
        },
        { status: 400 }
      );
    }

    // ======================================
    // FIND VERIFIED OWNER
    // ======================================

    const owner = await owners.findOne(
      {
        ...accountIdentifier,
        isVerified: true,
      },
      {
        projection: {
          email: 1,
          isActive: 1,
          status: 1,
        },
      }
    );

    if (!owner || !owner.email) {
      return NextResponse.json(
        {
          success: false,
          error: "Verified owner account could not be found.",
        },
        { status: 500 }
      );
    }

    // ======================================
    // CHECK OWNER STATUS
    // ======================================

    if (
      owner.isActive === false ||
      String(owner.status || "active").toLowerCase() ===
        "suspended"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Your account is suspended. Please contact support.",
        },
        { status: 403 }
      );
    }

    // ======================================
    // GENERATE SECURE ONE-TIME LOGIN TOKEN
    // ======================================

    const verificationToken = crypto
      .randomBytes(32)
      .toString("hex");

    // Store only the SHA-256 hash in MongoDB.
    const tokenHash = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    // Token valid for 5 minutes.
    const tokenExpiresAt = new Date(
      now.getTime() + 5 * 60 * 1000
    );

    // ======================================
    // SAVE LOGIN TOKEN
    // ======================================

    await loginTokens.insertOne({
      tokenHash,
      role: "owner",
      email: owner.email.trim().toLowerCase(),
      expiresAt: tokenExpiresAt,
      consumedAt: null,
      createdAt: now,
    });

    // ======================================
    // SUCCESS RESPONSE
    // ======================================

    return NextResponse.json(
      {
        success: true,
        message:
          deliveryMethod === "sms"
            ? "Mobile number verified successfully."
            : "Email verified successfully.",
        deliveryMethod,
        verificationToken,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Owner OTP verification error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Verification failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
