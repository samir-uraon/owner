
"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  LoaderCircle,
  X,
  ShieldCheck,
} from "lucide-react";

const ALLOWED_ROLES = [
  "owner",
  "admin",
  "doctor",
  "staff",
  "user",
];

const bannerVariants = {
  hidden: {
    opacity: 0,
    y: -25,
    scale: 0.97,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 350,
      damping: 28,
    },
  },
  exit: {
    opacity: 0,
    y: -20,
    scale: 0.97,
    transition: { duration: 0.2 },
  },
};

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat(
    (4 - (base64String.length % 4)) % 4
  );

  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);

  return Uint8Array.from(
    [...rawData].map((char) => char.charCodeAt(0))
  );
}

function isNativeApp() {
  return Boolean(
    typeof window !== "undefined" &&
    window.ReactNativeWebView?.postMessage
  );
}

function getBrowserError() {
  if (!window.isSecureContext) {
    return "Notifications require HTTPS or localhost.";
  }

  if (!("Notification" in window)) {
    return "Your browser does not support notifications.";
  }

  if (!("serviceWorker" in navigator)) {
    return "Service workers are not supported.";
  }

  if (!("PushManager" in window)) {
    return "Web Push is not supported.";
  }

  return null;
}

function requestNativePushToken() {
  return new Promise((resolve, reject) => {
    if (!window.ReactNativeWebView?.postMessage) {
      reject(new Error("Mobile app bridge unavailable."));
      return;
    }

    const timeout = setTimeout(() => {
      window.removeEventListener(
        "ZERIY_PUSH_TOKEN",
        handleToken
      );

      reject(new Error("Mobile registration timed out."));
    }, 30000);

    function handleToken(event) {
      clearTimeout(timeout);

      window.removeEventListener(
        "ZERIY_PUSH_TOKEN",
        handleToken
      );

      resolve(event.detail);
    }

    window.addEventListener(
      "ZERIY_PUSH_TOKEN",
      handleToken
    );

    window.ReactNativeWebView.postMessage(
      "ZERIY_REGISTER_PUSH"
    );
  });
}

export default function EnableNotifications({
  adminMode = false,
  updateSession,
}) {
  const {
    data: session,
    status,
    update,
  } = useSession();

  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [statusChecked, setStatusChecked] = useState(false);
  const [registrationComplete, setRegistrationComplete] =
    useState(false);
  const [message, setMessage] = useState("");

  const native = isNativeApp();

  const role = adminMode
    ? "admin"
    : String(session?.user?.role || "")
        .toLowerCase()
        .trim();

  const authenticated =
    adminMode ||
    (status === "authenticated" && Boolean(session?.user));

  const allowed = ALLOWED_ROLES.includes(role);

  const syncSession = updateSession || update;

  // =====================================
  // CHECK DATABASE STATUS
  // =====================================

  const checkNotificationStatus = useCallback(async () => {
    try {
      const endpoint = native
        ? "/api/notifications/native-subscribe"
        : "/api/notifications/subscribe";

      const response = await fetch(endpoint, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!response.ok) return false;

      const data = await response.json();

      if (!data.success || !data.enabled) {
        return false;
      }

      // Verify web browser subscription also exists.
      if (!native) {
        if (
          getBrowserError() ||
          Notification.permission !== "granted"
        ) {
          return false;
        }

        const registration =
          await navigator.serviceWorker.getRegistration("/");

        if (!registration) return false;

        const subscription =
          await registration.pushManager.getSubscription();

        if (!subscription) return false;
      }

      return true;
    } catch (error) {
      console.error("Notification status error:", error);
      return false;
    }
  }, [native]);

  // =====================================
  // INITIAL CHECK
  // =====================================

  useEffect(() => {
    if (!authenticated || !allowed) {
      setVisible(false);
      setStatusChecked(false);
      return;
    }

    if (registrationComplete) {
      setVisible(false);
      setStatusChecked(true);
      return;
    }

    let cancelled = false;

    async function initialize() {
      setStatusChecked(false);

      const enabled = await checkNotificationStatus();

      if (cancelled) return;

      setVisible(!enabled);
      setStatusChecked(true);
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [
    authenticated,
    allowed,
    registrationComplete,
    checkNotificationStatus,
  ]);

  // =====================================
  // UPDATE SESSION
  // =====================================

  const refreshSession = async () => {
    if (adminMode) return;

    try {
      await syncSession({ trigger: "update" });
    } catch (error) {
      console.error("Session refresh error:", error);
    }
  };

  // =====================================
  // ENABLE NOTIFICATIONS
  // =====================================

  const enableNotifications = async () => {
    try {
      setLoading(true);
      setMessage("");

      if (!authenticated || !allowed) {
        throw new Error("Your account is not authorized.");
      }

      let endpoint;
      let body;

      // MOBILE PUSH
      if (native) {
        const token = await requestNativePushToken();

        if (!token) {
          throw new Error("Unable to get mobile push token.");
        }

        endpoint = "/api/notifications/native-subscribe";
        body = { token };
      }

      // WEB PUSH
      else {
        const browserError = getBrowserError();

        if (browserError) {
          throw new Error(browserError);
        }

        const publicKey =
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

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

        const registration =
          await navigator.serviceWorker.register("/sw.js", {
            scope: "/",
          });

        await navigator.serviceWorker.ready;

        let subscription =
          await registration.pushManager.getSubscription();

        if (subscription) {
          const existingKey =
            subscription.options?.applicationServerKey;

          if (existingKey) {
            const existing = btoa(
              String.fromCharCode(
                ...new Uint8Array(existingKey)
              )
            )
              .replace(/\+/g, "-")
              .replace(/\//g, "_")
              .replace(/=+$/, "");

            const current = publicKey.replace(/=+$/, "");

            if (existing !== current) {
              await subscription.unsubscribe();
              subscription = null;
            }
          }
        }

        if (!subscription) {
          subscription =
            await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey:
                urlBase64ToUint8Array(publicKey),
            });
        }

        endpoint = "/api/notifications/subscribe";
        body = subscription.toJSON();
      }

      // SAVE SUBSCRIPTION
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(body),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to enable notifications."
        );
      }

      // SUCCESS
      setRegistrationComplete(true);
      setVisible(false);
      setMessage("");

      await refreshSession();

    } catch (error) {
      console.error("Enable notifications error:", error);

      setMessage(
        error.message || "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // RENDER
  // =====================================

  if (!authenticated || !allowed) {
    return null;
  }

  const showBanner =
    statusChecked &&
    visible &&
    !registrationComplete;

  return (
    <AnimatePresence>
      {showBanner && (
        <motion.div
          key="notification-banner"
          variants={bannerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed left-1/2 top-3 z-[9999] w-[calc(100%-24px)] max-w-sm -translate-x-1/2"
        >
          <div className="relative overflow-hidden rounded-2xl border border-violet-100 bg-white p-4 shadow-xl shadow-violet-900/10">

            <div className="flex items-center gap-3">

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Bell size={21} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-gray-900">
                  Stay updated with Zeriy
                </p>

                <p className="mt-1 text-xs leading-relaxed text-gray-500">
                  Enable notifications to receive booking and queue updates.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setVisible(false)}
                disabled={loading}
                aria-label="Dismiss notification prompt"
                className="absolute right-2 top-2 rounded-lg p-1 text-gray-400 hover:bg-gray-100"
              >
                <X size={16} />
              </button>

            </div>

            {message && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600"
              >
                {message}
              </p>
            )}

            <button
              type="button"
              onClick={enableNotifications}
              disabled={loading}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <ShieldCheck size={17} />
              )}

              {loading
                ? "Enabling..."
                : "Enable Notifications"}
            </button>

            <p className="mt-2 text-center text-[9px] text-gray-400">
              Manage permissions anytime in your device settings.
            </p>

          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
