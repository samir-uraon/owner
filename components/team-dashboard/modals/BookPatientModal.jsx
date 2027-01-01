"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  ChevronDown,
  Clock3,
  LoaderCircle,
  Phone,
  Stethoscope,
  User,
  UserPlus,
  Users,
  X,
  CheckCircle2,
} from "lucide-react";

import { Field } from "../ui/Field";
import { API, inputClass } from "../utils/constants";

function validateIndianMobile(value) {
  const raw = String(value ?? "").trim();

  if (!raw) {
    return { valid: false, number: "", error: "Mobile number is required." };
  }
  if (!/^[+\d\s()-]+$/.test(raw)) {
    return {
      valid: false,
      number: "",
      error: "Enter a valid mobile number. Letters are not allowed.",
    };
  }

  let digits = raw.replace(/[\s()-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("0091")) digits = digits.slice(4);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);

  if (!/^\d{10}$/.test(digits)) {
    return {
      valid: false,
      number: "",
      error: "Mobile number must contain exactly 10 digits.",
    };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      number: "",
      error: "Indian mobile number must start with 6, 7, 8 or 9.",
    };
  }

  return { valid: true, number: digits, error: "" };
}

function validatePatientName(value) {
  const name = String(value ?? "").trim();
  if (!name) return "Patient name is required.";
  if (name.length < 2) return "Name must contain at least 2 characters.";
  if (name.length > 100) return "Name cannot exceed 100 characters.";
  if (!/^[\p{L}\p{M}\s.'-]+$/u.test(name)) {
    return "Name can contain letters, spaces, dots, apostrophes and hyphens only.";
  }
  return "";
}

function validateAge(value) {
  if (value === "" || value === null || value === undefined) {
    return "Patient age is required.";
  }
  const age = Number(value);
  if (!Number.isInteger(age)) return "Age must be a whole number.";
  if (age < 0 || age > 130) return "Age must be between 0 and 130.";
  return "";
}

export default function BookPatientModal({
  open,
  onClose,
  role,
  profile,
  bookingForm,
  setBookingForm,
  bookingLoading,
  todayDate,
  modalSlots,
  isBookingDateHoliday,
  onSubmit,
}) {
  const [aheadCount, setAheadCount] = useState(null);
  const [loadingCount, setLoadingCount] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const isDoctor = role === "doctor";
  const isEmergency = bookingForm.priority === "emergency";

  const phone = bookingForm.phone || "";
  const phoneValidation = validateIndianMobile(phone);
  const patientNameError = validatePatientName(bookingForm.patientName);
  const ageError = validateAge(bookingForm.age);
  const genderError = !["Male", "Female", "Other"].includes(bookingForm.gender)
    ? "Please select patient gender."
    : "";
  const priorityError = !["normal", "emergency"].includes(bookingForm.priority)
    ? "Please select booking priority."
    : "";
  const serviceNameError = !String(bookingForm.serviceName || "")
    ? "Service name is required."
    : "";
  const dateError = !bookingForm.date ? "Appointment date is required." : "";
  const slotError = !bookingForm.slot ? "Please select an appointment slot." : "";

  useEffect(() => {
    if (!open || !bookingForm.date || !bookingForm.slot || isBookingDateHoliday) {
      setAheadCount(null);
      return;
    }

    let cancelled = false;

    async function fetchAheadCount() {
      setLoadingCount(true);
      try {
        const params = new URLSearchParams({
          role,
          date: bookingForm.date,
          slot: bookingForm.slot,
        });

        const response = await fetch(`${API.customers}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        const data = await response.json().catch(() => ({}));
        if (!cancelled && response.ok) {
          setAheadCount(
            typeof data.aheadCount === "number"
              ? data.aheadCount
              : Array.isArray(data.customers)
                ? data.customers.filter(
                    (c) => c.status === "waiting" || c.status === "serving"
                  ).length
                : 0
          );
        }
      } catch {
        if (!cancelled) setAheadCount(null);
      } finally {
        if (!cancelled) setLoadingCount(false);
      }
    }

    fetchAheadCount();
    return () => {
      cancelled = true;
    };
  }, [open, role, bookingForm.date, bookingForm.slot, isBookingDateHoliday]);

  useEffect(() => {
    if (open) setSubmitAttempted(false);
  }, [open]);

  if (!open) return null;

  function handleSubmit(e) {
    e.preventDefault();
    setSubmitAttempted(true);

    const mobileValidation = validateIndianMobile(bookingForm.phone);
    const nameError = validatePatientName(bookingForm.patientName);
    const currentAgeError = validateAge(bookingForm.age);
    const currentGenderError = !["Male", "Female", "Other"].includes(bookingForm.gender);
    const currentPriorityError = !["normal", "emergency"].includes(bookingForm.priority);
    const currentServiceError = !String(bookingForm.serviceName || "");
    const currentDateError = !bookingForm.date;
    const currentSlotError = !bookingForm.slot;

    if (
      !mobileValidation.valid ||
      nameError ||
      currentAgeError ||
      currentGenderError ||
      currentPriorityError ||
      currentServiceError ||
      currentDateError ||
      currentSlotError ||
      isBookingDateHoliday
    ) {
      return;
    }

    const cleanName = bookingForm.patientName.trim();
    const cleanPhone = mobileValidation.number;
    const cleanAge = Number(bookingForm.age);
    const cleanGender = bookingForm.gender;
    const cleanBookingFor = bookingForm.bookingFor || "other";
    const cleanService = bookingForm.serviceName;

    const normalizedForm = {
      ...bookingForm,
      patientName: cleanName,
      customerName: cleanName,
      phone: cleanPhone,
      customerPhone: cleanPhone,
      age: cleanAge,
      customerAge: cleanAge,
      gender: cleanGender,
      customerGender: cleanGender,
      bookingFor: cleanBookingFor,
      bookingType: bookingForm.bookingType || "appointment",
      priority: bookingForm.priority,
      isEmergency: bookingForm.priority === "emergency",
      serviceName: cleanService,
      customer: {
        name: cleanName,
        phone: cleanPhone,
        bookingFor: cleanBookingFor,
        age: cleanAge,
        gender: cleanGender,
      },
    };

    setBookingForm((prev) => ({ ...prev, ...normalizedForm }));
    onSubmit(e, normalizedForm);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex h-full items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-patient-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !bookingLoading) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-3xl">
        {/* HEADER */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                isEmergency
                  ? "bg-red-100 text-red-600"
                  : "bg-violet-100 text-violet-700"
              }`}
            >
              <UserPlus size={21} />
            </div>
            <div className="min-w-0">
              <h2 id="book-patient-title" className="truncate text-lg font-bold text-slate-900">
                Book for {isDoctor ? "Patient" : "Customer"}
              </h2>
              <p className="truncate text-xs text-slate-500">
                Booked by {isDoctor ? "Doctor" : "Staff"}
                {profile?.name ? ` • ${profile.name}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={bookingLoading}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close modal"
          >
            <X size={19} />
          </button>
        </div>

        {/* FORM BODY */}
        <form
          id="book-patient-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
        >
          {/* PATIENT DETAILS */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <User size={14} />
              Patient Details
            </div>

            <Field label="Full Name *">
              <input
                type="text"
                className={`${inputClass} ${
                  submitAttempted && patientNameError ? "!border-red-400" : ""
                }`}
                value={bookingForm.patientName || ""}
                onChange={(e) =>
                  setBookingForm((prev) => ({
                    ...prev,
                    patientName: e.target.value,
                  }))
                }
                placeholder="Enter patient's full name"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                aria-invalid={submitAttempted && !!patientNameError}
              />
              {submitAttempted && patientNameError && (
                <p className="mt-1.5 text-xs font-medium text-red-600">{patientNameError}</p>
              )}
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Field label="Mobile Number *">
                  <div className="relative">
                    <Phone
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <div className="pointer-events-none absolute left-10 top-1/2 flex -translate-y-1/2 items-center border-r border-slate-200 pr-2.5">
                      <span className="text-sm font-semibold text-slate-700">+91</span>
                    </div>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      className={`${inputClass} pl-[5.5rem] ${
                        !phoneValidation.valid && phone.length > 0
                          ? "!border-red-400"
                          : phoneValidation.valid
                            ? "!border-emerald-400"
                            : ""
                      }`}
                      value={phone}
                      onChange={(e) =>
                        setBookingForm((prev) => ({ ...prev, phone: e.target.value }))
                      }
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData("text");
                        const validation = validateIndianMobile(pasted);
                        if (validation.valid && validation.number) {
                          e.preventDefault();
                          setBookingForm((prev) => ({ ...prev, phone: validation.number }));
                        }
                      }}
                      placeholder="10-digit number"
                      maxLength={16}
                      required
                      aria-invalid={!phoneValidation.valid}
                    />
                  </div>
                  <div aria-live="polite" className="mt-1.5 min-h-4">
                    {!phoneValidation.valid && (submitAttempted || phone.length > 0) ? (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                        <AlertCircle size={13} />
                        {phoneValidation.error}
                      </p>
                    ) : phoneValidation.valid ? (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                        <CheckCircle2 size={13} />
                        Valid mobile number format
                      </p>
                    ) : null}
                  </div>
                </Field>
              </div>

              <Field label="Age *">
                <input
                  type="number"
                  min="0"
                  max="130"
                  step="1"
                  inputMode="numeric"
                  className={`${inputClass} ${
                    submitAttempted && ageError ? "!border-red-400" : ""
                  }`}
                  value={bookingForm.age ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "" || (/^\d+$/.test(value) && Number(value) <= 130)) {
                      setBookingForm((prev) => ({ ...prev, age: value }));
                    }
                  }}
                  placeholder="Years"
                  required
                  aria-invalid={submitAttempted && !!ageError}
                />
                {submitAttempted && ageError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{ageError}</p>
                )}
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Gender *">
                <div className="grid grid-cols-3 gap-2">
                  {["Male", "Female", "Other"].map((gender) => {
                    const active = bookingForm.gender === gender;
                    return (
                      <button
                        key={gender}
                        type="button"
                        onClick={() => setBookingForm((prev) => ({ ...prev, gender }))}
                        aria-pressed={active}
                        className={`min-h-[44px] rounded-xl border px-2 text-sm font-semibold transition ${
                          active
                            ? "border-violet-500 bg-violet-50 text-violet-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {gender}
                      </button>
                    );
                  })}
                </div>
                {submitAttempted && genderError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{genderError}</p>
                )}
              </Field>

              <Field label="Booking For">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "other", label: "Walk-in / Other" },
                    { value: "family", label: "Family" },
                  ].map((option) => {
                    const active = (bookingForm.bookingFor || "other") === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() =>
                          setBookingForm((prev) => ({
                            ...prev,
                            bookingFor: option.value,
                          }))
                        }
                        aria-pressed={active}
                        className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition ${
                          active
                            ? "border-violet-500 bg-violet-50 text-violet-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </Field>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* BOOKING TYPE / PRIORITY */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Stethoscope size={14} />
              Booking Type
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  setBookingForm((prev) => ({
                    ...prev,
                    priority: "normal",
                  }))
                }
                aria-pressed={!isEmergency}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                  !isEmergency
                    ? "border-violet-500 bg-violet-50/70 ring-1 ring-violet-500"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    !isEmergency
                      ? "bg-violet-600 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Users size={16} />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Normal</p>
                  <p className="mt-0.5 text-xs text-slate-500">Standard queue order</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setBookingForm((prev) => ({
                    ...prev,
                    priority: "emergency",
                  }))
                }
                aria-pressed={isEmergency}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                  isEmergency
                    ? "border-red-500 bg-red-50/70 ring-1 ring-red-500"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isEmergency
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <AlertCircle size={16} />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Emergency</p>
                  <p className="mt-0.5 text-xs text-slate-500">Top priority in queue</p>
                </div>
              </button>
            </div>
            {submitAttempted && priorityError && (
              <p className="text-xs font-medium text-red-600">{priorityError}</p>
            )}
          </div>

          <hr className="border-slate-100" />

          {/* SERVICE DETAILS */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Stethoscope size={14} />
              Service Details
            </div>

            <Field label="Select Service *">
              <div className="relative">
                <select
                  className={`${inputClass} appearance-none pr-10 ${
                    submitAttempted && serviceNameError ? "!border-red-400" : ""
                  }`}
                  value={bookingForm.serviceName || ""}
                  onChange={(e) =>
                    setBookingForm((prev) => ({
                      ...prev,
                      serviceName: e.target.value,
                    }))
                  }
                  required
                >
                  <option value="">Select a service</option>
                  {(profile?.services || []).map((service, index) => {
                    const serviceName =
                      typeof service === "string"
                        ? service
                        : service.name || service.serviceName || service.title;
                    return serviceName ? (
                      <option key={`${serviceName}-${index}`} value={serviceName}>
                        {serviceName}
                      </option>
                    ) : null;
                  })}
                </select>
                <ChevronDown
                  size={16}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>

              {submitAttempted && serviceNameError && (
                <p className="mt-1.5 text-xs font-medium text-red-600">{serviceNameError}</p>
              )}
              {(!profile?.services || profile.services.length === 0) && (
                <p className="mt-1.5 text-xs text-amber-600">
                  No services are configured for this profile.
                </p>
              )}
            </Field>
          </div>

          <hr className="border-slate-100" />

          {/* APPOINTMENT SCHEDULE */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <CalendarDays size={14} />
              Appointment Schedule
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Date *">
                <input
                  type="date"
                  min={todayDate}
                  className={inputClass}
                  value={bookingForm.date || ""}
                  onChange={(e) =>
                    setBookingForm((prev) => ({
                      ...prev,
                      date: e.target.value,
                      slot: "",
                    }))
                  }
                  required
                />
                {submitAttempted && dateError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{dateError}</p>
                )}
              </Field>

              <Field label="Session Slot *">
                <div className="relative">
                  <select
                    className={`${inputClass} appearance-none pr-10`}
                    value={bookingForm.slot || ""}
                    onChange={(e) =>
                      setBookingForm((prev) => ({
                        ...prev,
                        slot: e.target.value,
                      }))
                    }
                    disabled={isBookingDateHoliday || modalSlots.length === 0}
                    required
                  >
                    <option value="">
                      {isBookingDateHoliday
                        ? "Holiday"
                        : modalSlots.length === 0
                          ? "No slots available"
                          : "Select a slot"}
                    </option>
                    {modalSlots.map((slot) => (
                      <option
                        key={slot.value}
                        value={slot.value}
                        disabled={slot.isClosed}
                      >
                        {slot.label}
                        {slot.isClosed ? " (Closed)" : ""}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                </div>
                {submitAttempted && slotError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{slotError}</p>
                )}
              </Field>
            </div>

            {isBookingDateHoliday && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                <CalendarDays size={16} className="shrink-0" />
                Selected date is marked as a holiday. Choose another date.
              </div>
            )}

            {!isBookingDateHoliday && bookingForm.slot && (
              <div
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                  isEmergency
                    ? "border-red-100 bg-red-50/70 text-red-700"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5 text-xs">
                  {isEmergency ? (
                    <AlertCircle size={16} className="shrink-0 text-red-600" />
                  ) : (
                    <Clock3 size={16} className="shrink-0 text-violet-600" />
                  )}
                  <span className="font-medium">
                    {isEmergency
                      ? "Patient will be placed at the top of the queue."
                      : "Waiting / serving patients ahead in this slot"}
                  </span>
                </div>

                {!isEmergency && (
                  <span className="inline-flex min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 shadow-sm">
                    {loadingCount ? (
                      <LoaderCircle size={14} className="animate-spin text-violet-600" />
                    ) : (
                      aheadCount ?? "—"
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-violet-100 bg-violet-50/70 px-4 py-3">
            <p className="text-xs font-semibold text-violet-800">Booking created by</p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {isDoctor ? "Doctor" : "Staff"}
              {profile?.name ? ` • ${profile.name}` : ""}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              The server will record the authenticated creator role automatically.
            </p>
          </div>
        </form>

        {/* STICKY FOOTER */}
        <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-100 bg-slate-50/80 px-5 py-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={bookingLoading}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            form="book-patient-form"
            disabled={bookingLoading || isBookingDateHoliday || !bookingForm.slot}
            className={`inline-flex items-center cursor-pointer justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
              isEmergency
                ? "bg-red-600 hover:bg-red-700"
                : "bg-violet-600 hover:bg-violet-700"
            }`}
          >
            {bookingLoading ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <UserPlus size={17} />
            )}
            {bookingLoading
              ? "Booking..."
              : isEmergency
                ? "Book Emergency Patient"
                : "Book Patient"}
          </button>
        </div>
      </div>
    </div>
  );
}