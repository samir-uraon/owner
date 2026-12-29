"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  UserRound,
  Mail,
  Phone,
  Save,
  X,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Plus,
  Trash2,
  Star,
  Landmark,
  Wallet,
  Eye,
  EyeOff,
  RefreshCw,
  Bell,
  BellOff,
} from "lucide-react";
import { toast } from "react-hot-toast";

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const PROFILE_CACHE_TTL = 30 * 1000;

const ownerProfileCache = new Map();

const EMPTY_FORM = {
  name: "",
  email: "",
  phone: "",
};

const EMPTY_BANK = {
  accountHolderName: "",
  accountNumber: "",
  confirmAccountNumber: "",
  ifscCode: "",
  bankName: "",
  branchName: "",
  accountType: "savings",
};

const EMPTY_UPI = {
  upiId: "",
  displayName: "",
};

// ============================================
// NOTIFICATION HELPERS (FROM EnableNotifications)
// ============================================

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);

  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function arrayBufferToBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return window
    .btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function isIOSDevice() {
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function getBrowserSupport() {
  if (!window.isSecureContext) {
    return "Notifications require HTTPS or localhost.";
  }

  if (!("Notification" in window)) {
    return "This browser does not support notifications.";
  }

  if (!("serviceWorker" in navigator)) {
    return "Service workers are not supported.";
  }

  if (!("PushManager" in window)) {
    return "Web Push is not supported in this browser.";
  }

  if (isIOSDevice() && !isInstalledApp()) {
    return "Add Zeriy to your Home Screen and open it from there.";
  }

  return null;
}

function requestNativePushToken() {
  return new Promise((resolve, reject) => {
    if (!window.ReactNativeWebView?.postMessage) {
      reject(new Error("Native app bridge is unavailable."));
      return;
    }

    const timeout = setTimeout(() => {
      window.removeEventListener("ZERIY_PUSH_TOKEN", handleToken);
      reject(new Error("Mobile notification registration timed out."));
    }, 30000);

    function handleToken(event) {
      clearTimeout(timeout);
      window.removeEventListener("ZERIY_PUSH_TOKEN", handleToken);
      resolve(event.detail);
    }

    window.addEventListener("ZERIY_PUSH_TOKEN", handleToken);
    window.ReactNativeWebView.postMessage("ZERIY_REGISTER_PUSH");
  });
}

// ============================================
// PROFILE CACHE HELPERS
// ============================================

function getProfileCacheKey(session) {
  const userId = session?.user?.id || session?.user?.email;
  return userId ? `owner-profile:${userId}` : null;
}

async function getCachedProfile(cacheKey, fetcher) {
  const existing = ownerProfileCache.get(cacheKey);

  if (
    existing &&
    existing.data !== null &&
    existing.expiresAt > Date.now()
  ) {
    return existing.data;
  }

  if (existing?.promise) {
    return existing.promise;
  }

  const entry = {
    data: null,
    expiresAt: 0,
    promise: null,
  };

  ownerProfileCache.set(cacheKey, entry);

  const request = Promise.resolve()
    .then(fetcher)
    .then((data) => {
      if (ownerProfileCache.get(cacheKey) === entry) {
        entry.data = data;
        entry.expiresAt = Date.now() + PROFILE_CACHE_TTL;
        entry.promise = null;
      }

      return data;
    })
    .catch((error) => {
      if (ownerProfileCache.get(cacheKey) === entry) {
        ownerProfileCache.delete(cacheKey);
      }

      throw error;
    });

  entry.promise = request;

  return request;
}

function setCachedProfile(cacheKey, data) {
  if (!cacheKey) return;

  ownerProfileCache.set(cacheKey, {
    data,
    expiresAt: Date.now() + PROFILE_CACHE_TTL,
    promise: null,
  });
}

function invalidateProfileCache(cacheKey) {
  if (cacheKey) ownerProfileCache.delete(cacheKey);
}

async function readJsonResponse(response, fallbackMessage) {
  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(fallbackMessage);
  }

  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || fallbackMessage);
  }

  return data;
}

export default function OwnerEditProfilePage() {
  const router = useRouter();
  const { data: session, status, update } = useSession();

  const cacheKey = getProfileCacheKey(session);

  // Notification states
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationStatusChecked, setNotificationStatusChecked] =
    useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  const isNativeApp =
    typeof window !== "undefined" &&
    Boolean(window.ReactNativeWebView?.postMessage);

  const [form, setForm] = useState(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState(EMPTY_FORM);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [phoneStatus, setPhoneStatus] = useState("idle");
  const [phoneMessage, setPhoneMessage] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const initialPhone = useRef("");
  const phoneRequest = useRef(0);
  const loadRequest = useRef(0);

  // Payment states
  const [bankAccounts, setBankAccounts] = useState([]);
  const [upiIds, setUpiIds] = useState([]);

  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);

  const [showBankForm, setShowBankForm] = useState(false);
  const [showUpiForm, setShowUpiForm] = useState(false);
  const [showAccountNumber, setShowAccountNumber] = useState(false);

  const [bankForm, setBankForm] = useState(EMPTY_BANK);
  const [upiForm, setUpiForm] = useState(EMPTY_UPI);

  // ==========================================
  // CHECK SAVED NOTIFICATION STATUS (GET)
  // ==========================================

  const checkSavedNotificationStatus = useCallback(async () => {
    try {
      const endpoint = isNativeApp
        ? "/api/notifications/native-subscribe"
        : "/api/notifications/subscribe";

      const response = await fetch(endpoint, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!response.ok) {
        return false;
      }

      const data = await response.json();
      return data.success === true && data.enabled === true;
    } catch (err) {
      console.error("Saved notification status error:", err);
      return false;
    }
  }, [isNativeApp]);

  // Trust the database GET result instead of stale session flags
  useEffect(() => {
    if (status !== "authenticated" || !session?.user) return;

    let cancelled = false;

    async function checkStatus() {
      const saved = await checkSavedNotificationStatus();
      if (cancelled) return;

      setNotificationsEnabled(saved);
      setNotificationStatusChecked(true);
    }

    checkStatus();

    return () => {
      cancelled = true;
    };
  }, [
    status,
    session?.user?.id,
    session?.user?.email,
    checkSavedNotificationStatus,
  ]);

  // ==========================================
  // TOGGLE NOTIFICATIONS (ENABLE / DISABLE)
  // ==========================================

  const handleToggleNotifications = async () => {
    if (!notificationStatusChecked || notificationLoading) return;

    setNotificationLoading(true);
    setNotificationError("");

    // DISABLE FLOW (DELETE)
    if (notificationsEnabled) {
      try {
        if (isNativeApp) {
          const token = await requestNativePushToken().catch(() => null);
          const payload = token ? { token } : {};

          const response = await fetch("/api/notifications/native-subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            cache: "no-store",
            body: JSON.stringify(payload),
          });

          const data = await response.json().catch(() => ({}));
          if (!response.ok || data.success === false) {
            throw new Error(
              data.message || "Unable to disable mobile notifications."
            );
          }

          setNotificationsEnabled(Boolean(data.enabled));
          await update({ expoPushEnabled: Boolean(data.enabled) });
        } else {
          // 1. Update database first
          const response = await fetch("/api/notifications/subscribe", {
            method: "DELETE",
            credentials: "same-origin",
            cache: "no-store",
          });

          const data = await response.json().catch(() => ({}));
          if (!response.ok || data.success === false) {
            throw new Error(
              data.message || "Unable to disable notifications."
            );
          }

          // 2. Then unsubscribe browser PushManager
          if ("serviceWorker" in navigator) {
            const registration =
              await navigator.serviceWorker.getRegistration("/");
            const subscription =
              await registration?.pushManager?.getSubscription();
            if (subscription) {
              await subscription.unsubscribe();
            }
          }

          setNotificationsEnabled(false);
          await update({ webPushEnabled: false });
        }

        toast("Notifications disabled.", { icon: "🔕" });
      } catch (err) {
        console.error("Disable notification error:", err);
        const msg = err.message || "Unable to disable notifications.";
        setNotificationError(msg);
        toast.error(msg);
      } finally {
        setNotificationLoading(false);
      }
      return;
    }

    // ENABLE FLOW (POST)
    try {
      // EXPO MOBILE PUSH
      if (isNativeApp) {
        const token = await requestNativePushToken();

        if (!token) {
          throw new Error("Unable to get mobile push token.");
        }

        const response = await fetch("/api/notifications/native-subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({ token }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to save mobile push token."
          );
        }

        setNotificationsEnabled(true);
        await update({ expoPushEnabled: true });
        toast.success("Mobile notifications enabled.");
        return;
      }

      // WEB PUSH
      const unsupported = getBrowserSupport();
      if (unsupported) {
        throw new Error(unsupported);
      }

      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
      if (!publicKey) {
        throw new Error("VAPID public key is missing.");
      }

      let permission = Notification.permission;
      if (permission === "default") {
        permission = await Notification.requestPermission();
      }

      if (permission !== "granted") {
        throw new Error(
          permission === "denied"
            ? "Notifications are blocked. Allow them in browser settings."
            : "Notification permission was not granted."
        );
      }

      const applicationServerKey = urlBase64ToUint8Array(publicKey);

      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const registration = await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        const existingKey = subscription.options?.applicationServerKey;
        const existingPublicKey = existingKey
          ? arrayBufferToBase64Url(existingKey)
          : "";
        const newPublicKey = arrayBufferToBase64Url(applicationServerKey);

        if (existingPublicKey && existingPublicKey !== newPublicKey) {
          await subscription.unsubscribe();
          subscription = null;
        }
      }

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }

      const response = await fetch("/api/notifications/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(subscription.toJSON()),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save push subscription.");
      }

      setNotificationsEnabled(true);
      await update({ webPushEnabled: true });
      toast.success(
        data.message || "Push notifications enabled successfully."
      );
    } catch (err) {
      console.error("Enable notification error:", err);
      const msg = err.message || "Something went wrong.";
      setNotificationError(msg);
      toast.error(msg);
    } finally {
      setNotificationLoading(false);
    }
  };

  const loadProfile = useCallback(
    async ({ force = false } = {}) => {
      if (status === "loading") return;

      if (!session?.user?.email) {
        router.replace("/login");
        return;
      }

      const currentRequest = ++loadRequest.current;

      setError("");

      const cached = cacheKey ? ownerProfileCache.get(cacheKey) : null;

      if (
        !force &&
        cached?.data !== null &&
        cached?.data !== undefined &&
        cached.expiresAt > Date.now()
      ) {
        const cachedForm = cached.data;

        initialPhone.current = cachedForm.phone;
        setForm(cachedForm);
        setInitialForm(cachedForm);
        setProfileLoaded(true);
        setLoading(false);

        return;
      }

      setLoading(true);

      try {
        const fetchProfile = async () => {
          const response = await fetch("/api/owner/edit", {
            method: "GET",
            cache: "no-store",
            credentials: "same-origin",
          });

          const data = await readJsonResponse(
            response,
            "Unable to load your profile."
          );

          const user = data.user || {};

          return {
            name: String(user.name || session.user.name || ""),
            email: String(user.email || session.user.email || ""),
            phone: String(user.phone || ""),
          };
        };

        let loadedForm;

        if (cacheKey) {
          if (force) invalidateProfileCache(cacheKey);
          loadedForm = await getCachedProfile(cacheKey, fetchProfile);
        } else {
          loadedForm = await fetchProfile();
        }

        if (currentRequest !== loadRequest.current) return;

        initialPhone.current = loadedForm.phone;

        setForm(loadedForm);
        setInitialForm(loadedForm);

        if (loadedForm.phone && MOBILE_REGEX.test(loadedForm.phone)) {
          setPhoneStatus("available");
          setPhoneMessage("Your current mobile number is saved.");
        } else if (loadedForm.phone) {
          setPhoneStatus("unchanged");
          setPhoneMessage("Your existing number is saved.");
        } else {
          setPhoneStatus("idle");
          setPhoneMessage("Add a mobile number if you want.");
        }

        setProfileLoaded(true);
      } catch (err) {
        if (currentRequest !== loadRequest.current) return;
        setError(err.message || "Something went wrong.");
      } finally {
        if (currentRequest === loadRequest.current) {
          setLoading(false);
        }
      }
    },
    [cacheKey, session, status, router]
  );

  useEffect(() => {
    if (status === "loading") return;

    loadProfile();

    return () => {
      loadRequest.current += 1;
    };
  }, [loadProfile, status]);

  // Load payment details
  const loadPayments = useCallback(async () => {
    setPaymentLoading(true);

    try {
      const response = await fetch("/api/owner/edit?type=payment", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });

      const data = await readJsonResponse(
        response,
        "Unable to load payment details."
      );

      setBankAccounts(data.bankAccounts || []);
      setUpiIds(data.upiIds || []);
    } catch (err) {
      toast.error(err.message || "Unable to load payment details.");
    } finally {
      setPaymentLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated" && profileLoaded) {
      loadPayments();
    }
  }, [status, profileLoaded, loadPayments]);

  const updateField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setError("");
    setSuccess("");
  };

  const phoneChanged = form.phone.trim() !== initialPhone.current;

  useEffect(() => {
    if (!profileLoaded) return;

    const phone = form.phone.trim();

    if (!phoneChanged) {
      if (phone && MOBILE_REGEX.test(phone)) {
        setPhoneStatus("available");
        setPhoneMessage("Your current mobile number is saved.");
      } else if (phone) {
        setPhoneStatus("unchanged");
        setPhoneMessage("Your existing number will remain unchanged.");
      } else {
        setPhoneStatus("idle");
        setPhoneMessage("No mobile number is currently saved.");
      }

      return;
    }

    if (!phone) {
      setPhoneStatus("invalid");
      setPhoneMessage("Mobile number is required when changing it.");
      return;
    }

    if (!MOBILE_REGEX.test(phone)) {
      setPhoneStatus("invalid");
      setPhoneMessage("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    let cancelled = false;
    const requestId = ++phoneRequest.current;

    setPhoneStatus("checking");
    setPhoneMessage("Checking mobile number availability...");

    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/owner/edit?phone=${encodeURIComponent(phone)}`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "same-origin",
          }
        );

        const data = await readJsonResponse(
          response,
          "Could not verify this mobile number."
        );

        if (cancelled || requestId !== phoneRequest.current) {
          return;
        }

        if (data.available) {
          setPhoneStatus("available");
          setPhoneMessage("Mobile number is available.");
        } else {
          setPhoneStatus("taken");
          setPhoneMessage("This mobile number is already in use.");
        }
      } catch (err) {
        if (!cancelled && requestId === phoneRequest.current) {
          setPhoneStatus("error");
          setPhoneMessage(err.message || "Unable to check mobile number.");
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [form.phone, phoneChanged, profileLoaded]);

  const hasChanges =
    form.name.trim() !== initialForm.name.trim() ||
    form.phone.trim() !== initialForm.phone.trim();

  const saveDisabled =
    saving ||
    loading ||
    !profileLoaded ||
    !hasChanges ||
    !form.name.trim() ||
    form.name.trim().length > 100 ||
    (phoneChanged &&
      (!MOBILE_REGEX.test(form.phone.trim()) ||
        phoneStatus !== "available"));

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saveDisabled) return;

    const name = form.name.trim();
    const phone = form.phone.trim();
    const changedPhone = phone !== initialPhone.current;

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const payload = { name };
      if (changedPhone) payload.phone = phone;

      const response = await fetch("/api/owner/edit", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = await readJsonResponse(
        response,
        "Unable to update your profile."
      );

      const savedUser = data.user || {};

      const savedForm = {
        name: String(savedUser.name || name),
        email: String(savedUser.email || form.email),
        phone: String(savedUser.phone ?? phone),
      };

      initialPhone.current = savedForm.phone;

      setForm(savedForm);
      setInitialForm(savedForm);

      if (savedForm.phone && MOBILE_REGEX.test(savedForm.phone)) {
        setPhoneStatus("available");
        setPhoneMessage("Your current mobile number is saved.");
      } else {
        setPhoneStatus("idle");
        setPhoneMessage("No mobile number is currently saved.");
      }

      setCachedProfile(cacheKey, savedForm);

      await update({
        name: savedForm.name,
        phone: savedForm.phone,
      });

      setSuccess("Profile updated successfully.");
      toast.success("Profile updated successfully.");
    } catch (err) {
      setError(err.message || "Unable to update your profile.");
      toast.error(err.message || "Unable to update your profile.");
    } finally {
      setSaving(false);
    }
  };

  // Payment API helper
  const paymentRequest = async (method, body) => {
    const response = await fetch("/api/owner/edit", {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });

    const data = await readJsonResponse(
      response,
      "Payment operation failed."
    );

    setBankAccounts(data.bankAccounts || []);
    setUpiIds(data.upiIds || []);

    return data;
  };

  // Add bank
  const handleAddBank = async (event) => {
    event.preventDefault();
    if (paymentSaving) return;

    setPaymentSaving(true);
    try {
      const data = await paymentRequest("POST", {
        type: "bank",
        data: bankForm,
      });

      toast.success(data.message || "Bank account added.");
      setBankForm(EMPTY_BANK);
      setShowBankForm(false);
      setShowAccountNumber(false);
    } catch (err) {
      toast.error(err.message || "Unable to add bank account.");
    } finally {
      setPaymentSaving(false);
    }
  };

  // Add UPI
  const handleAddUpi = async (event) => {
    event.preventDefault();
    if (paymentSaving) return;

    setPaymentSaving(true);
    try {
      const data = await paymentRequest("POST", {
        type: "upi",
        data: upiForm,
      });

      toast.success(data.message || "UPI ID added.");
      setUpiForm(EMPTY_UPI);
      setShowUpiForm(false);
    } catch (err) {
      toast.error(err.message || "Unable to add UPI ID.");
    } finally {
      setPaymentSaving(false);
    }
  };

  // Set primary
  const handleSetPrimary = async (type, id) => {
    if (paymentSaving) return;

    setPaymentSaving(true);
    try {
      const data = await paymentRequest("PATCH", {
        action: "set-primary",
        type,
        id,
      });

      toast.success(data.message || "Primary method updated.");
    } catch (err) {
      toast.error(err.message || "Unable to update primary method.");
    } finally {
      setPaymentSaving(false);
    }
  };

  // Delete payment method
  const handleDeletePayment = async (type, id) => {
    if (paymentSaving) return;

    const confirmed = window.confirm(
      "Are you sure you want to remove this payment method?"
    );
    if (!confirmed) return;

    setPaymentSaving(true);
    try {
      const data = await paymentRequest("DELETE", { type, id });
      toast.success(data.message || "Payment method removed.");
    } catch (err) {
      toast.error(err.message || "Unable to remove payment method.");
    } finally {
      setPaymentSaving(false);
    }
  };

  const statusColor = {
    available: "text-emerald-600",
    checking: "text-indigo-600",
    taken: "text-red-600",
    invalid: "text-red-600",
    error: "text-red-600",
    unchanged: "text-slate-500",
    idle: "text-slate-500",
  };

  if (status === "loading" || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
          <LoaderCircle className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="text-sm font-medium text-slate-600">
            Loading your profile...
          </span>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => router.push("/owner/dashboard")}
          className="mb-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        {/* PROFILE SECTION */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-indigo-600 px-6 py-8 text-white sm:px-9">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
                <UserRound className="h-7 w-7" />
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  Edit profile
                </h1>
                <p className="mt-1 text-sm text-indigo-100">
                  Update your owner account details.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6 p-6 sm:p-9">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            {success && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                <p>{success}</p>
              </div>
            )}

            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Full name
              </label>

              <div className="relative">
                <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="name"
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  required
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-12 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Email address
              </label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  value={form.email}
                  readOnly
                  className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 py-3.5 pl-12 pr-12 text-slate-500 outline-none"
                />
                <ShieldCheck className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              </div>

              <p className="mt-2 text-xs text-slate-500">
                Your registered email address cannot be changed here.
              </p>
            </div>

            <div>
              <label
                htmlFor="phone"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Mobile number
              </label>

              <div className="relative">
                <Phone className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={form.phone}
                  onChange={(event) =>
                    updateField(
                      "phone",
                      event.target.value.replace(/\D/g, "").slice(0, 10)
                    )
                  }
                  placeholder="10-digit Indian mobile number"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-12 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <p
                className={`mt-2 flex items-start gap-1.5 text-xs ${
                  statusColor[phoneStatus] || "text-slate-500"
                }`}
              >
                {phoneStatus === "checking" ? (
                  <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />
                ) : phoneStatus === "available" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : ["taken", "invalid", "error"].includes(phoneStatus) ? (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                ) : null}
                <span>{phoneMessage}</span>
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Use a number starting with 6, 7, 8, or 9.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
              {hasChanges && (
                <button
                  type="button"
                  onClick={() => router.push("/owner/dashboard")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </button>
              )}

              <button
                type="submit"
                disabled={saveDisabled}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
              >
                {saving ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>

            <p className="text-center text-xs text-slate-400">
              Save becomes available when you make a valid change.
            </p>
          </form>
        </section>

        {/* NOTIFICATION SETTINGS SECTION */}
        <section className="mt-7 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="px-6 py-6 sm:px-9">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors ${
                    notificationsEnabled
                      ? "bg-indigo-50 text-indigo-600"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {!notificationStatusChecked || notificationLoading ? (
                    <LoaderCircle className="h-6 w-6 animate-spin text-indigo-600" />
                  ) : notificationsEnabled ? (
                    <Bell className="h-6 w-6" />
                  ) : (
                    <BellOff className="h-6 w-6" />
                  )}
                </div>

                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Notifications
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {!notificationStatusChecked
                      ? "Checking notification status..."
                      : notificationsEnabled
                        ? "Booking and queue updates are enabled."
                        : "Enable notifications to receive booking and queue updates."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled}
                aria-label={
                  notificationsEnabled
                    ? "Disable notifications"
                    : "Enable notifications"
                }
                disabled={!notificationStatusChecked || notificationLoading}
                onClick={handleToggleNotifications}
                className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>
                  {notificationLoading
                    ? notificationsEnabled
                      ? "Disabling..."
                      : "Enabling..."
                    : notificationsEnabled
                      ? "Enabled"
                      : "Disabled"}
                </span>

                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
                    notificationsEnabled ? "bg-indigo-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
                      notificationsEnabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>

            {notificationError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{notificationError}</p>
              </div>
            )}
          </div>
        </section>

        {/* PAYMENT DETAILS SECTION */}
        <section className="mt-7 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-6 sm:px-9">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Wallet className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Payment details
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Manage your bank accounts and UPI IDs.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={loadPayments}
                disabled={paymentLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${paymentLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          <div className="space-y-8 p-6 sm:p-9">
            {/* BANK ACCOUNTS */}
            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Landmark className="h-5 w-5 text-indigo-600" />
                  <h3 className="font-bold text-slate-800">Bank accounts</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                    {bankAccounts.length}/10
                  </span>
                </div>

                {!showBankForm && (
                  <button
                    type="button"
                    onClick={() => setShowBankForm(true)}
                    disabled={bankAccounts.length >= 10}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
                  >
                    <Plus className="h-4 w-4" />
                    Add bank
                  </button>
                )}
              </div>

              {paymentLoading ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Loading bank accounts...
                </div>
              ) : bankAccounts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <Landmark className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    No bank accounts added
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Add a bank account to manage your payment details.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {bankAccounts.map((account) => (
                    <div
                      key={account.id}
                      className="rounded-2xl border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                            <Landmark className="h-5 w-5" />
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-800">
                                {account.bankName}
                              </p>

                              {account.isPrimary && (
                                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                                  PRIMARY
                                </span>
                              )}
                            </div>

                            <p className="mt-1 text-sm text-slate-500">
                              {account.accountHolderName}
                            </p>
                            <p className="mt-1 text-sm font-semibold tracking-wider text-slate-700">
                              {account.accountNumber}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              IFSC: {account.ifscCode}
                            </p>
                            <p className="mt-1 text-xs capitalize text-slate-500">
                              {account.accountType} account
                              {account.branchName
                                ? ` • ${account.branchName}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {!account.isPrimary && (
                            <button
                              type="button"
                              disabled={paymentSaving}
                              onClick={() =>
                                handleSetPrimary("bank", account.id)
                              }
                              title="Make primary"
                              className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-50"
                            >
                              <Star className="h-4 w-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={paymentSaving}
                            onClick={() =>
                              handleDeletePayment("bank", account.id)
                            }
                            title="Remove bank account"
                            className="rounded-lg border border-red-100 p-2 text-red-500 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ADD BANK FORM */}
              {showBankForm && (
                <form
                  onSubmit={handleAddBank}
                  className="mt-4 space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800">
                      Add bank account
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBankForm(false);
                        setBankForm(EMPTY_BANK);
                        setShowAccountNumber(false);
                      }}
                      className="rounded-lg p-1 text-slate-500 hover:bg-white"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Account holder name
                    </label>
                    <input
                      required
                      maxLength={100}
                      value={bankForm.accountHolderName}
                      onChange={(e) =>
                        setBankForm((p) => ({
                          ...p,
                          accountHolderName: e.target.value,
                        }))
                      }
                      placeholder="Name as registered with bank"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Account number
                    </label>
                    <div className="relative">
                      <input
                        required
                        inputMode="numeric"
                        value={bankForm.accountNumber}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            accountNumber: e.target.value
                              .replace(/\D/g, "")
                              .slice(0, 18),
                          }))
                        }
                        type={showAccountNumber ? "text" : "password"}
                        placeholder="Enter account number"
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pr-12 text-sm outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAccountNumber((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                      >
                        {showAccountNumber ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Confirm account number
                    </label>
                    <input
                      required
                      inputMode="numeric"
                      value={bankForm.confirmAccountNumber}
                      onChange={(e) =>
                        setBankForm((p) => ({
                          ...p,
                          confirmAccountNumber: e.target.value
                            .replace(/\D/g, "")
                            .slice(0, 18),
                        }))
                      }
                      type={showAccountNumber ? "text" : "password"}
                      placeholder="Re-enter account number"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        IFSC code
                      </label>
                      <input
                        required
                        maxLength={11}
                        value={bankForm.ifscCode}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            ifscCode: e.target.value
                              .toUpperCase()
                              .replace(/\s/g, ""),
                          }))
                        }
                        placeholder="SBIN0001234"
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm uppercase outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Bank name
                      </label>
                      <input
                        required
                        maxLength={100}
                        value={bankForm.bankName}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            bankName: e.target.value,
                          }))
                        }
                        placeholder="Bank name"
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Branch name
                      </label>
                      <input
                        maxLength={100}
                        value={bankForm.branchName}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            branchName: e.target.value,
                          }))
                        }
                        placeholder="Branch name"
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Account type
                      </label>
                      <select
                        value={bankForm.accountType}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            accountType: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                      >
                        <option value="savings">Savings</option>
                        <option value="current">Current</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={paymentSaving}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {paymentSaving ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {paymentSaving ? "Adding..." : "Add bank account"}
                  </button>
                </form>
              )}
            </div>

            <div className="border-t border-slate-100" />

            {/* UPI SECTION */}
            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-indigo-600" />
                  <h3 className="font-bold text-slate-800">UPI IDs</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                    {upiIds.length}/10
                  </span>
                </div>

                {!showUpiForm && (
                  <button
                    type="button"
                    onClick={() => setShowUpiForm(true)}
                    disabled={upiIds.length >= 10}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
                  >
                    <Plus className="h-4 w-4" />
                    Add UPI
                  </button>
                )}
              </div>

              {paymentLoading ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Loading UPI IDs...
                </div>
              ) : upiIds.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <Wallet className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    No UPI IDs added
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Add your UPI ID to manage your payment details.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {upiIds.map((upi) => (
                    <div
                      key={upi.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                          <Wallet className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-slate-800">
                              {upi.upiId}
                            </p>
                            {upi.isPrimary && (
                              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                                PRIMARY
                              </span>
                            )}
                          </div>
                          {upi.displayName && (
                            <p className="mt-1 text-xs text-slate-500">
                              {upi.displayName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!upi.isPrimary && (
                          <button
                            type="button"
                            disabled={paymentSaving}
                            onClick={() => handleSetPrimary("upi", upi.id)}
                            title="Make primary"
                            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-50"
                          >
                            <Star className="h-4 w-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={paymentSaving}
                          onClick={() => handleDeletePayment("upi", upi.id)}
                          title="Remove UPI ID"
                          className="rounded-lg border border-red-100 p-2 text-red-500 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ADD UPI FORM */}
              {showUpiForm && (
                <form
                  onSubmit={handleAddUpi}
                  className="mt-4 space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800">Add UPI ID</h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUpiForm(false);
                        setUpiForm(EMPTY_UPI);
                      }}
                      className="rounded-lg p-1 text-slate-500 hover:bg-white"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      UPI ID
                    </label>
                    <input
                      required
                      value={upiForm.upiId}
                      onChange={(e) =>
                        setUpiForm((p) => ({
                          ...p,
                          upiId: e.target.value.trim(),
                        }))
                      }
                      placeholder="yourname@okaxis"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Display name (optional)
                    </label>
                    <input
                      maxLength={100}
                      value={upiForm.displayName}
                      onChange={(e) =>
                        setUpiForm((p) => ({
                          ...p,
                          displayName: e.target.value,
                        }))
                      }
                      placeholder="Business UPI"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={paymentSaving}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {paymentSaving ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {paymentSaving ? "Adding..." : "Add UPI ID"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}