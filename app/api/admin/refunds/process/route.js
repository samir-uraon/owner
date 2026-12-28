
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { createHash } from "crypto";

import clientPromise from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const DATABASE_NAME = "rahul";
const REFUND_COLLECTION = "refunds";
const LOCK_TIMEOUT_MS = 2 * 60 * 1000;

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

function getPaymentId(refund) {
  return (
    refund.razorpayPaymentId ||
    refund.paymentId ||
    null
  );
}

// Your MongoDB refundAmount is stored in rupees.
// Razorpay requires paise.
function getAmountPaise(refund) {
  let amountInRupees;

  if (refund.refundAmount != null) {
    amountInRupees = Number(refund.refundAmount);
  } else if (refund.amount != null) {
    amountInRupees = Number(refund.amount);
  } else {
    return null;
  }

  if (
    !Number.isFinite(amountInRupees) ||
    amountInRupees <= 0
  ) {
    return null;
  }

  const paise = Math.round(amountInRupees * 100);

  if (!Number.isSafeInteger(paise) || paise <= 0) {
    return null;
  }

  return paise;
}

function getExistingRazorpayRefundId(refund) {
  const explicitId =
    refund.razorpayRefundId ||
    refund.razorpay_refund_id;

  if (explicitId) return explicitId;

  const refundId = String(refund.refundId || "");

  return refundId.startsWith("rfnd_")
    ? refundId
    : null;
}

function normalizeRazorpayStatus(status) {
  const value = String(status || "").toLowerCase();

  if (value === "created") return "pending";
  if (value === "pending") return "pending";
  if (value === "processed") return "processed";
  if (value === "failed") return "failed";

  return "pending";
}

function makeIdempotencyKey(documentId) {
  const hash = createHash("sha256")
    .update(`zeriy-refund-${documentId}`)
    .digest("hex");

  return `zeriy_${hash.slice(0, 40)}`;
}

async function razorpayRequest(path, options = {}) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("Razorpay API credentials are not configured.");
  }

  const credentials = Buffer.from(
    `${keyId}:${keySecret}`
  ).toString("base64");

  const response = await fetch(
    `https://api.razorpay.com/v1${path}`,
    {
      ...options,
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
      cache: "no-store",
    }
  );

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

export async function POST(request) {
  let collection;
  let documentId;

  try {
    // 1. Verify admin session.
    const admin = await getAdminSession();

    if (!admin) {
      return json(
        {
          success: false,
          message: "Unauthorized. Admin access required.",
        },
        401
      );
    }

    // 2. Read request.
    const body = await request.json();

    const source = String(body.source || "");
    const sourceDocumentId = String(
      body.sourceDocumentId || ""
    );

    // Only the refunds collection is supported.
    if (source !== "refunds") {
      return json(
        {
          success: false,
          message: "Invalid refund source.",
        },
        400
      );
    }

    if (!ObjectId.isValid(sourceDocumentId)) {
      return json(
        {
          success: false,
          message: "Invalid refund document ID.",
        },
        400
      );
    }

    documentId = new ObjectId(sourceDocumentId);

    // 3. Connect to MongoDB.
    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    collection = db.collection(REFUND_COLLECTION);

    // 4. Find the actual refund document.
    const refund = await collection.findOne({
      _id: documentId,
    });

    if (!refund) {
      return json(
        {
          success: false,
          message: "Refund record not found.",
        },
        404
      );
    }

    // 5. Do not initiate another Razorpay refund.
    const existingRefundId =
      getExistingRazorpayRefundId(refund);

    if (existingRefundId) {
      return json({
        success: true,
        alreadyInitiated: true,
        refundStatus: refund.refundStatus || "pending",
        refund: {
          sourceDocumentId: String(refund._id),
          refundId: existingRefundId,
          razorpayRefundId: existingRefundId,
          refundStatus: refund.refundStatus || "pending",
        },
        message: "A Razorpay refund already exists for this record.",
      });
    }

    const currentStatus = String(
      refund.refundStatus || ""
    ).toLowerCase();

    if (
      ["processed", "completed", "success"].includes(
        currentStatus
      )
    ) {
      return json(
        {
          success: false,
          message: "This refund has already been processed.",
        },
        409
      );
    }

    if (
      !["pending", "initiated", "processing"].includes(
        currentStatus
      )
    ) {
      return json(
        {
          success: false,
          message: `Refund cannot be processed from status: ${currentStatus || "unknown"}.`,
        },
        400
      );
    }

    // 6. Get payment ID and amount from MongoDB.
    const paymentId = getPaymentId(refund);
    const amountPaise = getAmountPaise(refund);

    if (!paymentId || !String(paymentId).startsWith("pay_")) {
      return json(
        {
          success: false,
          message: "A valid Razorpay payment ID was not found.",
        },
        400
      );
    }

    if (!amountPaise) {
      return json(
        {
          success: false,
          message: "Invalid refund amount in the database.",
        },
        400
      );
    }

    // 7. Generate a stable idempotency key.
    // The same refund document always uses the same key.
    const idempotencyKey = makeIdempotencyKey(
      sourceDocumentId
    );

    // If a previous attempt saved an amount, it must remain identical.
    if (
      refund.refundRequestAmountPaise != null &&
      Number(refund.refundRequestAmountPaise) !== amountPaise
    ) {
      return json(
        {
          success: false,
          message:
            "Refund amount differs from the previously submitted request. Manual review is required.",
        },
        409
      );
    }

    // 8. Acquire an atomic MongoDB processing lock.
    const now = new Date();
    const staleBefore = new Date(
      Date.now() - LOCK_TIMEOUT_MS
    );

    const lockResult = await collection.findOneAndUpdate(
      {
        _id: documentId,

        refundStatus: {
          $in: ["pending", "initiated", "processing"],
        },

        // Never lock a document that already has a Razorpay refund ID.
        $and: [
          {
            $or: [
              { razorpayRefundId: { $exists: false } },
              { razorpayRefundId: null },
              { razorpayRefundId: "" },
            ],
          },
          {
            $or: [
              { refundId: { $exists: false } },
              { refundId: null },
              { refundId: "" },
              { refundId: { $not: /^rfnd_/ } },
            ],
          },
          {
            $or: [
              { refundStatus: { $ne: "processing" } },
              { refundProcessingAt: { $lt: staleBefore } },
              { refundProcessingAt: { $exists: false } },
            ],
          },
        ],
      },
      {
        $set: {
          refundStatus: "processing",
          refundProcessingAt: now,
          refundIdempotencyKey: idempotencyKey,
          refundRequestAmountPaise: amountPaise,
          updatedAt: now,
        },
      },
      {
        returnDocument: "after",
      }
    );

    const lockedRefund =
      lockResult?.value ?? lockResult;

    if (!lockedRefund) {
      const latest = await collection.findOne({
        _id: documentId,
      });

      const latestRefundId = latest
        ? getExistingRazorpayRefundId(latest)
        : null;

      if (latestRefundId) {
        return json({
          success: true,
          alreadyInitiated: true,
          refundStatus: latest.refundStatus || "pending",
          refund: {
            sourceDocumentId: String(latest._id),
            refundId: latestRefundId,
            razorpayRefundId: latestRefundId,
            refundStatus: latest.refundStatus || "pending",
          },
          message: "Refund already exists.",
        });
      }

      return json(
        {
          success: false,
          message:
            "This refund is already being processed. Please wait and refresh.",
        },
        409
      );
    }

    // 9. Verify payment directly with Razorpay.
    const paymentResult = await razorpayRequest(
      `/payments/${encodeURIComponent(paymentId)}`
    );

    if (!paymentResult.ok) {
      await collection.updateOne(
        { _id: documentId },
        {
          $set: {
            refundStatus: "pending",
            refundLastError:
              paymentResult.data?.error?.description ||
              "Unable to verify payment with Razorpay.",
            updatedAt: new Date(),
          },
          $unset: {
            refundProcessingAt: "",
          },
        }
      );

      return json(
        {
          success: false,
          message:
            paymentResult.data?.error?.description ||
            "Unable to verify payment with Razorpay.",
        },
        502
      );
    }

    const payment = paymentResult.data;

    if (payment.id !== paymentId) {
      await collection.updateOne(
        { _id: documentId },
        {
          $set: {
            refundStatus: "pending",
            refundLastError: "Payment ID verification failed.",
            updatedAt: new Date(),
          },
          $unset: {
            refundProcessingAt: "",
          },
        }
      );

      return json(
        {
          success: false,
          message: "Payment verification failed.",
        },
        400
      );
    }

    if (payment.currency !== "INR") {
      await collection.updateOne(
        { _id: documentId },
        {
          $set: {
            refundStatus: "pending",
            refundLastError: "Only INR refunds are supported.",
            updatedAt: new Date(),
          },
          $unset: {
            refundProcessingAt: "",
          },
        }
      );

      return json(
        {
          success: false,
          message: "Only INR refunds are supported.",
        },
        400
      );
    }

    if (
      !["captured", "refunded"].includes(
        String(payment.status || "").toLowerCase()
      )
    ) {
      await collection.updateOne(
        { _id: documentId },
        {
          $set: {
            refundStatus: "pending",
            refundLastError:
              `Payment is not refundable. Current status: ${payment.status}`,
            updatedAt: new Date(),
          },
          $unset: {
            refundProcessingAt: "",
          },
        }
      );

      return json(
        {
          success: false,
          message: `Payment is not captured. Current status: ${payment.status}.`,
        },
        400
      );
    }

    // 10. Ensure the requested refund does not exceed
    // the remaining captured payment amount.
    const capturedAmount = Number(payment.amount || 0);
    const alreadyRefunded = Number(
      payment.amount_refunded || 0
    );

    const remainingAmount =
      capturedAmount - alreadyRefunded;

    if (
      !Number.isSafeInteger(capturedAmount) ||
      amountPaise > remainingAmount ||
      remainingAmount <= 0
    ) {
      await collection.updateOne(
        { _id: documentId },
        {
          $set: {
            refundStatus: "pending",
            refundLastError:
              "Requested refund exceeds the remaining refundable payment amount.",
            updatedAt: new Date(),
          },
          $unset: {
            refundProcessingAt: "",
          },
        }
      );

      return json(
        {
          success: false,
          message:
            "Refund amount exceeds the remaining refundable payment amount.",
        },
        400
      );
    }

    // 11. Create the Razorpay refund.
    // Use the same idempotency key for safe retries.
    const receipt = `zeriy_${sourceDocumentId}`;

    let refundResult;

    try {
      refundResult = await razorpayRequest(
        `/payments/${encodeURIComponent(paymentId)}/refund`,
        {
          method: "POST",
          headers: {
            "X-Refund-Idempotency": idempotencyKey,
          },
          body: JSON.stringify({
            amount: amountPaise,
            speed: "normal",
            receipt,
            notes: {
              source: "zeriy",
              mongo_refund_id: sourceDocumentId,
              booking_id: String(refund.bookingId || ""),
              business_name: String(
                refund.businessName || ""
              ),
            },
          }),
        }
      );
    } catch (error) {
      // Network failure is ambiguous: Razorpay may have
      // received the request. Keep the lock and key so a
      // later retry can safely use the same idempotency key.
      console.error("Razorpay refund network error:", error);

      return json(
        {
          success: false,
          pendingConfirmation: true,
          message:
            "Razorpay response could not be confirmed. Refresh and retry after a short wait. The same idempotency key will be reused.",
        },
        503
      );
    }

    // 12. Handle Razorpay errors.
    if (!refundResult.ok) {
      const errorMessage =
        refundResult.data?.error?.description ||
        "Razorpay could not create the refund.";

      // A 409 can mean the same idempotent request is
      // still being processed. Do not release the lock.
      if (refundResult.status === 409) {
        return json(
          {
            success: false,
            pendingConfirmation: true,
            message:
              "Razorpay is still processing this refund request. Please refresh shortly.",
          },
          409
        );
      }

      // A definite API rejection can be retried later
      // using the same persisted idempotency key.
      await collection.updateOne(
        { _id: documentId },
        {
          $set: {
            refundStatus: "pending",
            refundLastError: errorMessage,
            updatedAt: new Date(),
          },
          $unset: {
            refundProcessingAt: "",
          },
        }
      );

      return json(
        {
          success: false,
          message: errorMessage,
        },
        502
      );
    }
 
    // 13. Validate Razorpay's actual response.
    
    // 13. Validate Razorpay refund response.
    const razorpayRefund = refundResult.data;

    if (
      !razorpayRefund?.id ||
      !String(razorpayRefund.id).startsWith("rfnd_")
    ) {
      return json(
        {
          success: false,
          pendingConfirmation: true,
          message: "Razorpay refund ID is missing. Please verify in Razorpay Dashboard.",
        },
        502
      );
    }

    if (
      razorpayRefund.payment_id !== paymentId ||
      Number(razorpayRefund.amount) !== amountPaise ||
      razorpayRefund.currency !== "INR"
    ) {
      return json(
        {
          success: false,
          pendingConfirmation: true,
          message: "Razorpay refund verification failed.",
        },
        502
      );
    }

const finalStatus = normalizeRazorpayStatus(
  razorpayRefund.status
);
    const completedAt = new Date();

    // 14. Map status.
    let paymentStatus = "refund-pending";

    if (finalStatus === "processed") {
      paymentStatus = "refunded";
    } else if (finalStatus === "failed") {
      paymentStatus = "refund-failed";
    }

    // 15. Update MongoDB.
    const updateFields = {
      refundId: razorpayRefund.id,
      razorpayRefundId: razorpayRefund.id,
      razorpayRefundStatus: razorpayRefund.status,

      razorpayRefundAmountPaise: Number(
        razorpayRefund.amount
      ),

      refundStatus: finalStatus,
      paymentStatus,

      refundInitiatedAt:
        refund.refundInitiatedAt || completedAt,

      updatedAt: completedAt,
      refundLastError:
        finalStatus === "failed"
          ? "Razorpay reported that the refund failed."
          : null,
    };

    if (finalStatus === "processed") {
      updateFields.refundProcessedAt = completedAt;
    }

    if (finalStatus === "failed") {
      updateFields.refundFailedAt = completedAt;
    }

    const updateResult = await collection.updateOne(
      {
        _id: documentId,
        refundStatus: "processing",
      },
      {
        $set: updateFields,
        $unset: {
          refundProcessingAt: "",
        },
      }
    );

    if (updateResult.modifiedCount !== 1) {
      console.error(
        "Razorpay created refund but MongoDB status update needs reconciliation:",
        razorpayRefund.id
      );

      return json(
        {
          success: false,
          pendingConfirmation: true,
          refundId: razorpayRefund.id,
          message:
            "Razorpay created the refund, but Zeriy could not update its database record. Please reconcile this refund.",
        },
        500
      );
    }

    // 16. Return updated status.
    return json({
      success: true,
      message:
        finalStatus === "processed"
          ? "Refund successfully processed."
          : finalStatus === "failed"
            ? "Refund failed."
            : "Refund successfully initiated. Waiting for Razorpay confirmation.",

      refundStatus: finalStatus,
      paymentStatus,

      refund: {
        sourceDocumentId,
        refundId: razorpayRefund.id,
        razorpayRefundId: razorpayRefund.id,
        refundStatus: finalStatus,
        paymentStatus,
        amount: Number(razorpayRefund.amount),
        currency: razorpayRefund.currency,
        paymentId,
      },
    });


  } catch (error) {
    console.error("Admin process refund error:", error);

    // Do not automatically release a processing lock here:
    // an unexpected error may have happened after Razorpay
    // received the request.
    return json(
      {
        success: false,
        message:
          error.message || "Internal server error.",
      },
      500
    );
  }
}
