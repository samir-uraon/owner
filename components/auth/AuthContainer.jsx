"use client";

import React, { useEffect, useState } from "react";
import { signIn, getSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import ForgotPasswordModal from "./ForgotPasswordModal";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  UserRound,
  Phone,
  Store,
  Stethoscope,
} from "lucide-react";
import { toast } from "react-hot-toast";
import GoogleAuthButton from "./GoogleAuthButton";
import Image from "next/image";

export default function AuthContainer({
  mode = "login",
  initialTab = "owner",
  onLoginSuccess,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isRegister = mode === "register";

  // Registration is always owner-only.
  const [activeTab, setActiveTab] = useState(
    isRegister ? "owner" : initialTab
  );

  const [loading, setLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [isForgotPasswordOpen, setIsForgotPasswordOpen] =
    useState(false);

  const isStaff = !isRegister && activeTab === "staff";
  const isDoctor = !isRegister && activeTab === "doctor";

  const getDashboard = (role) => {
    if (role === "staff") return "/staff/dashboard";
    if (role === "doctor") return "/doctor/dashboard";
    return "/owner/dashboard";
  };

  // Handle Google login rejection redirects
useEffect(() => {
  if (isRegister) return;

  const error = searchParams.get("error");

  if (!error) return;

  if (error === "DoctorAccessDenied") {
    setActiveTab("doctor");
    toast.error(
      "This Google email is not registered as an active Doctor account.",
      { id: "google-auth-error" }
    );
  } else if (error === "StaffAccessDenied") {
    setActiveTab("staff");
    toast.error(
      "This Google email is not registered as an active Staff account.",
      { id: "google-auth-error" }
    );
  } else if (error === "RoleRequired") {
    toast.error(
      "Please select your role and try signing in again.",
      { id: "google-auth-error" }
    );
  }

  // Remove the error parameter so it cannot trigger again.
  router.replace("/signin", { scroll: false });
}, [searchParams, isRegister, router]);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  // ----------------------------------
  // GOOGLE SIGN IN (OWNER, DOCTOR, STAFF)
  // Doctor/Staff only log in if already registered (no signup)
  // ----------------------------------
const handleGoogleSignIn = async () => {
  if (loading || isRegister) return;

  const role = activeTab;
  setLoading(true);

  try {
    document.cookie = [
      `zeriy_login_role=${role}`,
      "Path=/",
      "Max-Age=600",
      "SameSite=Lax",
      ...(window.location.protocol === "https:" ? ["Secure"] : []),
    ].join("; ");

    await signIn("google", {
      callbackUrl: getDashboard(role),
      redirect: true,
    });
  } catch (error) {
    console.error("Google sign-in error:", error);
    toast.error("Unable to continue with Google. Please try again.");
    setLoading(false);
  }
};

  // ----------------------------------
  // MANUAL LOGIN
  // ----------------------------------
  const handleManualLogin = async (event) => {
    event.preventDefault();

    if (loading) return;

    if (!identifier.trim() || !password) {
      toast.error("Please enter your ID/email/mobile and password.");
      return;
    }

    setLoading(true);

    try {
      const role = activeTab;
      const destination = getDashboard(role);

      const result = await signIn("credentials", {
        identifier: identifier.trim(),
        password,
        role,
        redirect: false,
        callbackUrl: destination,
      });

      if (result?.error || !result?.ok) {
        toast.error("Invalid ID/email, password, or account access.");
        return;
      }

      const session = await getSession();
      const user = session?.user;

      if (!user || user.role !== role) {
        throw new Error("Unable to establish your login session.");
      }

      toast.success("Login successful.");

      setIdentifier("");
      setPassword("");
      setShowPassword(false);

      if (onLoginSuccess) {
        onLoginSuccess(user);
      } else {
        router.replace(result.url || destination);
        router.refresh();
      }
    } catch (error) {
      console.error("Login error:", error);
      toast.error(error.message || "Unable to log in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------
  // OWNER REGISTRATION ONLY
  // ----------------------------------
  const handleRegister = async (event) => {
    event.preventDefault();

    if (loading) return;

    if (
      !name.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !password ||
      !confirmPassword
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();

    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      toast.error("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (password.length < 8) {
      toast.error("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/owner/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: name.trim(),
          email: normalizedEmail,
          mobile: normalizedPhone,
          password,
          confirmPassword,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || result.message || "Registration failed."
        );
      }

      sessionStorage.setItem(
        "zeriy_registration",
        JSON.stringify({
          name: name.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
        })
      );

      toast.success(
        result.message || "Account created. Please verify your email."
      );

      router.push(
        `/verify-otp?email=${encodeURIComponent(normalizedEmail)}`
      );
    } catch (error) {
      console.error("Registration error:", error);
      toast.error(error.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10";

  return (
    <div className="mx-auto my-5 w-full max-w-md px-4 sm:my-10 sm:px-0">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-200/50 sm:rounded-3xl sm:p-8">

        {/* BACK BUTTON */}
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="mb-5 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
        >
          <ArrowLeft size={20} />
        </button>

        {/* HEADER */}
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-600/20">
            <Image
              src="/logo.png"
              alt="Zeriy Logo"
              width={52}
              height={52}
              className="h-full w-full object-contain"
              priority
            />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            {isRegister ? "Create Owner Account" : "Welcome Back"}
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            {isRegister
              ? "Register your business with Zeriy."
              : "Sign in to continue to your account."}
          </p>
        </div>

        {/* LOGIN ROLE TABS */}
        {!isRegister && (
          <div className="mb-6 grid grid-cols-3 gap-2 rounded-xl bg-gray-100 p-1">
            {[
              { id: "owner", label: "Owner", icon: Store },
              { id: "doctor", label: "Doctor", icon: Stethoscope },
              { id: "staff", label: "Staff", icon: UserRound },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setIdentifier("");
                  setPassword("");
                  setShowPassword(false);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-xs font-semibold transition sm:text-sm ${
                  activeTab === id
                    ? "bg-white text-indigo-600 shadow-sm"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        )}

        {/* GOOGLE LOGIN - OWNER, DOCTOR, STAFF */}
        {!isRegister && (
          <>
            <GoogleAuthButton onGoogleClick={handleGoogleSignIn} />

            {(isDoctor || isStaff) && (
              <p className="mt-2 text-center text-xs text-gray-500">
                Sign in with your already registered {isDoctor ? "doctor" : "staff"} Google email.
              </p>
            )}

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-200" />
              <span className="text-xs text-gray-400">
                {isDoctor || isStaff
                  ? "OR CONTINUE WITH ID / EMAIL"
                  : "OR CONTINUE WITH EMAIL"}
              </span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>
          </>
        )}

        {/* LOGIN FORM */}
        {!isRegister && (
          <form onSubmit={handleManualLogin} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                {isDoctor || isStaff
                  ? "Email, Mobile Number, or ID"
                  : "Email or Mobile Number"}
              </label>

              <div className="relative">
                <Mail
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    isDoctor || isStaff
                      ? "Enter email, mobile number, or ID"
                      : "Enter email or mobile number"
                  }
                  autoComplete="username"
                  className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Password
              </label>

              <div className="relative">
                <LockKeyhole
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-12 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsForgotPasswordOpen(true)}
                className="-mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle size={19} className="animate-spin" />
              ) : (
                <>
                  Sign In
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}

        {/* OWNER REGISTRATION FORM */}
        {isRegister && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Full Name
              </label>

              <div className="relative">
                <UserRound
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Email Address
              </label>

              <div className="relative">
                <Mail
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  autoComplete="email"
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Mobile Number
              </label>

              <div className="relative">
                <Phone
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your 10-digit mobile number"
                  autoComplete="tel"
                  maxLength={10}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Password
              </label>

              <div className="relative">
                <LockKeyhole
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Confirm Password
              </label>

              <div className="relative">
                <LockKeyhole
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  aria-label="Toggle confirm password visibility"
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle size={19} className="animate-spin" />
              ) : (
                <>
                  Create Owner Account
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="text-center text-xs leading-relaxed text-gray-500">
              By creating an account, you agree to Zeriy's terms and privacy
              policy.
            </p>
          </form>
        )}

        {/* FOOTER */}
        <div className="mt-6 border-t border-gray-100 pt-5 text-center">
          {isRegister ? (
            <p className="text-sm text-gray-600">
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => router.push("/signin")}
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Sign in
              </button>
            </p>
          ) : (
            <p className="text-sm text-gray-600">
              Want to create a business account?{" "}
              <button
                type="button"
                onClick={() => router.push("/register")}
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Register as Owner
              </button>
            </p>
          )}
        </div>
      </div>

      {/* FORGOT PASSWORD MODAL */}
      {isForgotPasswordOpen && (
  <ForgotPasswordModal
    isOpen={isForgotPasswordOpen}
    onClose={() => setIsForgotPasswordOpen(false)}
    defaultIdentifier={identifier}
    accountType={activeTab}
  />
)}
    </div>
  );
}