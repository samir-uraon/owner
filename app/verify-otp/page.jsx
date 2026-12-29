
"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import Image from "next/image";

import {
  ArrowLeft,
  CheckCircle2,
  LoaderCircle,
  Mail,
  Phone,
  RefreshCw,
} from "lucide-react";

import { toast } from "react-toastify";

function VerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ==========================================
  // REGISTRATION DATA
  // ==========================================

  const [registration, setRegistration] = useState(null);
  const [registrationLoaded, setRegistrationLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("zeriy_registration");

      if (saved) {
        const parsed = JSON.parse(saved);

        if (parsed && typeof parsed === "object") {
          setRegistration(parsed);
        }
      }
    } catch (error) {
      console.error("Registration data error:", error);
    } finally {
      setRegistrationLoaded(true);
    }
  }, []);

  // ==========================================
  // EMAIL / MOBILE / DELIVERY METHOD
  // ==========================================

  const email = String(
    registration?.email || searchParams.get("email") || ""
  )
    .trim()
    .toLowerCase();

  const mobile = String(
    registration?.mobile ||
      registration?.phone ||
      searchParams.get("mobile") ||
      ""
  ).replace(/\D/g, "");

  const deliveryMethod =
    registration?.deliveryMethod ||
    searchParams.get("method") ||
    searchParams.get("deliveryMethod") ||
    "email";

  const isValidMethod = ["sms", "email"].includes(deliveryMethod);
  const isSms = deliveryMethod === "sms";

  const verificationTarget = isSms ? mobile : email;

  // ==========================================
  // STATES
  // ==========================================

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const [resendSeconds, setResendSeconds] = useState(30);

  const [resendDeadline, setResendDeadline] = useState(
    () => Date.now() + 30000
  );

  const inputRefs = useRef([]);

  // ==========================================
  // DESTINATION VALIDATION
  // ==========================================

  const validateDestination = useCallback(() => {
    if (!isValidMethod) {
      toast.error("Invalid OTP verification method.");
      return false;
    }

    if (isSms) {
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        toast.error("Invalid registration mobile number.");
        return false;
      }
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        toast.error("Invalid registration email address.");
        return false;
      }
    }

    return true;
  }, [isValidMethod, isSms, mobile, email]);

  // ==========================================
  // COUNTDOWN
  // ==========================================

  useEffect(() => {
    let timerId;

    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((resendDeadline - Date.now()) / 1000)
      );

      setResendSeconds(remaining);

      if (remaining > 0) {
        timerId = setTimeout(tick, 250);
      }
    };

    tick();

    return () => clearTimeout(timerId);
  }, [resendDeadline]);

  // ==========================================
  // OTP INPUT
  // ==========================================

  const handleOtpChange = (value, index) => {
    const digits = value.replace(/\D/g, "");

    if (digits.length > 1) {
      const pasted = digits.slice(0, 6).split("");
      const nextOtp = ["", "", "", "", "", ""];

      pasted.forEach((digit, i) => {
        nextOtp[i] = digit;
      });

      setOtp(nextOtp);

      inputRefs.current[Math.min(pasted.length, 5)]?.focus();

      return;
    }

    const updated = [...otp];

    updated[index] = digits.slice(-1);

    setOtp(updated);

    if (digits && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // ==========================================
  // KEYBOARD
  // ==========================================

  const handleKeyDown = (event, index) => {
    if (
      event.key === "Backspace" &&
      !otp[index] &&
      index > 0
    ) {
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowRight" && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // ==========================================
  // PASTE
  // ==========================================

  const handlePaste = (event) => {
    event.preventDefault();

    const pasted = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!pasted) return;

    const updated = ["", "", "", "", "", ""];

    pasted.split("").forEach((digit, index) => {
      updated[index] = digit;
    });

    setOtp(updated);

    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  // ==========================================
  // VERIFY OTP + AUTOMATIC LOGIN
  // ==========================================

  const handleVerify = async (event) => {
    event.preventDefault();

    if (loading) return;
    if (!validateDestination()) return;

    const code = otp.join("");

    if (!/^\d{6}$/.test(code)) {
      toast.error("Please enter the complete 6-digit OTP.");
      return;
    }

    setLoading(true);

    try {
      // STEP 1: VERIFY OTP

      const response = await fetch("/api/owner/verify-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          mobile,
          otp: code,
          deliveryMethod,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "OTP verification failed."
        );
      }

      // STEP 2: CHECK VERIFICATION TOKEN

      if (!data.verificationToken) {
        throw new Error(
          "OTP verified, but automatic login token was not generated. Please sign in manually."
        );
      }

      // STEP 3: NEXTAUTH AUTOMATIC LOGIN

      const loginResult = await signIn("credentials", {
        role: "owner",
        identifier: email,
        verificationToken: data.verificationToken,
        redirect: false,
        callbackUrl: "/owner/dashboard",
      });

      if (
        !loginResult ||
        loginResult.error ||
        !loginResult.ok
      ) {
        throw new Error(
          loginResult?.error ||
            "Automatic login failed. Please sign in manually."
        );
      }

      // STEP 4: CLEAR REGISTRATION DATA

      sessionStorage.removeItem("zeriy_registration");

      toast.success(
        "Account verified successfully!"
      );

      // STEP 5: REDIRECT TO OWNER DASHBOARD

      router.replace("/owner/dashboard");
    } catch (error) {
      console.error("OTP verification/login error:", error);

      toast.error(
        error.message || "Unable to verify OTP."
      );
    } finally {
      setLoading(false);
    }
  };
// ==========================================
// RESEND OTP
// ==========================================

const handleResend = useCallback(async () => {
  if (loading || resending || resendSeconds > 0) {
    return;
  }

  if (!validateDestination()) return;

  setResending(true);

  try {
    const response = await fetch(
      "/api/owner/resend-register-otp",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          mobile: mobile.replace(/\D/g, ""),
          deliveryMethod,
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      // Handle server-side cooldown
      if (response.status === 429) {
        setResendDeadline(
          Date.now() + (data.resendAfter || 30) * 1000
        );
      }

      throw new Error(
        data.error ||
          data.message ||
          "Could not resend OTP."
      );
    }

    // Clear previous OTP
    setOtp(["", "", "", "", "", ""]);

    // Start cooldown from server response
    const cooldown = data.resendAfter || 30;

    setResendDeadline(Date.now() + cooldown * 1000);

    // Success notification
    toast.success(
      data.message ||
        (deliveryMethod === "sms"
          ? "A new OTP has been sent to your mobile."
          : "A new OTP has been sent to your email.")
    );

    // Focus first OTP input
    inputRefs.current[0]?.focus();

  } catch (error) {
    console.error("Resend OTP error:", error);

    toast.error(
      error.message || "Unable to resend OTP."
    );
  } finally {
    setResending(false);
  }
}, [
  email,
  mobile,
  deliveryMethod,
  resendSeconds,
  resending,
  loading,
  validateDestination,
]);

  // ==========================================
  // COUNTDOWN TEXT
  // ==========================================

  const formattedTime = `00:${String(
    resendSeconds
  ).padStart(2, "0")}`;

  // ==========================================
  // LOADING
  // ==========================================

  if (!registrationLoaded) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoaderCircle
          size={32}
          className="animate-spin text-indigo-600"
        />
      </main>
    );
  }

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-10">

      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-indigo-200/40 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-violet-200/40 blur-3xl" />

      {/* BACK */}

      <button
        type="button"
        onClick={() => router.back()}
        disabled={loading}
        className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:opacity-50 sm:left-8 sm:top-8"
      >
        <ArrowLeft size={17} />
        Back
      </button>

      {/* CARD */}

      <section className="relative w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-indigo-950/5 sm:p-9">

        {/* LOGO */}

        <div className="mb-6 flex justify-center">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
            <Image
              src="/logo.png"
              alt="Zeriy"
              width={40}
              height={40}
              priority
              className="h-12 w-12 rounded-2xl object-contain"
            />
          </div>
        </div>

        {/* TITLE */}

        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {isSms ? "Verify your mobile" : "Verify your email"}
          </h1>

          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">
            {isSms
              ? "Enter the 6-digit verification code sent to your mobile number."
              : "Enter the 6-digit verification code sent to your email address."}
          </p>
        </div>

        {/* DESTINATION */}

        <div className="mt-6 flex items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
            {isSms ? <Phone size={19} /> : <Mail size={19} />}
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {isSms
                ? "Verification mobile number"
                : "Verification email"}
            </p>

            <p className="break-all text-sm font-semibold text-slate-800">
              {verificationTarget || "Destination unavailable"}
            </p>
          </div>

        </div>

        {/* OTP FORM */}

        <form onSubmit={handleVerify} className="mt-8">

          <label className="mb-3 block text-center text-sm font-semibold text-slate-700">
            Enter verification code
          </label>

          <div
            className="flex justify-center gap-2 sm:gap-3"
            onPaste={handlePaste}
          >
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputRefs.current[index] = element;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={
                  index === 0 ? "one-time-code" : "off"
                }
                aria-label={`OTP digit ${index + 1}`}
                maxLength={1}
                value={digit}
                disabled={loading}
                onChange={(event) =>
                  handleOtpChange(event.target.value, index)
                }
                onKeyDown={(event) =>
                  handleKeyDown(event, index)
                }
                className="h-12 w-10 rounded-xl border border-slate-200 bg-slate-50 text-center text-lg font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100 disabled:opacity-60 sm:h-14 sm:w-12 sm:text-xl"
              />
            ))}
          </div>

          {/* VERIFY */}

          <button
            type="submit"
            disabled={
              loading ||
              otp.join("").length !== 6 ||
              !isValidMethod ||
              (isSms
                ? !/^[6-9]\d{9}$/.test(mobile)
                : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
            }
            className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle
                  size={18}
                  className="animate-spin"
                />
                Verifying and logging in...
              </>
            ) : (
              <>
                <CheckCircle2 size={18} />
                {isSms
                  ? "Verify mobile number"
                  : "Verify email"}
              </>
            )}
          </button>

        </form>

        {/* RESEND */}

        <div className="mt-6 text-center">

          <p className="text-sm text-slate-500">
            Didn't receive the code?
          </p>

          <button
            type="button"
            onClick={handleResend}
            disabled={
              !isValidMethod ||
              (isSms
                ? !/^[6-9]\d{9}$/.test(mobile)
                : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) ||
              resendSeconds > 0 ||
              resending ||
              loading
            }
            className="mt-3 inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-indigo-600 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
          >
            {resending ? (
              <>
                <LoaderCircle
                  size={16}
                  className="animate-spin"
                />
                Sending new code...
              </>
            ) : resendSeconds > 0 ? (
              <>
                <RefreshCw size={15} />
                Resend code in {formattedTime}
              </>
            ) : (
              <>
                <RefreshCw size={15} />
                Resend verification code
              </>
            )}
          </button>

        </div>

        {/* FOOTER */}

        <p className="mt-7 text-center text-xs leading-5 text-slate-400">
          Keep your verification code private. Never share it with anyone.
        </p>

      </section>
    </main>
  );
}

// ==========================================
// PAGE EXPORT
// ==========================================

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <LoaderCircle
            size={32}
            className="animate-spin text-indigo-600"
          />
        </main>
      }
    >
      <VerifyOtpContent />
    </Suspense>
  );
}
