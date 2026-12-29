import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";

import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import clientPromise from "@/lib/mongodb";

export async function GET() {
  const session = await getServerSession(authOptions);

  try {
    if (
      !session?.user ||
      String(session.user.role || "").toLowerCase() !== "owner"
    ) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const client = await clientPromise;
    const db = client.db("rahul");

    const ownerId = session.user.id;

    const query =
      ownerId && ObjectId.isValid(ownerId)
        ? { _id: new ObjectId(ownerId) }
        : { email: session.user.email };

    const owner = await db.collection("owners").findOne(
      query,
      { projection: { isConfigured: 1 } }
    );

    if (!owner) {
      return NextResponse.json(
        { success: false, isConfigured: false },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      isConfigured: owner.isConfigured === true,
    });
  } catch (error) {
    console.error("Configuration status error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to check configuration" },
      { status: 500 }
    );
  }
}