import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";

import clientPromise from "@/lib/mongodb";

const DATABASE_NAME = process.env.MONGODB || "rahul";

const TEAM_ROLES = ["staff", "doctor"];
const LOGIN_ROLES = ["owner", ...TEAM_ROLES];

function normalizeEmail(value) {
  return typeof value === "string"
    ? value.trim().toLowerCase()
    : "";
}

function normalizeRole(value) {
  return String(value || "").trim().toLowerCase();
}

// ==========================================
// ACCOUNT COLLECTION
// ==========================================

function getRoleCollection(role) {
  const collectionMap = {
    owner: "owners",
    doctor: "team",
    staff: "team",
  };

  return collectionMap[normalizeRole(role)] || null;
}

// ==========================================
// ACCOUNT STATUS
// ==========================================

// Owner must be verified and not suspended.
function isOwnerActive(owner) {
  if (!owner || owner.isVerified !== true) return false;

  return (
    owner.isActive !== false &&
    String(owner.status || "active").trim().toLowerCase() !==
      "suspended"
  );
}

// Staff and doctor must have an active status.
function isActiveAccount(account) {
  return (
    account?.isActive === true ||
    String(account?.status || "").trim().toLowerCase() === "active"
  );
}

// ==========================================
// NOTIFICATION STATUS
// ==========================================

async function getNotificationStatus(userId, role, email) {
  try {
    const client = await clientPromise;
    const db = client.db(DATABASE_NAME);

    const normalizedRole = normalizeRole(role);
    const normalizedUserId = String(userId || "").trim();
    const normalizedUserEmail = normalizeEmail(email);

    if (normalizedRole === "admin") {
      if (!normalizedUserEmail) {
        return {
          webPushEnabled: false,
          expoPushEnabled: false,
        };
      }

      const admin = await db.collection("adminNotifications").findOne(
        { email: normalizedUserEmail },
        {
          projection: {
            webPushEnabled: 1,
            expoPushEnabled: 1,
            webPushSubscription: 1,
            expoPushToken: 1,
          },
        }
      );

      return {
        webPushEnabled:
          admin?.webPushEnabled === true &&
          Boolean(admin?.webPushSubscription?.endpoint),

        expoPushEnabled:
          admin?.expoPushEnabled === true &&
          Boolean(admin?.expoPushToken),
      };
    }

    const collectionName = getRoleCollection(normalizedRole);

    if (!collectionName || !normalizedUserId) {
      return {
        webPushEnabled: false,
        expoPushEnabled: false,
      };
    }

    if (!ObjectId.isValid(normalizedUserId)) {
      return {
        webPushEnabled: false,
        expoPushEnabled: false,
      };
    }

    const account = await db.collection(collectionName).findOne(
      { _id: new ObjectId(normalizedUserId) },
      {
        projection: {
          webPushEnabled: 1,
          expoPushEnabled: 1,
        },
      }
    );

    return {
      webPushEnabled: account?.webPushEnabled === true,
      expoPushEnabled: account?.expoPushEnabled === true,
    };
  } catch (error) {
    console.error("Get notification status error:", error);

    return {
      webPushEnabled: false,
      expoPushEnabled: false,
    };
  }
}

// ==========================================
// TEAM LOGIN HELPERS
// ==========================================

function getTeamConditions(identifier) {
  const value = String(identifier || "").trim();

  if (!value) return [];

  if (value.includes("@")) {
    const email = normalizeEmail(value);
    const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    return [
      { email: { $regex: `^${escapedEmail}$`, $options: "i" } },
      { emailAddress: { $regex: `^${escapedEmail}$`, $options: "i" } },
    ];
  }

  const conditions = [
    { mobile: value },
    { phone: value },
    { teamMemberId: value },
    { id: value },
    { employeeId: value },
  ];

  if (ObjectId.isValid(value)) {
    conditions.push({
      _id: new ObjectId(value),
    });
  }

  return conditions;
}

function toTeamUser(account) {
  if (!account) return null;

  const role = normalizeRole(account.role);

  if (!TEAM_ROLES.includes(role) || !isActiveAccount(account)) {
    return null;
  }

  return {
    id: account._id.toString(),
    name: account.fullName || account.name || "",
    email: normalizeEmail(account.email || account.emailAddress) || null,
    phone: account.phone || account.mobile || "",
    role,
    isConfigured: account.isConfigured ?? true,
  };
}

function toOwnerUser(owner) {
  if (!isOwnerActive(owner)) return null;

  return {
    id: owner._id.toString(),
    name: owner.fullName || owner.name || "",
    email: normalizeEmail(owner.email) || null,
    phone: owner.mobile || owner.phone || "",
    role: "owner",
    isConfigured: owner.isConfigured ?? false,
  };
}

async function findTeamMemberByEmail(db, email, role) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const escapedEmail = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const members = await db
    .collection("team")
    .find({
      $or: [
        { email: { $regex: `^${escapedEmail}$`, $options: "i" } },
        { emailAddress: { $regex: `^${escapedEmail}$`, $options: "i" } },
      ],
    })
    .toArray();

  return (
    members.find(
      (member) =>
        normalizeRole(member.role) === role &&
        isActiveAccount(member)
    ) || null
  );
}

// ==========================================
// PASSWORD VALIDATION
// ==========================================

async function verifyPassword(password, storedPassword) {
  if (
    typeof password !== "string" ||
    typeof storedPassword !== "string" ||
    !storedPassword
  ) {
    return false;
  }

  if (/^\$2[aby]\$\d{2}\$/.test(storedPassword)) {
    return bcrypt.compare(password, storedPassword);
  }

  return password === storedPassword;
}

// ==========================================
// AUTH OPTIONS
// ==========================================

export const authOptions = {
  providers: [
    // ======================================
    // GOOGLE LOGIN
    // ======================================

    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),

    // ======================================
    // CREDENTIALS LOGIN
    // ======================================

    CredentialsProvider({
      id: "credentials",
      name: "Email, ID and Password",

      credentials: {
        identifier: {
          label: "Email, Mobile, or ID",
          type: "text",
        },
        password: {
          label: "Password",
          type: "password",
        },
        role: {
          label: "Role",
          type: "text",
        },
        verificationToken: {
          label: "Verification Token",
          type: "text",
        },
      },

      async authorize(credentials) {
        try {
          const role = normalizeRole(credentials?.role);

          if (role !== "admin" && !LOGIN_ROLES.includes(role)) {
            return null;
          }

          const client = await clientPromise;
          const db = client.db(DATABASE_NAME);
          const now = new Date();

          // ==================================
          // OWNER LOGIN AFTER OTP VERIFICATION
          // ==================================

          if (credentials?.verificationToken) {
            if (role !== "owner") return null;

            const tokenHash = crypto
              .createHash("sha256")
              .update(credentials.verificationToken)
              .digest("hex");

            const ticketResult = await db
              .collection("otpLoginTokens")
              .findOneAndUpdate(
                {
                  tokenHash,
                  role: "owner",
                  expiresAt: { $gt: now },
                  consumedAt: null,
                },
                {
                  $set: {
                    consumedAt: now,
                  },
                },
                {
                  returnDocument: "after",
                }
              );

            const ticket = ticketResult?.value ?? ticketResult;

            if (!ticket?.email) return null;

            const owner = await db.collection("owners").findOne({
              email: normalizeEmail(ticket.email),
              isVerified: true,
            });

            return toOwnerUser(owner);
          }

          const identifier = String(
            credentials?.identifier || ""
          ).trim();

          const password = credentials?.password;

          if (!identifier || typeof password !== "string" || !password) {
            return null;
          }

          // ==================================
          // SUPER ADMIN LOGIN
          // ==================================

          if (role === "admin") {
            const email = normalizeEmail(identifier);

            const adminEmails = (
              process.env.ADMIN_EMAILS || ""
            )
              .split(",")
              .map(normalizeEmail)
              .filter(Boolean);

            const passwordHash = process.env.ADMIN_PASSWORD;

            if (
              !email ||
              !email.includes("@") ||
              !adminEmails.includes(email) ||
              !passwordHash
            ) {
              return null;
            }

            const validPassword = await verifyPassword(
              password,
              passwordHash
            );

            if (!validPassword) return null;

            return {
              id: `admin-${email}`,
              name: "Zeriy Super Admin",
              email,
              role: "admin",
              phone: "",
              isConfigured: true,
            };
          }

          // ==================================
          // OWNER LOGIN
          // ==================================

          if (role === "owner") {
            const conditions = identifier.includes("@")
              ? [{ email: normalizeEmail(identifier) }]
              : [
                  { mobile: identifier },
                  { phone: identifier },
                ];

            const owner = await db.collection("owners").findOne({
              $or: conditions,
            });

            if (!owner || !owner.password) return null;

            const validPassword = await bcrypt.compare(
              password,
              owner.password
            );

            if (!validPassword) return null;

            return toOwnerUser(owner);
          }

          // ==================================
          // STAFF AND DOCTOR LOGIN
          // ==================================

          const conditions = getTeamConditions(identifier);

          if (!conditions.length) return null;

          const candidates = await db
            .collection("team")
            .find({
              $or: conditions,
            })
            .limit(20)
            .toArray();

          const account =
            candidates.find(
              (member) =>
                normalizeRole(member.role) === role &&
                isActiveAccount(member)
            ) || null;

          if (!account) return null;

          const storedPassword =
            account.passwordHash || account.password;

          const validPassword = await verifyPassword(
            password,
            storedPassword
          );

          if (!validPassword) return null;

          return toTeamUser(account);
        } catch (error) {
          console.error("Credentials authorization error:", error);
          return null;
        }
      },
    }),
  ],

  session: {
    strategy: "jwt",
  },

  callbacks: {
    // ======================================
    // GOOGLE SIGN-IN
    // ======================================

    async signIn({ user, account }) {
      if (account?.provider !== "google") return true;
      if (!user.email) return false;

      try {
        const client = await clientPromise;
        const db = client.db(DATABASE_NAME);
        const email = normalizeEmail(user.email);
        const cookieStore = await cookies();

        const requestedRole = normalizeRole(
          cookieStore.get("zeriy_login_role")?.value
        );

        const now = new Date();

        // Clear role cookie after reading so future logins stay clean
        try {
          cookieStore.set("zeriy_login_role", "", {
            path: "/",
            maxAge: 0,
          });
        } catch {}

        // If cookie is missing/invalid, do not auto-create an owner account
        if (!LOGIN_ROLES.includes(requestedRole)) {
          return "/signin?error=RoleRequired";
        }

        // ==================================
        // GOOGLE STAFF / DOCTOR LOGIN ONLY
        // NEVER CREATE A NEW ACCOUNT
        // ==================================

        if (TEAM_ROLES.includes(requestedRole)) {
          const teamMember = await findTeamMemberByEmail(
            db,
            email,
            requestedRole
          );

          if (!teamMember) {
            return `/signin?error=${
              requestedRole === "doctor"
                ? "DoctorAccessDenied"
                : "StaffAccessDenied"
            }`;
          }

          const teamUser = toTeamUser(teamMember);

          if (!teamUser) {
            return `/signin?error=${
              requestedRole === "doctor"
                ? "DoctorAccessDenied"
                : "StaffAccessDenied"
            }`;
          }

          Object.assign(user, teamUser);

          return true;
        }

        // ==================================
        // GOOGLE OWNER LOGIN / SIGNUP
        // ==================================

        const owners = db.collection("owners");

        let owner = await owners.findOne({
          email,
          isVerified: true,
        });

        if (!owner) {
          const pendingOwner = await owners.findOne({
            email,
            isVerified: { $ne: true },
            expiresAt: { $gt: now },
          });

          if (pendingOwner) {
            return `/verify-otp?email=${encodeURIComponent(email)}`;
          }

          const result = await owners.insertOne({
            name: user.name || "",
            email,
            phone: "",
            image: user.image || "",
            password: null,
            provider: "google",
            isVerified: true,
            isConfigured: false,
            clinics: [],
            createdAt: now,
            updatedAt: now,
          });

          owner = {
            _id: result.insertedId,
            name: user.name || "",
            email,
            phone: "",
            isVerified: true,
            isConfigured: false,
          };
        } else {
          await owners.updateOne(
            { _id: owner._id },
            {
              $set: {
                name: user.name || owner.name || "",
                image: user.image || owner.image || "",
                updatedAt: now,
              },
            }
          );

          owner = {
            ...owner,
            name: user.name || owner.name || "",
            image: user.image || owner.image || "",
          };
        }

        const ownerUser = toOwnerUser(owner);

        if (!ownerUser) return false;

        Object.assign(user, ownerUser);

        return true;
      } catch (error) {
        console.error("Google sign-in error:", error);
        return false;
      }
    },

    // ======================================
    // JWT CALLBACK
    // ======================================

    async jwt({ token, user, trigger }) {
      // INITIAL LOGIN
      if (user) {
        token.id = user.id || user._id?.toString() || "";
        token.name = user.name || "";
        token.email = normalizeEmail(user.email);
        token.role = normalizeRole(user.role);
        token.phone = user.phone || user.mobile || "";
        token.isConfigured = user.isConfigured ?? false;
        token.accountSuspended = false;
      }

      // ====================================
      // CHECK OWNER, STAFF AND DOCTOR STATUS
      // EVERY TIME THE SESSION IS VALIDATED
      // ====================================

      const role = normalizeRole(token.role);

      if (["owner", "staff", "doctor"].includes(role)) {
        try {
          const userId = String(token.id || "");
          const collectionName = getRoleCollection(role);

          if (!ObjectId.isValid(userId) || !collectionName) {
            token.accountSuspended = true;
          } else {
            const client = await clientPromise;
            const db = client.db(DATABASE_NAME);

            const account = await db.collection(collectionName).findOne(
              { _id: new ObjectId(userId) },
              {
                projection: {
                  isActive: 1,
                  status: 1,
                  isVerified: 1,
                },
              }
            );

            const active =
              role === "owner"
                ? isOwnerActive(account)
                : isActiveAccount(account);

            token.accountSuspended = !active;
          }
        } catch (error) {
          console.error("Account session validation error:", error);
          token.accountSuspended = true;
        }
      }

      // ====================================
      // REFRESH NOTIFICATION STATUS
      // ON LOGIN OR SESSION UPDATE
      // ====================================

      if (user || trigger === "update") {
        const notificationStatus = await getNotificationStatus(
          token.id,
          token.role,
          token.email
        );

        token.webPushEnabled = notificationStatus.webPushEnabled;
        token.expoPushEnabled = notificationStatus.expoPushEnabled;
      }

      return token;
    },

    // ======================================
    // SESSION CALLBACK
    // ======================================

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id || "";
        session.user.name = token.name || "";
        session.user.email = token.email || "";
        session.user.role = token.role || "";
        session.user.phone = token.phone || "";
        session.user.isConfigured = token.isConfigured ?? false;

        session.user.accountSuspended =
          token.accountSuspended === true;

        session.user.webPushEnabled =
          token.webPushEnabled === true;

        session.user.expoPushEnabled =
          token.expoPushEnabled === true;
      }

      return session;
    },

    // ======================================
    // REDIRECT
    // ======================================

    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) {
        return `${baseUrl}${url}`;
      }

      try {
        if (new URL(url).origin === new URL(baseUrl).origin) {
          return url;
        }
      } catch {}

      return baseUrl;
    },
  },

  pages: {
    signIn: "/signin",
  },

  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };