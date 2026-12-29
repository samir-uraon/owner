
import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";

export async function POST(request) {
  try {
    const body = await request.json();

    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.mobile || "").replace(/\D/g, "");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    const client = await clientPromise;
    const db = client.db(process.env.MONGODB);
    const owners = db.collection("owners");

    // Check existing verified owner accounts.
    const [existingEmail, existingPhone] = await Promise.all([
      owners.findOne({
        email,
        isVerified: true,
      }),
      owners.findOne({
        phone,
        isVerified: true,
      }),
    ]);

    return NextResponse.json({
      success: true,
      emailExists: Boolean(existingEmail),
      phoneExists: Boolean(existingPhone),
      available: !existingEmail && !existingPhone,
    });
  } catch (error) {
    console.error("Owner availability check error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to check account availability. Please try again.",
      },
      { status: 500 }
    );
  }
}
