import {
  Activity,
  ArrowRight,
  BriefcaseMedical,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  LoaderCircle,
  Stethoscope,
} from "lucide-react";
import StatCard from "../ui/StatCard";
import SectionHeading from "../ui/SectionHeading";
import EmptyState from "../ui/EmptyState";
import StatusBadge from "../ui/StatusBadge";
import { Field } from "../ui/Field";
import { inputClass } from "../utils/constants";
import { formatDate } from "../utils/dateUtils";
import {
  getCustomerName,
  getCustomerPhone,
  getCustomerToken,
} from "../utils/patientUtils";

export default function OverviewView({
  roleLabel,
  welcomeName,
  isDoctor,
  navigate,
  stats,
  selectedDate,
  setSelectedDate,
  selectedSlot,
  setSelectedSlot,
  slots,
  isSelectedDateHoliday,
  loadingCustomers,
  customers,
  setSearchQuery,
}) {
  return (
    <>
      <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-violet-700 via-indigo-700 to-indigo-600 p-5 text-white shadow-lg shadow-indigo-200/50 sm:rounded-3xl sm:p-8 lg:p-9">
        <div className="pointer-events-none absolute -right-12 -top-24 -z-10 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 -z-10 h-48 w-48 rounded-full bg-violet-300/20 blur-2xl" />

        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              {roleLabel} workspace
            </div>

            <h1 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl lg:text-4xl">
              Welcome back{welcomeName ? `, ${welcomeName}` : ""}!
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-6 text-indigo-100 sm:text-base">
              {isDoctor
                ? "Here is your patient queue and daily overview. Stay organized and keep your schedule running smoothly."
                : "Here is your daily overview. Manage bookings, track customer progress, and keep your workspace organized."}
            </p>

            <button
              type="button"
              onClick={() => navigate("bookings")}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
            >
              View {isDoctor ? "patient queue" : "bookings"}
              <ArrowRight size={16} />
            </button>
          </div>

          <div className="hidden shrink-0 items-center justify-center sm:flex">
            <div className="flex h-28 w-28 items-center justify-center rounded-[28px] border border-white/20 bg-white/10 shadow-inner backdrop-blur-sm lg:h-36 lg:w-36">
              {isDoctor ? (
                <Stethoscope className="text-white/90" size={60} strokeWidth={1.4} />
              ) : (
                <BriefcaseMedical className="text-white/90" size={60} strokeWidth={1.4} />
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          title="Total bookings"
          value={stats.total}
          description="For the selected session"
          icon={CalendarCheck}
          color="violet"
        />
        <StatCard
          title="Waiting"
          value={stats.waiting}
          description="Awaiting their turn"
          icon={Clock3}
          color="amber"
        />
        <StatCard
          title="In progress"
          value={stats.serving}
          description="Currently being served"
          icon={Activity}
          color="blue"
        />
        <StatCard
          title="Completed"
          value={stats.completed}
          description="Successfully completed"
          icon={CheckCircle2}
          color="green"
        />
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <SectionHeading
          eyebrow="Daily schedule"
          title="Your sessions"
          description="Choose a date and scheduled session to view the relevant bookings."
          action={
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700">
              <CalendarDays size={14} />
              {formatDate(selectedDate)}
            </span>
          }
        />

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Select date">
            <input
              type="date"
              className={inputClass}
              value={selectedDate}
              onChange={(event) => {
                setSelectedDate(event.target.value);
                setSearchQuery("");
              }}
            />
          </Field>

          <Field label="Scheduled session">
            <div className="relative">
              <select
                className={`${inputClass} appearance-none pr-10`}
                value={selectedSlot}
                onChange={(event) => setSelectedSlot(event.target.value)}
              >
                {slots.length === 0 && (
                  <option value="">No sessions available</option>
                )}

                {slots.map((slot) => (
                  <option key={slot.value} value={slot.value}>
                    {slot.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={17}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>
          </Field>
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${
                isSelectedDateHoliday
                  ? "bg-amber-100 text-amber-700"
                  : "bg-white text-violet-600"
              }`}
            >
              {isSelectedDateHoliday ? (
                <CalendarDays size={19} />
              ) : (
                <Clock3 size={19} />
              )}
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-800">
                {isSelectedDateHoliday
                  ? "Doctor is on Holiday"
                  : selectedSlot || "No session selected"}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {isSelectedDateHoliday
                  ? "The doctor is unavailable on this date."
                  : slots.length
                    ? `${slots.length} session${slots.length === 1 ? "" : "s"} available on this day`
                    : "No sessions configured for this day of the week."}
              </p>
            </div>
          </div>

          {!isSelectedDateHoliday && slots.length > 0 && (
            <button
              type="button"
              onClick={() => navigate("bookings")}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:text-violet-700"
            >
              Open queue
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm sm:rounded-3xl">
        <div className="p-4 sm:p-6">
          <SectionHeading
            eyebrow="Latest activity"
            title={isDoctor ? "Patient queue" : "Recent bookings"}
            description="Bookings associated with your selected date and session."
            action={
              <button
                type="button"
                onClick={() => navigate("bookings")}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-violet-800"
              >
                View all
                <ArrowRight size={15} />
              </button>
            }
          />
        </div>

        {loadingCustomers ? (
          <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
            <LoaderCircle size={18} className="animate-spin text-violet-600" />
            Loading bookings...
          </div>
        ) : customers.length === 0 ? (
          <EmptyState
            title="No bookings found"
            description="Bookings will appear here when they are available for the selected date and session."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {customers.slice(0, 5).map((customer, index) => (
              <div
                key={
                  customer?._id ||
                  customer?.id ||
                  customer?.bookingId ||
                  `${getCustomerToken(customer)}-${index}`
                }
                className="flex items-center gap-3 px-4 py-4 transition hover:bg-slate-50/80 sm:px-6"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-violet-700">
                  {getCustomerName(customer).charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {getCustomerName(customer)}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    Token: {getCustomerToken(customer)}
                    {getCustomerPhone(customer) ? ` · ${getCustomerPhone(customer)}` : ""}
                  </p>
                </div>

                <div className="shrink-0">
                  <StatusBadge status={customer?.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}