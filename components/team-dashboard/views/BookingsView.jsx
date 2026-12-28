import { ChevronDown, LoaderCircle, Phone, Search } from "lucide-react";
import SectionHeading from "../ui/SectionHeading";
import EmptyState from "../ui/EmptyState";
import StatusBadge from "../ui/StatusBadge";
import { Field } from "../ui/Field";
import { inputClass } from "../utils/constants";
import {
  getCustomerAge,
  getCustomerGender,
  getCustomerName,
  getCustomerPhone,
  getCustomerToken,
  getCustomerType,
} from "../utils/patientUtils";

export default function BookingsView({
  isDoctor,
  selectedDate,
  setSelectedDate,
  selectedSlot,
  setSelectedSlot,
  slots,
  statusFilter,
  setStatusFilter,
  customers,
  stats,
  filteredCustomers,
  searchQuery,
  setSearchQuery,
  loadingCustomers,
}) {
  return (
    <section className="space-y-5">
      <SectionHeading
        eyebrow={isDoctor ? "Patient management" : "Booking management"}
        title={isDoctor ? "Patient queue" : "Bookings"}
        description="Search bookings and filter them by their current status."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Date">
          <input
            type="date"
            className={inputClass}
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
          />
        </Field>

        <Field label="Session">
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "All", value: "all", count: customers.length },
          { label: "Waiting", value: "waiting", count: stats.waiting },
          { label: "In progress", value: "serving", count: stats.serving },
          { label: "Completed", value: "completed", count: stats.completed },
        ].map((item) => (
          <button
            type="button"
            key={item.value}
            onClick={() => setStatusFilter(item.value)}
            className={`rounded-2xl border p-3 text-left transition sm:p-4 ${
              statusFilter === item.value
                ? "border-violet-300 bg-violet-50 shadow-sm"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{item.count}</p>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm sm:rounded-3xl">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h3 className="font-bold text-slate-900">Booking records</h3>
            <p className="mt-1 text-xs text-slate-500">
              {filteredCustomers.length} result
              {filteredCustomers.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              className={`${inputClass} pl-10`}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name, phone, token..."
              aria-label="Search bookings"
            />
          </div>
        </div>

        {loadingCustomers ? (
          <div className="flex items-center justify-center gap-2 px-4 py-14 text-sm text-slate-500">
            <LoaderCircle size={18} className="animate-spin text-violet-600" />
            Loading bookings...
          </div>
        ) : filteredCustomers.length === 0 ? (
          <EmptyState
            title="No matching bookings"
            description="Try changing the search text, date, session, or status filter."
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-auto text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80">
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Customer
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Token
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Type
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Phone
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Age
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Gender
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                      Status
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((customer, index) => (
                    <tr
                      key={
                        customer?._id ||
                        customer?.id ||
                        customer?.bookingId ||
                        `${getCustomerToken(customer)}-${index}`
                      }
                      className="transition hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-violet-700">
                            {getCustomerName(customer).charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-56 truncate text-sm font-semibold text-slate-800">
                              {getCustomerName(customer)}
                            </p>
                            {customer?.serviceName || customer?.service ? (
                              <p className="mt-1 max-w-56 truncate text-xs text-slate-500">
                                {customer.serviceName || customer.service}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-sm font-semibold text-slate-700">
                        {getCustomerToken(customer)}
                      </td>
                      <td className="px-5 py-4 text-sm capitalize text-slate-600">
                        {getCustomerType(customer) || "—"}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        {getCustomerPhone(customer) || "—"}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        {getCustomerAge(customer) || "—"}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        {getCustomerGender(customer) || "—"}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={customer?.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {filteredCustomers.map((customer, index) => (
                <article
                  key={
                    customer?._id ||
                    customer?.id ||
                    customer?.bookingId ||
                    `${getCustomerToken(customer)}-${index}`
                  }
                  className="p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-violet-700">
                      {getCustomerName(customer).charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="break-words text-sm font-bold text-slate-900">
                            {getCustomerName(customer)}
                          </h4>
                          <p className="mt-1 text-xs text-slate-500">
                            Token: {getCustomerToken(customer)}
                          </p>
                        </div>
                        <StatusBadge status={customer?.status} />
                      </div>

                      {getCustomerPhone(customer) && (
                        <p className="mt-3 flex items-center gap-2 break-all text-xs text-slate-600">
                          <Phone size={14} className="shrink-0 text-slate-400" />
                          {getCustomerPhone(customer)}
                        </p>
                      )}

                      {(customer?.serviceName || customer?.service) && (
                        <p className="mt-2 text-xs text-slate-500">
                          Service: {customer.serviceName || customer.service}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}