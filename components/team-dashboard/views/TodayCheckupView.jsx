import {
  AlertCircle,
  Bell,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Clock3,
  LoaderCircle,
  Phone,
  Play,
  Stethoscope,
  Ticket,
  User,
  Users,
  VenusAndMars,
} from "lucide-react";
import SectionHeading from "../ui/SectionHeading";
import EmptyState from "../ui/EmptyState";
import StatusBadge from "../ui/StatusBadge";
import { formatTime } from "../utils/dateUtils";
import {
  getArriveTime,
  getCustomerAge,
  getCustomerGender,
  getCustomerName,
  getCustomerPhone,
  getCustomerStatus,
  getCustomerToken,
  getPriorityRank,
  sortTodayPatients,
} from "../utils/patientUtils";

export default function TodayCheckupView({
  todaySlots,
  isTodayHoliday,
  getTodaySessionPatients,
  getSessionState,
  updatingSessionId,
  todayCheckupStart,
  loadingToday,
  updatingCustomerId,
  notifyingCustomerId,
  startTodaySession,
  closeTodaySession,
  closeTodaySessionAndCancelBookings,
  startCheckup,
  setConfirmComplete,
  sendPatientNotification,
}) {
  return (
    <section className="space-y-6">
      <SectionHeading
        eyebrow="DOCTOR WORKSPACE"
        title="Today's Checkup"
        description="Manage patient checkups session by session. Emergency patients receive the highest priority."
      />

      {todaySlots.length > 0 && !isTodayHoliday && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                <CalendarDays size={20} />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Today&apos;s sessions
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {todaySlots.length}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <AlertCircle size={20} />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Emergency patients
                </p>
                <p className="mt-1 text-2xl font-bold text-red-600">
                  {todaySlots.reduce(
                    (total, slot) =>
                      total +
                      getTodaySessionPatients(slot).filter(
                        (patient) => getPriorityRank(patient) === 0
                      ).length,
                    0
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Users size={20} />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Total booked patients
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {todaySlots.reduce(
                    (total, slot) => total + getTodaySessionPatients(slot).length,
                    0
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {todaySlots.length === 0 || isTodayHoliday ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <div className="mt-4">
            <EmptyState
              title="No sessions scheduled today"
              description={
                isTodayHoliday
                  ? "Today is marked as a holiday. There are no active sessions."
                  : "There are no sessions configured for today. Check your weekly schedule."
              }
            />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {todaySlots.map((slot, index) => {
            const sessionId = String(slot.value);
            const sessionStatus = getSessionState(slot);
            const patients = sortTodayPatients(getTodaySessionPatients(slot));

            const hasPatientInCheckup = patients.some(
              (patient) => getCustomerStatus(patient) === "serving"
            );
            const emergencyCount = patients.filter(
              (patient) => getPriorityRank(patient) === 0
            ).length;

            const busy = updatingSessionId === sessionId;
            const capacity = Number(slot.capacity);
            const hasCapacity =
              slot.capacity !== null &&
              slot.capacity !== undefined &&
              slot.capacity !== "" &&
              Number.isFinite(capacity) &&
              capacity > 0;
            const capacityPercent = hasCapacity
              ? Math.min(100, (patients.length / capacity) * 100)
              : 0;

            return (
              <section
                key={`${sessionId}-${index}`}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="border-b border-slate-200 bg-gradient-to-br from-violet-50 via-white to-white p-4 sm:p-6">
                  <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 ring-1 ring-violet-200">
                          <CalendarCheck size={23} />
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wider text-violet-600">
                            Session {index + 1}
                          </p>
                          <h3 className="mt-1 break-words text-lg font-bold text-slate-900 sm:text-xl">
                            {slot.label}
                          </h3>
                        </div>

                        <span
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${
                            sessionStatus === "active"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : sessionStatus === "closed"
                                ? "border-slate-200 bg-slate-100 text-slate-600"
                                : "border-amber-200 bg-amber-50 text-amber-700"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              sessionStatus === "active"
                                ? "bg-emerald-500"
                                : sessionStatus === "closed"
                                  ? "bg-slate-400"
                                  : "bg-amber-500"
                            }`}
                          />
                          {sessionStatus === "active"
                            ? "Session active"
                            : sessionStatus === "closed"
                              ? "Session closed"
                              : "Not started"}
                        </span>
                      </div>

                      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                          <div className="flex items-center gap-2 text-slate-500">
                            <Clock3 size={15} />
                            <p className="text-xs font-medium">Session time</p>
                          </div>
                          <p className="mt-2 text-sm font-bold text-slate-900">
                            {formatTime(slot.open)} – {formatTime(slot.close)}
                          </p>
                        </div>

                        <div className="rounded-xl border border-emerald-100 bg-white p-4">
                          <div className="flex items-center gap-2 text-emerald-600">
                            <Stethoscope size={15} />
                            <p className="text-xs font-medium">
                              Checkup starts (Expected)
                            </p>
                          </div>
                          <p className="mt-2 text-sm font-bold text-slate-900">
                            {formatTime(todayCheckupStart(slot))}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                          <div className="flex items-center gap-2 text-slate-500">
                            <Users size={15} />
                            <p className="text-xs font-medium">
                              Patient capacity
                            </p>
                          </div>
                          <p className="mt-2 text-sm font-bold text-slate-900">
                            {patients.length}
                            <span className="font-medium text-slate-400">
                              {" "}
                              / {hasCapacity ? capacity : "Unlimited"}
                            </span>
                          </p>

                          {hasCapacity && (
                            <div
                              className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"
                              role="progressbar"
                              aria-label="Session capacity"
                              aria-valuemin={0}
                              aria-valuemax={capacity}
                              aria-valuenow={Math.min(patients.length, capacity)}
                            >
                              <div
                                className={`h-full rounded-full transition-all ${
                                  capacityPercent >= 100
                                    ? "bg-red-500"
                                    : capacityPercent >= 80
                                      ? "bg-amber-500"
                                      : "bg-violet-500"
                                }`}
                                style={{ width: `${capacityPercent}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="inline-flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                          <AlertCircle size={15} />
                          Emergency
                          <span className="rounded-md bg-white px-2 py-0.5 font-bold">
                            {emergencyCount}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
                          <Users size={15} />
                          Other patients
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold">
                            {patients.length - emergencyCount}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex w-full flex-col gap-2 xl:w-72 xl:shrink-0">
                      {sessionStatus !== "closed" ? (
                        <button
                          type="button"
                          onClick={() =>
                            sessionStatus === "active"
                              ? closeTodaySession(slot)
                              : startTodaySession(slot)
                          }
                          disabled={Boolean(updatingSessionId)}
                          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                            sessionStatus === "active"
                              ? "bg-amber-600 hover:bg-amber-700"
                              : "bg-violet-600 hover:bg-violet-700"
                          }`}
                        >
                          {busy ? (
                            <LoaderCircle size={17} className="animate-spin" />
                          ) : sessionStatus === "active" ? (
                            <CheckCircle2 size={17} />
                          ) : (
                            <Stethoscope size={17} />
                          )}

                          {sessionStatus === "active"
                            ? "Close Session"
                            : "Start Checkup Session"}
                        </button>
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-center text-sm font-semibold text-slate-600">
                          Today&apos;s session is closed
                        </div>
                      )}

                      {sessionStatus !== "closed" && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                "Close today's session and cancel all remaining waiting bookings for this session? Patients will be notified."
                              )
                            ) {
                              closeTodaySessionAndCancelBookings(slot);
                            }
                          }}
                          disabled={Boolean(updatingSessionId)}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <AlertCircle size={17} />
                          Close Today&apos;s Session &amp; Cancel Bookings
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div>
                    <h4 className="font-bold text-slate-900">Patient queue</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      Emergency patients first and other patients.
                    </p>
                  </div>

                  <span className="inline-flex w-fit items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                    {patients.length}{" "}
                    {patients.length === 1 ? "patient" : "patients"}
                  </span>
                </div>

                {loadingToday ? (
                  <div className="flex min-h-44 flex-col items-center justify-center gap-3 p-8">
                    <LoaderCircle
                      size={27}
                      className="animate-spin text-violet-600"
                    />
                    <p className="text-sm font-medium text-slate-500">
                      Loading patients...
                    </p>
                  </div>
                ) : patients.length === 0 ? (
                  <div className="px-4 py-8 sm:px-6">
                    <EmptyState
                      title="No patients in this session"
                      description="Patients booked for this session will appear here."
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {patients.map((customer, patientIndex) => {
                      const id =
                        customer?._id ||
                        customer?.id ||
                        customer?.bookingId ||
                        `${getCustomerToken(customer)}-${patientIndex}`;

                      const status = getCustomerStatus(customer);
                      const priority = getPriorityRank(customer);
                      const arriveTime = getArriveTime(customer);
                      const isUpdating = updatingCustomerId === String(id);
                      const customerName =
                        getCustomerName(customer) || "Unknown patient";
                      const token = getCustomerToken(customer) || "—";
                      const phone = getCustomerPhone(customer);
                      const gender = getCustomerGender(customer);
                      const age = getCustomerAge(customer);
                      const webPushEnabled = customer.webPushEnabled;
                      const expoPushEnabled = customer.expoPushEnabled;

                      return (
                        <div
                          key={String(id)}
                          className={`flex flex-col gap-4 border-b border-l-4 border-slate-100 px-4 py-5 transition-colors last:border-b-0 sm:px-6 lg:flex-row lg:items-center lg:justify-between ${
                            priority === 0
                              ? "border-l-red-500 bg-red-50/60"
                              : priority === 1
                                ? "border-l-amber-400 bg-amber-50/40"
                                : status === "serving"
                                  ? "border-l-emerald-500 bg-emerald-50/40"
                                  : status === "completed"
                                    ? "border-l-slate-300 bg-slate-50/70"
                                    : "border-l-transparent hover:bg-violet-50/40"
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                            <div
                              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-bold ring-1 ${
                                priority === 0
                                  ? "bg-red-100 text-red-700 ring-red-200"
                                  : priority === 1
                                    ? "bg-amber-100 text-amber-700 ring-amber-200"
                                    : status === "serving"
                                      ? "bg-emerald-100 text-emerald-700 ring-emerald-200"
                                      : "bg-violet-100 text-violet-700 ring-violet-200"
                              }`}
                            >
                              {priority === 0 ? (
                                <AlertCircle size={22} />
                              ) : (
                                customerName.charAt(0).toUpperCase()
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h5 className="break-words font-bold text-slate-900">
                                  {customerName}
                                </h5>

                                {priority === 0 && (
                                  <span className="rounded-md border border-red-200 bg-red-100 px-2 py-1 text-[10px] font-extrabold tracking-wide text-red-700">
                                    EMERGENCY
                                  </span>
                                )}
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                                  <Ticket size={14} />
                                  Token: {token || "N/A"}
                                </span>

                                <span className="inline-flex items-center gap-1.5">
                                  <Phone size={14} />
                                  {phone || "N/A"}
                                </span>

                                <span className="inline-flex items-center gap-1.5">
                                  <User size={14} />
                                  Age: {age || "N/A"}
                                </span>

                                <span className="inline-flex items-center gap-1.5 capitalize">
                                  <VenusAndMars size={14} />
                                  {gender || "N/A"}
                                </span>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <StatusBadge status={status} />

                                {arriveTime && priority === 0 && (
                                  <span className="inline-flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700">
                                    <Clock size={14} className="shrink-0" />
                                    Patient will arrive at : {arriveTime}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col gap-2 lg:min-w-44 lg:items-end">
                            {status === "waiting" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startCheckup(customer)}
                                  disabled={
                                    Boolean(updatingCustomerId) ||
                                    Boolean(updatingSessionId) ||
                                    sessionStatus !== "active" ||
                                    hasPatientInCheckup
                                  }
                                  title={
                                    sessionStatus !== "active"
                                      ? "Start the session before starting checkups"
                                      : ""
                                  }
                                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none lg:w-auto"
                                >
                                  {isUpdating ? (
                                    <LoaderCircle
                                      size={16}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <Play size={16} />
                                  )}
                                  Start Checkup
                                </button>
                                <button
                                  type="button"
                                  onClick={() => sendPatientNotification(customer)}
                                  disabled={
                                    Boolean(updatingCustomerId) ||
                                    Boolean(updatingSessionId) ||
                                    notifyingCustomerId === customer._id ||
                                    (!webPushEnabled && !expoPushEnabled)
                                  }
                                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm font-semibold text-violet-700 shadow-sm transition hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
                                >
                                  {notifyingCustomerId === customer._id ? (
                                    <LoaderCircle
                                      size={16}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <Bell size={16} />
                                  )}
                                  {notifyingCustomerId === customer._id
                                    ? "Sending..."
                                    : "Notify Patient"}
                                </button>
                              </>
                            )}

                            {status === "serving" && (
                              <button
                                type="button"
                                onClick={() => setConfirmComplete(customer)}
                                disabled={
                                  Boolean(updatingCustomerId) ||
                                  Boolean(updatingSessionId)
                                }
                                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
                              >
                                <CheckCircle2 size={17} />
                                Done
                              </button>
                            )}

                            {status === "completed" && (
                              <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700">
                                <CheckCircle2 size={17} />
                                Checkup completed
                              </span>
                            )}

                            {status === "waiting" &&
                              sessionStatus !== "active" && (
                                <p className="text-center text-xs text-slate-500 lg:text-right">
                                  {sessionStatus === "closed"
                                    ? "Session closed"
                                    : "Waiting for session to start"}
                                </p>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}