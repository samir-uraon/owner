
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
    y: -35,
    scale: 0.96,
    filter: "blur(5px)",
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      type: "spring",
      stiffness: 350,
      damping: 28,
    },
  },
  exit: {
    opacity: 0,
    y: -25,
    scale: 0.96,
    filter: "blur(4px)",
    transition: {
      duration: 0.25,
      ease: "easeInOut",
    },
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

function arrayBufferToBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return window.btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function isIOSDevice() {
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (
      navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints > 1
    )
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
      reject(
        new Error("Native app bridge is unavailable.")
      );
      return;
    }

    const timeout = setTimeout(() => {
      window.removeEventListener(
        "ZERIY_PUSH_TOKEN",
        handleToken
      );

      reject(
        new Error(
          "Mobile notification registration timed out."
        )
      );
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
  adminEmail = "",
  webPushEnabled = false,
  expoPushEnabled = false,
  updateSession,
}) {
  const {
    data: session,
    status,
    update,
  } = useSession();

  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [statusChecked, setStatusChecked] = useState(false);

  const [registrationComplete, setRegistrationComplete] =
    useState(false);

  const syncSession = updateSession || update;

  const isNativeApp =
    typeof window !== "undefined" &&
    Boolean(window.ReactNativeWebView?.postMessage);

  const userRole = adminMode
    ? "admin"
    : String(session?.user?.role || "")
        .toLowerCase()
        .trim();

  const isAllowedRole = ALLOWED_ROLES.includes(userRole);

  const authenticated = adminMode
    ? true
    : status === "authenticated" &&
      Boolean(session?.user);

  const sessionEnabled = adminMode
    ? (
        isNativeApp
          ? expoPushEnabled === true
          : webPushEnabled === true
      )
    : isNativeApp
      ? (
          session?.user?.expoPushEnabled === true ||
          expoPushEnabled === true
        )
      : (
          session?.user?.webPushEnabled === true ||
          webPushEnabled === true
        );

  // ==========================================
  // CHECK SAVED DATABASE STATUS
  // ==========================================

  const checkSavedStatus = useCallback(async () => {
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

      return (
        data.success === true &&
        data.enabled === true
      );
    } catch (error) {
      console.error(
        "Saved notification status error:",
        error
      );

      return false;
    }
  }, [isNativeApp]);

  // ==========================================
  // UPDATE NEXTAUTH SESSION
  // ==========================================

  const updateServerSession = useCallback(async () => {
    if (adminMode) {
      return true;
    }

    try {
      const updatedSession = await syncSession({
        trigger: "update",
      });

      const field = isNativeApp
        ? "expoPushEnabled"
        : "webPushEnabled";

      return updatedSession?.user?.[field] === true;
    } catch (error) {
      console.error(
        "Session update error:",
        error
      );

      return false;
    }
  }, [
    adminMode,
    isNativeApp,
    syncSession,
  ]);

  // ==========================================
  // INITIAL STATUS CHECK
  // ==========================================

  useEffect(() => {
    if (!authenticated || !isAllowedRole) {
      setVisible(false);
      setEnabled(false);
      setStatusChecked(false);
      return;
    }

    if (registrationComplete) {
      setEnabled(true);
      setVisible(false);
      setStatusChecked(true);
      return;
    }

    let cancelled = false;

    async function checkStatus() {
      setStatusChecked(false);

      const saved = await checkSavedStatus();

      if (cancelled) return;

      if (saved || sessionEnabled) {
        setEnabled(true);
        setVisible(false);
      } else {
        setEnabled(false);
        setVisible(true);
      }

      setStatusChecked(true);
    }

    checkStatus();

    return () => {
      cancelled = true;
    };
  }, [
    authenticated,
    isAllowedRole,
    registrationComplete,
    sessionEnabled,
    checkSavedStatus,
  ]);

  // ==========================================
  // ENABLE NOTIFICATIONS
  // ==========================================

  const enableNotifications = async () => {
    try {
      setLoading(true);
      setMessage("");

      if (!authenticated || !isAllowedRole) {
        throw new Error(
          "Your account is not authorized."
        );
      }

      // ======================================
      // EXPO MOBILE PUSH
      // ======================================

      if (isNativeApp) {
        const token = await requestNativePushToken();

        if (!token) {
          throw new Error(
            "Unable to get mobile push token."
          );
        }

        const response = await fetch(
          "/api/notifications/native-subscribe",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "same-origin",
            cache: "no-store",
            body: JSON.stringify({ token }),
          }
        );

        const data = await response
          .json()
          .catch(() => ({}));

        if (!response.ok || !data.success) {
          throw new Error(
            data.message ||
            "Unable to save mobile push token."
          );
        }

        // Immediately hide the banner.
        setRegistrationComplete(true);
        setEnabled(true);
        setVisible(false);
        setMessage("");

        await updateServerSession();

        return;
      }

      // ======================================
      // WEB PUSH
      // ======================================

      const unsupported = getBrowserSupport();

      if (unsupported) {
        throw new Error(unsupported);
      }

      const publicKey =
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

      if (!publicKey) {
        throw new Error(
          "VAPID public key is missing."
        );
      }

      let permission = Notification.permission;

      if (permission === "default") {
        permission =
          await Notification.requestPermission();
      }

      if (permission !== "granted") {
        throw new Error(
          permission === "denied"
            ? "Notifications are blocked. Allow them in browser settings."
            : "Notification permission was not granted."
        );
      }

      const applicationServerKey =
        urlBase64ToUint8Array(publicKey);

      await navigator.serviceWorker.register(
        "/sw.js",
        { scope: "/" }
      );

      const registration =
        await navigator.serviceWorker.ready;

      let subscription =
        await registration.pushManager.getSubscription();

      if (subscription) {
        const existingKey =
          subscription.options?.applicationServerKey;

        const existingPublicKey = existingKey
          ? arrayBufferToBase64Url(existingKey)
          : "";

        const newPublicKey =
          arrayBufferToBase64Url(
            applicationServerKey
          );

        if (
          existingPublicKey &&
          existingPublicKey !== newPublicKey
        ) {
          await subscription.unsubscribe();
          subscription = null;
        }
      }

      if (!subscription) {
        subscription =
          await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey,
          });
      }

      const response = await fetch(
        "/api/notifications/subscribe",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify(
            subscription.toJSON()
          ),
        }
      );

      const data = await response
        .json()
        .catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
          "Unable to save push subscription."
        );
      }

      // Immediately hide the banner.
      setRegistrationComplete(true);
      setEnabled(true);
      setVisible(false);
      setMessage("");

      await updateServerSession();

    } catch (error) {
      console.error(
        "Enable notification error:",
        error
      );

      setMessage(
        error.message ||
        "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // UI
  // ==========================================

  if (!authenticated || !isAllowedRole) {
    return null;
  }

  const shouldShowBanner =
    statusChecked &&
    visible &&
    !enabled &&
    !sessionEnabled &&
    !registrationComplete;

  return (
    <AnimatePresence>
      {shouldShowBanner && (
        <motion.div
          key="notification-banner"
          variants={bannerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed left-1/2 top-3 z-[9999] w-[calc(100%-24px)] max-w-sm -translate-x-1/2"
        >
          <div className="relative overflow-hidden rounded-2xl border border-violet-100 bg-white p-3.5 shadow-xl shadow-violet-900/10 sm:p-4">

            <div className="flex items-center gap-3">

              <motion.div
                animate={{
                  rotate: [0, -10, 10, -7, 7, 0],
                }}
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  repeatDelay: 3,
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"
              >
                <Bell size={21} />
              </motion.div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-gray-900">
                  Stay updated with Zeriy
                </p>

                <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
                  Enable notifications to receive booking and queue updates.
                </p>
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => setVisible(false)}
                disabled={loading}
                aria-label="Dismiss notification prompt"
                className="absolute right-2 top-2 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={16} />
              </motion.button>

            </div>

            <AnimatePresence mode="wait">
              {message && (
                <motion.p
                  key="notification-error"
                  initial={{
                    opacity: 0,
                    height: 0,
                    y: -5,
                  }}
                  animate={{
                    opacity: 1,
                    height: "auto",
                    y: 0,
                  }}
                  exit={{
                    opacity: 0,
                    height: 0,
                    y: -5,
                  }}
                  role="alert"
                  className="mt-3 overflow-hidden rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600"
                >
                  {message}
                </motion.p>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              onClick={enableNotifications}
              disabled={loading}
              whileHover={
                !loading ? { scale: 1.015 } : {}
              }
              whileTap={
                !loading ? { scale: 0.97 } : {}
              }
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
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
            </motion.button>

            <p className="mt-2 text-center text-[9px] text-gray-400">
              Manage notification permissions anytime in your device settings.
            </p>

          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
