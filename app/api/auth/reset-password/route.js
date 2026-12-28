
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";

// ==========================================
// ACCOUNT CONFIGURATION
// ==========================================

const ACCOUNT_CONFIG = {
  owner: {
    collection: "owners",
    fields: ["email", "phone", "mobile"],
    label: "owner",
  },

  doctor: {
    collection: "team",
    fields: [
      "email",
      "phone",
      "mobile",
      "employeeId",
      "teamId",
      "doctorId",
    ],
    label: "doctor",
  },

  staff: {
    collection: "team",
    fields: [
      "email",
      "phone",
      "mobile",
      "employeeId",
      "teamId",
      "staffId",
    ],
    label: "staff",
  },
};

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
// SAFE HASH COMPARISON
// ==========================================

function safeEqual(a, b) {
  if (
    typeof a !== "string" ||
    typeof b !== "string" ||
    !/^[a-f0-9]{64}$/i.test(a) ||
    !/^[a-f0-9]{64}$/i.test(b)
  ) {
    return false;
  }

  const first = Buffer.from(a, "hex");
  const second = Buffer.from(b, "hex");

  return (
    first.length === second.length &&
    crypto.timingSafeEqual(first, second)
  );
}

// ==========================================
// POST
// ==========================================

export async function POST(request) {
  try {
    const body = await request.json();

    // ==========================================
    // INPUT
    // ==========================================

    const identifier = String(body.identifier || "").trim();

    const accountType = String(
      body.accountType || body.role || ""
    )
      .trim()
      .toLowerCase();

    const otp = String(body.otp || "").trim();

    const password = String(body.password || "");

    const confirmPassword = String(
      body.confirmPassword || ""
    );

    // ==========================================
    // VALIDATION
    // ==========================================

    if (
      !identifier ||
      !otp ||
      !password ||
      !confirmPassword ||
      !accountType
    ) {
      return NextResponse.json(
        { error: "All fields are required." },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: "Enter a valid 6-digit OTP." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        {
          error: "Password must be at least 8 characters long.",
        },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 }
      );
    }

    const config = ACCOUNT_CONFIG[accountType];

    if (!config) {
      return NextResponse.json(
        { error: "Invalid account type." },
        { status: 400 }
      );
    }

    // ==========================================
    // OTP SECRET
    // ==========================================

    const secret = process.env.OTP_SECRET;

    if (!secret || secret.length < 32) {
      return NextResponse.json(
        { error: "OTP service is not configured." },
        { status: 500 }
      );
    }

    // ==========================================
    // DATABASE CONNECTION
    // ==========================================

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB);

    const accounts = db.collection(config.collection);

    const otpCollection = db.collection("passwordResetOTPs");

    // ==========================================
    // IDENTIFIER QUERY
    // ==========================================

    const identifierConditions = config.fields.map((field) => ({
      [field]:
        field === "email"
          ? identifier.toLowerCase()
          : identifier,
    }));

    // Doctor / Staff -> MongoDB _id support
    if (
      accountType !== "owner" &&
      ObjectId.isValid(identifier)
    ) {
      identifierConditions.push({
        _id: new ObjectId(identifier),
      });
    }

    const identifierQuery = {
      $or: identifierConditions,
    };

    // ==========================================
    // FIND ACCOUNT
    // ==========================================

    let account;

    if (accountType === "owner") {
      account = await accounts.findOne(identifierQuery);
    } else {
      account = await accounts.findOne({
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
        { error: "Invalid account or OTP." },
        { status: 400 }
      );
    }

    // ==========================================
    // FIND OTP RECORD
    // ==========================================

    const collectionName = config.collection;

    const resetRecord = await otpCollection.findOne({
      accountId: account._id,
      collectionName,
      accountType,
      expiresAt: { $gt: new Date() },
    });

    if (!resetRecord) {
      return NextResponse.json(
        {
          error: "OTP is invalid or expired. Request a new OTP.",
        },
        { status: 400 }
      );
    }

    // ==========================================
    // ATTEMPT LIMIT
    // ==========================================

    const currentAttempts = Number(resetRecord.attempts || 0);

    if (currentAttempts >= 5) {
      await otpCollection.deleteOne({
        _id: resetRecord._id,
      });

      return NextResponse.json(
        {
          error: "Too many incorrect attempts. Request a new OTP.",
        },
        { status: 429 }
      );
    }

    // ==========================================
    // VERIFY OTP
    // ==========================================

    const submittedHash = hashOTP(otp, secret);

    if (!safeEqual(submittedHash, resetRecord.otpHash)) {
      const attempts = currentAttempts + 1;

      if (attempts >= 5) {
        await otpCollection.deleteOne({
          _id: resetRecord._id,
        });
      } else {
        await otpCollection.updateOne(
          {
            _id: resetRecord._id,
            attempts: currentAttempts,
          },
          {
            $set: { attempts },
          }
        );
      }

      return NextResponse.json(
        {
          error:
            attempts >= 5
              ? "Too many incorrect attempts. Request a new OTP."
              : `Incorrect OTP. ${5 - attempts} attempt(s) remaining.`,
        },
        { status: attempts >= 5 ? 429 : 400 }
      );
    }

    // ==========================================
    // HASH PASSWORD
    // ==========================================

    const storedPassword =
      accountType === "owner"
        ? await bcrypt.hash(password, 12)
        : password;

    // ==========================================
    // UPDATE PASSWORD
    // ==========================================

    const result = await accounts.updateOne(
      {
        _id: account._id,
      },
      {
        $set: {
          password: storedPassword,
          passwordUpdatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount !== 1) {
      return NextResponse.json(
        {
          error: "Unable to update the password.",
        },
        { status: 500 }
      );
    }

    // ==========================================
    // DELETE USED OTP
    // ==========================================

    await otpCollection.deleteMany({
      accountId: account._id,
      collectionName,
    });

    // ==========================================
    // SUCCESS
    // ==========================================

    return NextResponse.json({
      success: true,
      message: "Password reset successfully. You can now sign in.",
    });

  } catch (error) {
    console.error("Reset password OTP error:", error);

    return NextResponse.json(
      {
        error: "Failed to reset password. Please try again.",
      },
      { status: 500 }
    );
  }
}
