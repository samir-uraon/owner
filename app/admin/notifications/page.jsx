
"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import {
  Bell,
  Send,
  RefreshCw,
  Users,
  Store,
  UserRound,
  CheckCircle2,
  XCircle,
  Clock3,
  AlertCircle,
  Smartphone,
  History,
  Mail,
  Stethoscope,
  UserCog,
} from "lucide-react";

const EMPTY_RESULT = {
  totalAccounts: 0,
  sent: 0,
  failed: 0,
  expired: 0,
  withoutSubscription: 0,
};

const AUDIENCES = [
  {
    value: "everyone",
    label: "Everyone",
    description: "All users, owners, staff and doctors",
    icon: Users,
  },
  {
    value: "users",
    label: "All Users",
    description: "All registered customers",
    icon: UserRound,
  },
  {
    value: "owners",
    label: "All Owners",
    description: "All business owners",
    icon: Store,
  },
  {
    value: "staff",
    label: "All Staff",
    description: "All registered staff members",
    icon: UserCog,
  },
  {
    value: "doctors",
    label: "All Doctors",
    description: "All registered doctors",
    icon: Stethoscope,
  },
  {
    value: "individual",
    label: "Particular Account",
    description: "Send to one selected account",
    icon: Mail,
  },
];

const ACCOUNT_TYPES = [
  {
    value: "user",
    label: "User",
    description: "Customer account",
    icon: UserRound,
  },
  {
    value: "owner",
    label: "Owner",
    description: "Business owner account",
    icon: Store,
  },
  {
    value: "staff",
    label: "Staff",
    description: "Staff account",
    icon: UserCog,
  },
  {
    value: "doctor",
    label: "Doctor",
    description: "Doctor account",
    icon: Stethoscope,
  },
];

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-gray-500">{label}</p>

        <span className={`rounded-lg p-2 ${color}`}>
          <Icon size={18} />
        </span>
      </div>

      <p className="mt-3 text-2xl font-bold text-gray-900">
        {value}
      </p>
    </div>
  );
}

export default function AdminNotificationsPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const [target, setTarget] = useState("everyone");

  const [accountType, setAccountType] = useState("user");
  const [recipientEmail, setRecipientEmail] = useState("");

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [sending, setSending] = useState(false);

  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // ==========================================
  // FETCH NOTIFICATION HISTORY
  // ==========================================

  const fetchHistory = useCallback(async (currentPage = 1) => {
    try {
      setHistoryLoading(true);

      const response = await fetch(
        `/api/admin/notifications?page=${currentPage}&limit=10`,
        {
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Could not load notification history."
        );
      }

      setHistory(data.notifications || []);

      setTotalPages(
        Math.max(1, data.pagination?.totalPages || 1)
      );
    } catch (err) {
      setError(
        err.message || "Could not load notification history."
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory(page);
  }, [fetchHistory, page]);

  // ==========================================
  // CLEAR FEEDBACK
  // ==========================================

  function clearFeedback() {
    setError("");
    setResult(null);
  }

  // ==========================================
  // AUDIENCE TEXT
  // ==========================================

  function getAudienceText() {
    if (target === "individual") {
      const selectedType = ACCOUNT_TYPES.find(
        (item) => item.value === accountType
      );

      return `the ${selectedType?.label || accountType} account registered with ${recipientEmail.trim()}`;
    }

    if (target === "everyone") {
      return "all users, owners, staff and doctors";
    }

    if (target === "users") return "all registered users";
    if (target === "owners") return "all business owners";
    if (target === "staff") return "all registered staff";
    if (target === "doctors") return "all registered doctors";

    return "the selected audience";
  }

  // ==========================================
  // SEND NOTIFICATION
  // ==========================================

  async function handleSend(event) {
    event.preventDefault();

    if (sending) return;

    clearFeedback();

    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    const cleanEmail = recipientEmail.trim().toLowerCase();

    if (!cleanTitle || !cleanBody) {
      setError(
        "Please enter both notification title and message."
      );
      return;
    }

    if (
      cleanTitle.length > 80 ||
      cleanBody.length > 240
    ) {
      setError(
        "Title or message exceeds the allowed character limit."
      );
      return;
    }

    if (
      target === "individual" &&
      (!cleanEmail || !accountType)
    ) {
      setError(
        "Please select an account type and enter its registered email."
      );
      return;
    }

    if (
      target === "individual" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      setError("Please enter a valid email address.");
      return;
    }

    const audienceText = getAudienceText();

    const confirmed = window.confirm(
      `Are you sure you want to send this notification to ${audienceText}?`
    );

    if (!confirmed) return;

    try {
      setSending(true);

      const payload = {
        title: cleanTitle,
        body: cleanBody,
        target,
      };

      if (target === "individual") {
        payload.accountType = accountType;
        payload.email = cleanEmail;
      }

      const response = await fetch(
        "/api/admin/notifications",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Notification could not be sent."
        );
      }

      // ======================================
      // SUCCESS
      // ======================================

      setResult({
        ...EMPTY_RESULT,
        ...(data.result || {}),
      });

      // Show only toast on success.
      toast.success("Done.");

      setTitle("");
      setBody("");
      setRecipientEmail("");

      // Refresh notification history.
      setPage(1);
      await fetchHistory(1);

    } catch (err) {
      setError(
        err.message || "Something went wrong."
      );
    } finally {
      setSending(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">

      {/* HEADER */}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-violet-100 p-3 text-violet-700">
            <Bell size={23} />
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Push Notifications
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Send announcements to Zeriy accounts and devices.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchHistory(page)}
          disabled={historyLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={
              historyLoading ? "animate-spin" : ""
            }
          />

          Refresh history
        </button>
      </div>

      {/* MAIN CONTENT */}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.2fr_0.8fr]">

        {/* CREATE NOTIFICATION */}

        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">

          <div className="mb-5">
            <h2 className="text-lg font-bold text-gray-900">
              Create notification
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Choose who should receive your announcement.
            </p>
          </div>

          <form onSubmit={handleSend} className="space-y-5">

            {/* TITLE */}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="notification-title"
                  className="text-sm font-semibold text-gray-700"
                >
                  Notification title
                </label>

                <span className="text-xs text-gray-400">
                  {title.length}/80
                </span>
              </div>

              <input
                id="notification-title"
                type="text"
                maxLength={80}
                required
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                placeholder="Example: Zeriy Update"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>

            {/* MESSAGE */}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="notification-body"
                  className="text-sm font-semibold text-gray-700"
                >
                  Message
                </label>

                <span className="text-xs text-gray-400">
                  {body.length}/240
                </span>
              </div>

              <textarea
                id="notification-body"
                maxLength={240}
                required
                rows={4}
                value={body}
                onChange={(event) =>
                  setBody(event.target.value)
                }
                placeholder="Write your short announcement..."
                className="w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>

            {/* AUDIENCE */}

            <div>
              <p className="mb-3 text-sm font-semibold text-gray-700">
                Send to
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                {AUDIENCES.map((audience) => {
                  const Icon = audience.icon;
                  const selected = target === audience.value;

                  return (
                    <button
                      key={audience.value}
                      type="button"
                      onClick={() => {
                        setTarget(audience.value);
                        clearFeedback();
                      }}
                      className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                        selected
                          ? "border-violet-400 bg-violet-50 ring-2 ring-violet-100"
                          : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <span
                        className={`rounded-lg p-2 ${
                          selected
                            ? "bg-violet-100 text-violet-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        <Icon size={18} />
                      </span>

                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-gray-900">
                          {audience.label}
                        </span>

                        <span className="mt-1 block text-xs text-gray-500">
                          {audience.description}
                        </span>
                      </span>

                      <span className="ml-auto mt-1">
                        <span
                          className={`block h-4 w-4 rounded-full border ${
                            selected
                              ? "border-violet-600 bg-violet-600 shadow-[inset_0_0_0_3px_white]"
                              : "border-gray-300"
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}

              </div>
            </div>

            {/* INDIVIDUAL ACCOUNT */}

            {target === "individual" && (
              <div className="space-y-4 rounded-xl border border-violet-200 bg-violet-50 p-4">

                <div>
                  <p className="mb-3 text-sm font-semibold text-gray-800">
                    Select account type
                  </p>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

                    {ACCOUNT_TYPES.map((account) => {
                      const Icon = account.icon;
                      const selected =
                        accountType === account.value;

                      return (
                        <button
                          key={account.value}
                          type="button"
                          onClick={() => {
                            setAccountType(account.value);
                            clearFeedback();
                          }}
                          className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${
                            selected
                              ? "border-violet-500 bg-white text-violet-700 ring-2 ring-violet-100"
                              : "border-violet-100 bg-white/70 text-gray-600 hover:border-violet-300"
                          }`}
                        >
                          <Icon size={21} />

                          <span className="text-xs font-semibold">
                            {account.label}
                          </span>
                        </button>
                      );
                    })}

                  </div>
                </div>

                <div>
                  <label
                    htmlFor="recipient-email"
                    className="mb-2 block text-sm font-semibold text-gray-800"
                  >
                    {ACCOUNT_TYPES.find(
                      (item) => item.value === accountType
                    )?.label || "Account"} registered email
                  </label>

                  <input
                    id="recipient-email"
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(event) =>
                      setRecipientEmail(event.target.value)
                    }
                    placeholder="example@email.com"
                    className="w-full rounded-xl border border-violet-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                  />

                  <p className="mt-2 text-xs leading-5 text-gray-500">
                    The notification will be sent only to the
                    selected account type matching this email
                    address, using its enabled Web Push and Expo
                    devices.
                  </p>
                </div>

              </div>
            )}

            {/* ERROR */}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle
                  size={17}
                  className="mt-0.5 shrink-0"
                />

                <span>{error}</span>
              </div>
            )}

            {/* RESULT STATS */}

            {result && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">

                  <StatCard
                    label="Accounts"
                    value={result.totalAccounts}
                    icon={Users}
                    color="bg-violet-50 text-violet-600"
                  />

                  <StatCard
                    label="Sent"
                    value={result.sent}
                    icon={CheckCircle2}
                    color="bg-green-50 text-green-600"
                  />

                  <StatCard
                    label="Failed"
                    value={result.failed}
                    icon={XCircle}
                    color="bg-red-50 text-red-600"
                  />

                  <StatCard
                    label="Expired"
                    value={result.expired}
                    icon={Clock3}
                    color="bg-amber-50 text-amber-600"
                  />

                  <StatCard
                    label="No subscription"
                    value={result.withoutSubscription}
                    icon={Users}
                    color="bg-gray-100 text-gray-600"
                  />

                </div>

                <p className="text-xs leading-5 text-gray-400">
                  Sent, failed and expired represent delivery
                  attempts across registered devices. Accounts
                  counts matched accounts. Expo acceptance does
                  not guarantee that a device displayed the
                  notification.
                </p>
              </>
            )}

            {/* SEND BUTTON */}

            <button
              type="submit"
              disabled={
                sending ||
                !title.trim() ||
                !body.trim() ||
                (
                  target === "individual" &&
                  !recipientEmail.trim()
                )
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <>
                  <RefreshCw
                    size={17}
                    className="animate-spin"
                  />

                  Sending notification...
                </>
              ) : (
                <>
                  <Send size={17} />

                  Send notification
                </>
              )}
            </button>

            <p className="text-xs leading-5 text-gray-400">
              Notifications are sent only to devices with valid,
              enabled push subscriptions. Delivery depends on
              device permissions, browser support and push-service
              availability.
            </p>

          </form>
        </section>

        {/* PREVIEW */}

        <section className="h-fit rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">

          <div className="mb-5 flex items-center gap-2">
            <Smartphone
              size={19}
              className="text-violet-600"
            />

            <h2 className="font-bold text-gray-900">
              Preview
            </h2>
          </div>

          <div className="rounded-2xl bg-gray-100 p-4">
            <div className="mx-auto max-w-sm rounded-xl border border-gray-200 bg-white p-4 shadow-sm">

              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                  <Bell size={17} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-gray-800">
                    Zeriy
                  </p>

                  <p className="text-[10px] text-gray-400">
                    Push notification
                  </p>
                </div>

                <span className="text-[10px] text-gray-400">
                  now
                </span>
              </div>

              <p className="mt-3 break-words text-sm font-bold text-gray-900">
                {title.trim() || "Your notification title"}
              </p>

              <p className="mt-1 break-words text-sm leading-5 text-gray-600">
                {body.trim() ||
                  "Your notification message will appear here."}
              </p>

            </div>
          </div>

          <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <p className="text-sm font-semibold text-blue-900">
              How it works
            </p>

            <ul className="mt-2 space-y-2 text-xs leading-5 text-blue-800">
              <li>
                • Select Everyone or a particular account group.
              </li>

              <li>
                • Users, owners, staff and doctors are separate groups.
              </li>

              <li>
                • Individual sends to one selected account by email.
              </li>

              <li>
                • Web Push uses saved browser subscriptions.
              </li>

              <li>
                • Expo Push uses saved native device tokens.
              </li>
            </ul>
          </div>

        </section>
      </div>

      {/* NOTIFICATION HISTORY */}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">

        <div className="flex items-center gap-2 border-b border-gray-100 p-5">
          <History
            size={19}
            className="text-violet-600"
          />

          <div>
            <h2 className="font-bold text-gray-900">
              Notification history
            </h2>

            <p className="mt-0.5 text-xs text-gray-400">
              Previously sent announcements and delivery results.
            </p>
          </div>
        </div>

        {historyLoading ? (
          <div className="flex justify-center py-12 text-gray-400">
            <RefreshCw
              size={22}
              className="animate-spin"
            />
          </div>
        ) : history.length === 0 ? (
          <div className="py-12 text-center">
            <Bell
              size={28}
              className="mx-auto text-gray-300"
            />

            <p className="mt-3 text-sm font-semibold text-gray-700">
              No notifications sent yet
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Your sent announcements will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">

            {history.map((item) => (
              <div
                key={item._id}
                className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">

                  <p className="break-words font-semibold text-gray-900">
                    {item.title}
                  </p>

                  <p className="mt-1 break-words text-sm text-gray-500">
                    {item.body}
                  </p>

                  <p className="mt-2 text-xs text-gray-400">
                    To:{" "}

                    <span className="capitalize">
                      {item.target || "—"}
                    </span>

                    {item.accountType
                      ? ` (${item.accountType})`
                      : ""}

                    {item.recipientEmail
                      ? ` — ${item.recipientEmail}`
                      : ""}

                    {" · "}

                    {formatDate(item.createdAt)}
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    Accounts: {item.totalAccounts || 0}
                    {" · "}
                    Expired: {item.expired || 0}
                    {" · "}
                    No subscription: {item.withoutSubscription || 0}
                  </p>

                </div>

                <div className="flex shrink-0 flex-wrap gap-2 text-xs">

                  <span className="rounded-full bg-green-50 px-2.5 py-1 font-semibold text-green-700">
                    Sent: {item.sent || 0}
                  </span>

                  <span className="rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700">
                    Failed: {item.failed || 0}
                  </span>

                </div>
              </div>
            ))}

          </div>
        )}

        {/* PAGINATION */}

        <div className="flex items-center justify-between border-t border-gray-100 px-5 py-4">

          <span className="text-xs text-gray-500">
            Page {page} of {totalPages}
          </span>

          <div className="flex gap-2">

            <button
              type="button"
              disabled={page <= 1 || historyLoading}
              onClick={() =>
                setPage((current) =>
                  Math.max(1, current - 1)
                )
              }
              className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-40"
            >
              Previous
            </button>

            <button
              type="button"
              disabled={
                page >= totalPages || historyLoading
              }
              onClick={() =>
                setPage((current) =>
                  Math.min(totalPages, current + 1)
                )
              }
              className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-40"
            >
              Next
            </button>

          </div>
        </div>

      </section>
    </div>
  );
}
