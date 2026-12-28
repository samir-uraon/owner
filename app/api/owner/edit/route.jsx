
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { randomUUID } from "crypto";

import clientPromise from "@/lib/mongodb";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/;

const MAX_BANK_ACCOUNTS = 10;
const MAX_UPI_IDS = 10;

function jsonError(message, status = 400) {
  return NextResponse.json({ message }, { status });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET OWNER CONTEXT
async function getContext() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return { error: jsonError("Unauthorized.", 401) };
  }

  const client = await clientPromise;
  const db = client.db(process.env.MONGODB);
  const owners = db.collection("owners");

  const email = session.user.email.trim();

  const owner = await owners.findOne({
    email: {
      $regex: `^${escapeRegex(email)}$`,
      $options: "i",
    },
  });

  if (!owner) {
    return { error: jsonError("Owner account not found.", 404) };
  }

  return { owners, owner };
}

// PROFILE HELPERS

function getSavedPhone(owner) {
  return String(owner.phone ?? owner.mobile ?? "");
}

function publicUser(owner) {
  return {
    name: owner.name || "",
    email: owner.email || "",
    phone: getSavedPhone(owner),
  };
}

// PAYMENT HELPERS

function getPaymentDetails(owner) {
  return {
    bankAccounts: Array.isArray(owner.paymentDetails?.bankAccounts)
      ? owner.paymentDetails.bankAccounts
      : [],
    upiIds: Array.isArray(owner.paymentDetails?.upiIds)
      ? owner.paymentDetails.upiIds
      : [],
  };
}

function publicBankAccount(account) {
  return {
    id: account.id,
    accountHolderName: account.accountHolderName,
    accountNumber: `•••• •••• ${account.accountNumberLast4}`,
    accountNumberLast4: account.accountNumberLast4,
    ifscCode: account.ifscCode,
    bankName: account.bankName,
    branchName: account.branchName || "",
    accountType: account.accountType,
    isPrimary: Boolean(account.isPrimary),
  };
}

function publicUpi(upi) {
  return {
    id: upi.id,
    upiId: upi.upiId,
    displayName: upi.displayName || "",
    isPrimary: Boolean(upi.isPrimary),
  };
}

function publicPaymentDetails(owner) {
  const details = getPaymentDetails(owner);

  return {
    bankAccounts: details.bankAccounts.map(publicBankAccount),
    upiIds: details.upiIds.map(publicUpi),
  };
}

// GET: PROFILE OR PAYMENT DETAILS
export async function GET(request) {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { owners, owner } = context;
    const { searchParams } = new URL(request.url);

    const action = searchParams.get("type");
    const requestedPhone = searchParams.get("phone");

    // Check phone availability
    if (requestedPhone !== null) {
      const phone = requestedPhone.trim();

      if (!MOBILE_REGEX.test(phone)) {
        return jsonError(
          "Enter a valid 10-digit Indian mobile number."
        );
      }

      if (phone === getSavedPhone(owner)) {
        return NextResponse.json({ available: true });
      }

      const duplicate = await owners.findOne({
        _id: { $ne: owner._id },
        $or: [{ phone }, { mobile: phone }],
      });

      return NextResponse.json({
        available: !duplicate,
      });
    }

    // Fetch payment details
    if (action === "payment") {
      return NextResponse.json({
        success: true,
        ...publicPaymentDetails(owner),
      });
    }

    // Fetch profile
    return NextResponse.json({
      user: publicUser(owner),
    });
  } catch (error) {
    console.error("GET /api/owner/edit:", error);
    return jsonError("Unable to load details.", 500);
  }
}

// PATCH: UPDATE PROFILE OR SET PRIMARY PAYMENT METHOD
export async function PATCH(request) {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { owners, owner } = context;

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid request body.");
    }

    // Set primary payment method
    if (body.action === "set-primary") {
      const { type, id } = body;

      if (!id || !["bank", "upi"].includes(type)) {
        return jsonError("Invalid payment selection.");
      }

      const details = getPaymentDetails(owner);

      if (type === "bank") {
        if (!details.bankAccounts.some((item) => item.id === id)) {
          return jsonError("Bank account not found.", 404);
        }

        const updated = details.bankAccounts.map((item) => ({
          ...item,
          isPrimary: item.id === id,
        }));

        await owners.updateOne(
          { _id: owner._id },
          {
            $set: {
              "paymentDetails.bankAccounts": updated,
              updatedAt: new Date(),
            },
          }
        );
      } else {
        if (!details.upiIds.some((item) => item.id === id)) {
          return jsonError("UPI ID not found.", 404);
        }

        const updated = details.upiIds.map((item) => ({
          ...item,
          isPrimary: item.id === id,
        }));

        await owners.updateOne(
          { _id: owner._id },
          {
            $set: {
              "paymentDetails.upiIds": updated,
              updatedAt: new Date(),
            },
          }
        );
      }

      const updatedOwner = await owners.findOne({
        _id: owner._id,
      });

      return NextResponse.json({
        success: true,
        message: "Primary payment method updated.",
        ...publicPaymentDetails(updatedOwner),
      });
    }

    // Update profile
    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    if (!name) {
      return jsonError("Name is required.");
    }

    if (name.length > 100) {
      return jsonError("Name cannot exceed 100 characters.");
    }

    const currentPhone = getSavedPhone(owner);

    const phoneWasProvided = Object.prototype.hasOwnProperty.call(
      body,
      "phone"
    );

    const phone =
      phoneWasProvided && typeof body.phone === "string"
        ? body.phone.trim()
        : currentPhone;

    const phoneChanged = phone !== currentPhone;

    if (phoneChanged && !MOBILE_REGEX.test(phone)) {
      return jsonError(
        "Enter a valid 10-digit Indian mobile number."
      );
    }

    if (phoneChanged) {
      const duplicate = await owners.findOne({
        _id: { $ne: owner._id },
        $or: [{ phone }, { mobile: phone }],
      });

      if (duplicate) {
        return jsonError(
          "This phone number is already registered.",
          409
        );
      }
    }

    const updateFields = {
      name,
      updatedAt: new Date(),
    };

    if (phoneChanged) {
      if (
        Object.prototype.hasOwnProperty.call(owner, "mobile") &&
        !Object.prototype.hasOwnProperty.call(owner, "phone")
      ) {
        updateFields.mobile = phone;
      } else {
        updateFields.phone = phone;
      }
    }

    await owners.updateOne(
      { _id: owner._id },
      { $set: updateFields }
    );

    const updatedOwner = await owners.findOne({
      _id: owner._id,
    });

    return NextResponse.json({
      message: "Profile updated successfully.",
      user: publicUser(updatedOwner || { ...owner, ...updateFields }),
    });
  } catch (error) {
    console.error("PATCH /api/owner/edit:", error);
    return jsonError("Unable to update details.", 500);
  }
}

// POST: ADD BANK ACCOUNT OR UPI ID
export async function POST(request) {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { owners, owner } = context;

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid request body.");
    }

    const { type, data } = body || {};

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return jsonError("Invalid payment details.");
    }

    const details = getPaymentDetails(owner);

    // Add bank account
    if (type === "bank") {
      const accountHolderName = String(
        data.accountHolderName || ""
      ).trim();

      const accountNumber = String(
        data.accountNumber || ""
      ).replace(/\s/g, "");

      const confirmAccountNumber = String(
        data.confirmAccountNumber || ""
      ).replace(/\s/g, "");

      const ifscCode = String(
        data.ifscCode || ""
      ).trim().toUpperCase();

      const bankName = String(data.bankName || "").trim();
      const branchName = String(data.branchName || "").trim();

      const accountType = String(
        data.accountType || ""
      ).trim().toLowerCase();

      if (
        !accountHolderName ||
        !accountNumber ||
        !confirmAccountNumber ||
        !ifscCode ||
        !bankName
      ) {
        return jsonError("Please fill all required bank details.");
      }

      if (
        accountHolderName.length > 100 ||
        bankName.length > 100 ||
        branchName.length > 100
      ) {
        return jsonError("Bank details are too long.");
      }

      if (!ACCOUNT_NUMBER_REGEX.test(accountNumber)) {
        return jsonError(
          "Account number must contain 9 to 18 digits."
        );
      }

      if (accountNumber !== confirmAccountNumber) {
        return jsonError("Account numbers do not match.");
      }

      if (!IFSC_REGEX.test(ifscCode)) {
        return jsonError("Please enter a valid IFSC code.");
      }

      if (!["savings", "current"].includes(accountType)) {
        return jsonError("Select a valid account type.");
      }

      if (details.bankAccounts.length >= MAX_BANK_ACCOUNTS) {
        return jsonError(
          `You can add a maximum of ${MAX_BANK_ACCOUNTS} bank accounts.`
        );
      }

      const duplicate = details.bankAccounts.some(
        (account) =>
          account.accountNumber === accountNumber &&
          account.ifscCode === ifscCode
      );

      if (duplicate) {
        return jsonError("This bank account is already added.");
      }

      const newAccount = {
        id: randomUUID(),
        accountHolderName,
        accountNumber,
        accountNumberLast4: accountNumber.slice(-4),
        ifscCode,
        bankName,
        branchName,
        accountType,
        isPrimary: details.bankAccounts.length === 0,
        createdAt: new Date(),
      };

      const updatedBankAccounts = [
        ...details.bankAccounts,
        newAccount,
      ];

      await owners.updateOne(
        { _id: owner._id },
        {
          $set: {
            "paymentDetails.bankAccounts": updatedBankAccounts,
            isConfigured: true,
            updatedAt: new Date(),
          },
        }
      );

      const updatedOwner = await owners.findOne({
        _id: owner._id,
      });

      return NextResponse.json({
        success: true,
        message: "Bank account added successfully.",
        ...publicPaymentDetails(updatedOwner),
      });
    }

    // Add UPI ID
    if (type === "upi") {
      const upiId = String(data.upiId || "")
        .trim()
        .toLowerCase();

      const displayName = String(
        data.displayName || ""
      ).trim();

      if (!upiId) {
        return jsonError("Please enter a UPI ID.");
      }

      if (!UPI_REGEX.test(upiId)) {
        return jsonError("Please enter a valid UPI ID.");
      }

      if (displayName.length > 100) {
        return jsonError("Display name is too long.");
      }

      if (details.upiIds.length >= MAX_UPI_IDS) {
        return jsonError(
          `You can add a maximum of ${MAX_UPI_IDS} UPI IDs.`
        );
      }

      const duplicate = details.upiIds.some(
        (upi) => upi.upiId.toLowerCase() === upiId
      );

      if (duplicate) {
        return jsonError("This UPI ID is already added.");
      }

      const newUpi = {
        id: randomUUID(),
        upiId,
        displayName,
        isPrimary: details.upiIds.length === 0,
        createdAt: new Date(),
      };

      const updatedUpiIds = [
        ...details.upiIds,
        newUpi,
      ];

      await owners.updateOne(
        { _id: owner._id },
        {
          $set: {
            "paymentDetails.upiIds": updatedUpiIds,
            isConfigured: true,
            updatedAt: new Date(),
          },
        }
      );

      const updatedOwner = await owners.findOne({
        _id: owner._id,
      });

      return NextResponse.json({
        success: true,
        message: "UPI ID added successfully.",
        ...publicPaymentDetails(updatedOwner),
      });
    }

    return jsonError("Invalid payment type.");
  } catch (error) {
    console.error("POST /api/owner/edit:", error);
    return jsonError("Unable to save payment details.", 500);
  }
}

// DELETE: REMOVE BANK ACCOUNT OR UPI ID
export async function DELETE(request) {
  try {
    const context = await getContext();

    if (context.error) return context.error;

    const { owners, owner } = context;

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid request body.");
    }

    const { type, id } = body || {};

    if (!id || !["bank", "upi"].includes(type)) {
      return jsonError("Invalid payment selection.");
    }

    const details = getPaymentDetails(owner);

    if (type === "bank") {
      const exists = details.bankAccounts.some(
        (account) => account.id === id
      );

      if (!exists) {
        return jsonError("Bank account not found.", 404);
      }

      let updated = details.bankAccounts.filter(
        (account) => account.id !== id
      );

      if (
        updated.length > 0 &&
        !updated.some((account) => account.isPrimary)
      ) {
        updated = updated.map((account, index) => ({
          ...account,
          isPrimary: index === 0,
        }));
      }

      await owners.updateOne(
        { _id: owner._id },
        {
          $set: {
            "paymentDetails.bankAccounts": updated,
            updatedAt: new Date(),
          },
        }
      );
    } else {
      const exists = details.upiIds.some(
        (upi) => upi.id === id
      );

      if (!exists) {
        return jsonError("UPI ID not found.", 404);
      }

      let updated = details.upiIds.filter(
        (upi) => upi.id !== id
      );

      if (
        updated.length > 0 &&
        !updated.some((upi) => upi.isPrimary)
      ) {
        updated = updated.map((upi, index) => ({
          ...upi,
          isPrimary: index === 0,
        }));
      }

      await owners.updateOne(
        { _id: owner._id },
        {
          $set: {
            "paymentDetails.upiIds": updated,
            updatedAt: new Date(),
          },
        }
      );
    }

    // Check remaining payment methods
    const updatedOwner = await owners.findOne({
      _id: owner._id,
    });

    const updatedDetails = getPaymentDetails(updatedOwner);

    const isConfigured =
      updatedDetails.bankAccounts.length > 0 ||
      updatedDetails.upiIds.length > 0;

    // Update owner configuration status
    await owners.updateOne(
      { _id: owner._id },
      {
        $set: {
          isConfigured,
          updatedAt: new Date(),
        },
      }
    );

    const finalOwner = await owners.findOne({
      _id: owner._id,
    });

    return NextResponse.json({
      success: true,
      message: "Payment method removed successfully.",
      ...publicPaymentDetails(finalOwner),
    });
  } catch (error) {
    console.error("DELETE /api/owner/edit:", error);
    return jsonError("Unable to remove payment details.", 500);
  }
}
