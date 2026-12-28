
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
// ESCAPE HTML
// ==========================================

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]
  );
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
// POST
// ==========================================

export async function POST(request) {
  let otpCollection;
  let otpDocumentId;

  try {
    const body = await request.json();

    // ==========================================
    // VALIDATE INPUT
    // ==========================================

    const identifier = String(body.identifier || "").trim();

    const accountType = String(
      body.accountType || body.role || ""
    )
      .trim()
      .toLowerCase();

    if (!identifier) {
      return NextResponse.json(
        {
          error: "Email, mobile number or ID is required.",
        },
        { status: 400 }
      );
    }

    const config = ACCOUNT_CONFIG[accountType];

    if (!config) {
      return NextResponse.json(
        {
          error: "Select a valid account type.",
        },
        { status: 400 }
      );
    }

    // ==========================================
    // OTP SECRET
    // ==========================================

    const secret = process.env.OTP_SECRET;

    if (!secret || secret.length < 32) {
      console.error("Invalid OTP_SECRET configuration.");

      return NextResponse.json(
        {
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
    // ==========================================

    const identifierConditions = config.fields.map((field) => ({
      [field]:
        field === "email"
          ? identifier.toLowerCase()
          : identifier,
    }));

    // Doctor / Staff: support MongoDB document _id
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
      // OWNER -> owners collection

      account = await collection.findOne(identifierQuery);
    } else {
      // DOCTOR / STAFF -> team collection
      // Verify selected role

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
          error: `No matching ${config.label} account found.`,
        },
        { status: 404 }
      );
    }

    // ==========================================
    // REGISTERED EMAIL VALIDATION
    // ==========================================

    if (
      typeof account.email !== "string" ||
      !account.email.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "No registered email address is associated with this account.",
        },
        { status: 400 }
      );
    }

    const registeredEmail = account.email.trim();

    // ==========================================
    // GENERATE OTP
    // ==========================================

    const otp = crypto.randomInt(100000, 1000000).toString();

    const otpHash = hashOTP(otp, secret);

    const now = new Date();

    const expiresAt = new Date(
      now.getTime() + 15 * 60 * 1000
    );

    // ==========================================
    // SAVE OTP
    // ==========================================

    otpCollection = db.collection("passwordResetOTPs");

    const collectionName = config.collection;

    // Invalidate previous OTPs for this account
    await otpCollection.deleteMany({
      accountId: account._id,
      collectionName,
    });

    const result = await otpCollection.insertOne({
      accountId: account._id,
      collectionName,
      accountType,
      otpHash,
      attempts: 0,
      expiresAt,
      createdAt: now,
    });

    otpDocumentId = result.insertedId;

    // ==========================================
    // EMAIL DETAILS
    // ==========================================

    const displayName =
      account.name ||
      account.fullName ||
      account.doctorName ||
      account.staffName ||
      "User";

    const safeName = escapeHtml(displayName);
    const safeAccountLabel = escapeHtml(config.label);

    // ==========================================
    // SEND OTP THROUGH GMAIL
    // ==========================================

    try {
      await transporter.sendMail({
        from: `"Zeriy" <${process.env.EMAIL_USER}>`,

        to: registeredEmail,

        subject: "Your Zeriy Password Reset OTP",

        text: `Hello ${displayName},

Your Zeriy ${config.label} password reset OTP is: ${otp}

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
    } catch (emailError) {
      // Delete OTP if email delivery fails

      await otpCollection.deleteOne({
        _id: otpDocumentId,
      });

      otpDocumentId = null;

      throw emailError;
    }

    // ==========================================
    // SUCCESS
    // ==========================================

    return NextResponse.json({
      success: true,
      message: "OTP sent to your registered email address.",
      expiresIn: 900,
    });

  } catch (error) {
    console.error("Forgot password OTP error:", error);

    if (otpCollection && otpDocumentId) {
      try {
        await otpCollection.deleteOne({
          _id: otpDocumentId,
        });
      } catch (cleanupError) {
        console.error("OTP cleanup error:", cleanupError);
      }
    }

    return NextResponse.json(
      {
        error: "Failed to send OTP. Please try again.",
      },
      { status: 500 }
    );
  }
}
