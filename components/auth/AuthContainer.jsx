
"use client";

import React, { Suspense, useEffect, useState } from "react";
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
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";

import { toast } from "react-hot-toast";
import GoogleAuthButton from "./GoogleAuthButton";
import Image from "next/image";

// ==========================================
// AUTH CONTENT
// ==========================================

function AuthContent({
  mode = "login",
  initialTab = "owner",
  onLoginSuccess,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isRegister = mode === "register";

  const [activeTab, setActiveTab] = useState(
    isRegister ? "owner" : initialTab
  );

  const [loading, setLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Registration steps
  const [showOtpSelection, setShowOtpSelection] = useState(false);
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);

  // OTP delivery method
  const [deliveryMethod, setDeliveryMethod] = useState("email");

  const [isForgotPasswordOpen, setIsForgotPasswordOpen] =
    useState(false);

  const isStaff = !isRegister && activeTab === "staff";
  const isDoctor = !isRegister && activeTab === "doctor";

  // ==========================================
  // DASHBOARD ROUTING
  // ==========================================

  const getDashboard = (role) => {
    if (role === "staff") return "/staff/dashboard";
    if (role === "doctor") return "/doctor/dashboard";

    return "/owner/dashboard";
  };

  // ==========================================
  // GOOGLE LOGIN ERROR HANDLING
  // ==========================================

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

    router.replace("/signin", { scroll: false });
  }, [searchParams, isRegister, router]);

  // ==========================================
  // BACK BUTTON
  // ==========================================

  const handleBack = () => {
    if (isRegister && showOtpSelection) {
      setShowOtpSelection(false);
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.history.length > 1
    ) {
      router.back();
    } else {
      router.push("/");
    }
  };

  // ==========================================
  // GOOGLE SIGN IN
  // ==========================================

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
        ...(window.location.protocol === "https:"
          ? ["Secure"]
          : []),
      ].join("; ");

      await signIn("google", {
        callbackUrl: getDashboard(role),
        redirect: true,
      });
    } catch (error) {
      console.error("Google sign-in error:", error);

      toast.error(
        "Unable to continue with Google. Please try again."
      );

      setLoading(false);
    }
  };

  // ==========================================
  // MANUAL LOGIN
  // ==========================================

  const handleManualLogin = async (event) => {
    event.preventDefault();

    if (loading) return;

    if (!identifier.trim() || !password) {
      toast.error(
        "Please enter your ID/email/mobile and password."
      );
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
        toast.error(
          "Invalid ID/email, password, or account access."
        );
        return;
      }

      const session = await getSession();
      const user = session?.user;

      if (!user || user.role !== role) {
        throw new Error(
          "Unable to establish your login session."
        );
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

      toast.error(
        error.message ||
          "Unable to log in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // REGISTRATION STEP 1
  // VALIDATE DETAILS AND CHECK AVAILABILITY
  // ==========================================

  const handleRegister = async (event) => {
    event.preventDefault();

    if (loading) return;

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.replace(/\D/g, "");

    if (
      !normalizedName ||
      !normalizedEmail ||
      !normalizedPhone ||
      !password ||
      !confirmPassword
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }

    if (normalizedName.length < 2) {
      toast.error("Please enter a valid full name.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      toast.error(
        "Please enter a valid 10-digit Indian mobile number."
      );
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)
    ) {
      toast.error("Please enter a valid email address.");
      return;
    }

    if (password.length < 8 || password.length > 72) {
      toast.error(
        "Password must contain between 8 and 72 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    if (!agreedToPolicies) {
      toast.error(
        "Please accept the Terms & Conditions and Privacy Policy."
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        "/api/owner/check-availability",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: normalizedEmail,
            mobile: normalizedPhone,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            "Unable to check account availability."
        );
      }

      if (result.emailExists) {
        toast.error(
          "This email address is already registered."
        );
        return;
      }

      if (result.phoneExists) {
        toast.error(
          "This mobile number is already registered."
        );
        return;
      }

      setName(normalizedName);
      setEmail(normalizedEmail);
      setPhone(normalizedPhone);

      setShowOtpSelection(true);
    } catch (error) {
      console.error("Availability check error:", error);

      toast.error(
        error.message ||
          "Unable to check details. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // REGISTRATION STEP 2
  // SEND OTP USING SELECTED METHOD
  // ==========================================

  const handleSendOtp = async () => {
    if (loading) return;

    if (!["sms", "email"].includes(deliveryMethod)) {
      toast.error(
        "Please select an OTP verification method."
      );
      return;
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.replace(/\D/g, "");

    if (
      !normalizedName ||
      !normalizedEmail ||
      !normalizedPhone ||
      !password ||
      !confirmPassword
    ) {
      toast.error(
        "Registration details are incomplete."
      );
      return;
    }

    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      toast.error(
        "Please enter a valid 10-digit mobile number."
      );
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)
    ) {
      toast.error("Please enter a valid email address.");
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
          fullName: normalizedName,
          email: normalizedEmail,
          mobile: normalizedPhone,
          password,
          confirmPassword,

          // The API must send OTP ONLY through this method.
          deliveryMethod,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            result.message ||
            "Unable to send OTP."
        );
      }

      // Save registration details for VerifyOtpPage.
      sessionStorage.setItem(
        "zeriy_registration",
        JSON.stringify({
          fullName: normalizedName,
          email: normalizedEmail,
          mobile: normalizedPhone,
          deliveryMethod,
        })
      );

      if (deliveryMethod === "sms") {
        toast.success(
          "OTP sent successfully to your mobile number."
        );

        router.push(
          `/verify-otp?method=sms&mobile=${encodeURIComponent(
            normalizedPhone
          )}`
        );
      } else {
        toast.success(
          "OTP sent successfully to your email address."
        );

        router.push(
          `/verify-otp?method=email&email=${encodeURIComponent(
            normalizedEmail
          )}`
        );
      }
    } catch (error) {
      console.error("Registration error:", error);

      toast.error(
        error.message ||
          "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // INPUT STYLES
  // ==========================================

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10";

  // ==========================================
  // UI
  // ==========================================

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
            {isRegister
              ? showOtpSelection
                ? "Verify Your Account"
                : "Create Owner Account"
              : "Welcome Back"}
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            {isRegister
              ? showOtpSelection
                ? "Choose where you want to receive your OTP."
                : "Register your business with Zeriy."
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

        {/* GOOGLE LOGIN */}

        {!isRegister && (
          <>
            <GoogleAuthButton
              onGoogleClick={handleGoogleSignIn}
            />

            {(isDoctor || isStaff) && (
              <p className="mt-2 text-center text-xs text-gray-500">
                Sign in with your already registered{" "}
                {isDoctor ? "doctor" : "staff"} Google email.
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
          <form
            onSubmit={handleManualLogin}
            className="space-y-5"
          >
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
                  onChange={(e) =>
                    setIdentifier(e.target.value)
                  }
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
                  onChange={(e) =>
                    setPassword(e.target.value)
                  }
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-12 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  setIsForgotPasswordOpen(true)
                }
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
                <>
                  <LoaderCircle
                    size={19}
                    className="animate-spin"
                  />
                  Checking Details...
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}

        {/* REGISTRATION STEP 1 */}

        {isRegister && !showOtpSelection && (
          <form
            onSubmit={handleRegister}
            className="space-y-4"
          >
            {/* FULL NAME */}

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

            {/* EMAIL */}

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

            {/* MOBILE NUMBER */}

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
                  onChange={(e) =>
                    setPhone(
                      e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 10)
                    )
                  }
                  placeholder="Enter your 10-digit mobile number"
                  autoComplete="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            {/* PASSWORD */}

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
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>

            {/* CONFIRM PASSWORD */}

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
                  type={
                    showConfirmPassword ? "text" : "password"
                  }
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value)
                  }
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(
                      !showConfirmPassword
                    )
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

            {/* POLICY AGREEMENT */}

            <div className="mt-6">
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={agreedToPolicies}
                  onChange={(e) =>
                    setAgreedToPolicies(e.target.checked)
                  }
                  className="h-4 w-4 cursor-pointer accent-violet-600"
                />

                <span className="text-xs text-gray-700">
                  I agree to Zeriy's{" "}
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-violet-600 hover:underline"
                  >
                    Terms & Conditions
                  </a>{" "}
                  and{" "}
                  <a
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-violet-600 hover:underline"
                  >
                    Privacy Policy
                  </a>.
                </span>
              </label>
            </div>

            {/* CONTINUE BUTTON */}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <LoaderCircle
                    size={19}
                    className="animate-spin"
                  />
                  Checking Details...
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}

        {/* REGISTRATION STEP 2 - OTP SELECTION */}

        {isRegister && showOtpSelection && (
          <div className="space-y-5">

            {/* SUCCESS INDICATOR */}

            <div className="flex flex-col items-center rounded-2xl bg-indigo-50 p-5 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm">
                <ShieldCheck size={30} />
              </div>

              <h2 className="font-bold text-gray-900">
                Registration Details Completed
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                Select your preferred OTP verification method.
              </p>
            </div>

            {/* EMAIL INFORMATION */}

            <div className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-center gap-3">
                <Mail
                  size={19}
                  className="shrink-0 text-indigo-600"
                />

                <div className="min-w-0">
                  <p className="text-xs text-gray-500">
                    Registered Email
                  </p>

                  <p className="truncate text-sm font-semibold text-gray-800">
                    {email}
                  </p>
                </div>
              </div>
            </div>

            {/* MOBILE INFORMATION */}

            <div className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-center gap-3">
                <Phone
                  size={19}
                  className="shrink-0 text-indigo-600"
                />

                <div className="min-w-0">
                  <p className="text-xs text-gray-500">
                    Registered Mobile
                  </p>

                  <p className="text-sm font-semibold text-gray-800">
                    +91 {phone}
                  </p>
                </div>
              </div>
            </div>

            {/* OTP METHOD */}

            <div>
              <label className="mb-3 block text-sm font-semibold text-gray-700">
                Where should we send your OTP?
              </label>

              <div className="grid grid-cols-2 gap-3">

                {/* SMS OPTION */}

                <button
                  type="button"
                  onClick={() => setDeliveryMethod("sms")}
                  aria-pressed={deliveryMethod === "sms"}
                  className={`relative rounded-xl border p-4 text-center transition ${
                    deliveryMethod === "sms"
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/10"
                      : "border-gray-200 bg-white text-gray-600 hover:border-indigo-200 hover:bg-gray-50"
                  }`}
                >
                  {deliveryMethod === "sms" && (
                    <CheckCircle2
                      size={17}
                      className="absolute right-2 top-2 text-indigo-600"
                    />
                  )}

                  <Phone size={24} className="mx-auto mb-2" />

                  <span className="block text-sm font-bold">
                    SMS OTP
                  </span>

                  <span className="mt-1 block text-xs">
                    Mobile number
                  </span>
                </button>

                {/* EMAIL OPTION */}

                <button
                  type="button"
                  onClick={() => setDeliveryMethod("email")}
                  aria-pressed={deliveryMethod === "email"}
                  className={`relative rounded-xl border p-4 text-center transition ${
                    deliveryMethod === "email"
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/10"
                      : "border-gray-200 bg-white text-gray-600 hover:border-indigo-200 hover:bg-gray-50"
                  }`}
                >
                  {deliveryMethod === "email" && (
                    <CheckCircle2
                      size={17}
                      className="absolute right-2 top-2 text-indigo-600"
                    />
                  )}

                  <Mail size={24} className="mx-auto mb-2" />

                  <span className="block text-sm font-bold">
                    Email OTP
                  </span>

                  <span className="mt-1 block text-xs">
                    Email address
                  </span>
                </button>
              </div>

              {/* SELECTED METHOD MESSAGE */}

              <p className="mt-3 rounded-lg  p-2  text-xs leading-relaxed text-gray-500">
                {deliveryMethod === "sms"
                  ? `Your verification code will be sent only by SMS to +91 ${phone}.`
                  : `Your verification code will be sent only by email to ${email}.`}
              </p>
            </div>

            {/* SEND OTP BUTTON */}

            <button
              type="button"
              onClick={handleSendOtp}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <LoaderCircle
                    size={19}
                    className="animate-spin"
                  />
                  Sending OTP...
                </>
              ) : (
                <>
                  Send {deliveryMethod === "sms" ? "SMS" : "Email"} OTP
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            {/* BACK BUTTON */}

            <button
              type="button"
              disabled={loading}
              onClick={() => setShowOtpSelection(false)}
              className="w-full rounded-xl border border-gray-200 py-3 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2">
                <ArrowLeft size={16} />
                Back to Registration
              </span>
            </button>
          </div>
        )}

        {/* FOOTER */}

        {!showOtpSelection && (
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
        )}
      </div>

      {/* FORGOT PASSWORD MODAL */}

      {isForgotPasswordOpen && (
        <ForgotPasswordModal
          isOpen={isForgotPasswordOpen}
          onClose={() =>
            setIsForgotPasswordOpen(false)
          }
          defaultIdentifier={identifier}
          accountType={activeTab}
        />
      )}
    </div>
  );
}

// ==========================================
// AUTH CONTAINER - SUSPENSE WRAPPER
// ==========================================

export default function AuthContainer(props) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto my-10 flex min-h-[400px] w-full max-w-md items-center justify-center px-4">
          <div className="flex flex-col items-center gap-3">
            <LoaderCircle
              size={28}
              className="animate-spin text-indigo-600"
            />

            <p className="text-sm font-medium text-gray-500">
              Loading authentication...
            </p>
          </div>
        </div>
      }
    >
      <AuthContent {...props} />
    </Suspense>
  );
}
