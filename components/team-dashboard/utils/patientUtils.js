import { DAYS_OF_WEEK } from "./constants";
import { normalizeTimeValue } from "./dateUtils";

export function normalizeSlot(slot) {
  if (typeof slot === "string") {
    return { label: slot, value: slot };
  }

  const open = slot?.open || slot?.start || slot?.from || "";
  const close = slot?.close || slot?.end || slot?.to || "";
  const value = slot?.value || (open && close ? `${open}-${close}` : "");

  return {
    ...slot,
    value,
    label: slot?.label || value || "Scheduled session",
    open,
    close,
  };
}

export function normalizeTeamServices(services) {
  if (!Array.isArray(services)) return [];

  return services.map((service, index) => {
    if (typeof service === "string") {
      return { id: `service-${index}`, name: service, charge: "" };
    }
    return {
      id: String(service?._id || service?.id || `service-${index}`),
      name: service?.name || service?.serviceName || "",
      charge: service?.charge ?? service?.price ?? "",
    };
  });
}

export function normalizeWeeklySchedule(schedule) {
  const result = {};

  for (const day of DAYS_OF_WEEK) {
    const existing =
      schedule?.[day] ||
      schedule?.[day.toLowerCase()] ||
      schedule?.[day.toUpperCase()] ||
      {};

    const originalSlots = Array.isArray(existing)
      ? existing
      : Array.isArray(existing?.slots)
        ? existing.slots
        : [];

    result[day] = {
      ...(!Array.isArray(existing) ? existing : {}),
      slots: originalSlots.map((slot) => ({
        ...slot,
        open: normalizeTimeValue(slot?.open || slot?.start || "09:00 AM"),
        close: normalizeTimeValue(slot?.close || slot?.end || "01:00 PM"),
        checkupStartTime: normalizeTimeValue(
          slot?.checkupStartTime || slot?.open || "09:00 AM"
        ),
        capacity: slot?.capacity ?? 9,
      })),
    };
  }

  return result;
}

export function getStatus(value) {
  const status = String(value || "").toLowerCase().replace(/[_\s]+/g, "-");
  if (["completed", "complete", "done", "served", "finished"].includes(status)) return "completed";
  if (["serving", "in-progress", "inprogress", "processing", "active"].includes(status)) return "serving";
  if (["cancelled", "canceled", "rejected"].includes(status)) return "cancelled";
  return "waiting";
}

export function getCustomerName(customer) {
  return (
    customer?.patientName ||
    customer?.customerName ||
    customer?.fullName ||
    customer?.name ||
    "Unknown customer"
  );
}

export function getCustomerPhone(customer) {
  return (
    customer?.phone ||
    customer?.mobile ||
    customer?.phoneNumber ||
    customer?.patientPhone ||
    ""
  );
}

export const getCustomerGender = (customer) => customer?.gender || "";
export const getCustomerAge = (customer) => customer?.age || "";
export const getCustomerType = (customer) => customer?.priority || "—";
export const getCustomerStatus = (customer) =>
  getStatus(customer?.status || customer?.bookingStatus);

export function getCustomerToken(customer) {
  return (
    customer?.tokenNumber ||
    customer?.token ||
    customer?.bookingReference ||
    customer?.reference ||
    "—"
  );
}

export function getCustomerSession(customer) {
  const raw =
    customer?.slotValue ??
    customer?.slot ??
    customer?.session ??
    customer?.slotLabel ??
    customer?.timeSlot ??
    customer?.sessionLabel ??
    customer?.sessionTime ??
    "";

  if (raw && typeof raw === "object") {
    const open = raw.open || raw.start || raw.from || "";
    const close = raw.close || raw.end || raw.to || "";
    return String(raw.value || (open && close ? `${open}-${close}` : raw.label || ""));
  }
  return String(raw);
}

export function getArriveTime(customer) {
  if (!customer?.createdAt || !customer?.arrivalTime) return "";
  const createdAt = new Date(customer.createdAt);
  if (Number.isNaN(createdAt.getTime())) return "";

  const arrivalDate = new Date(
    createdAt.getTime() + Number(customer.arrivalTime) * 60 * 1000
  );

  return arrivalDate.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

export function getPriorityRank(customer) {
  const priority = String(
    customer?.priority ??
      customer?.bookingPriority ??
      customer?.bookingType ??
      customer?.patientType ??
      customer?.urgency ??
      "normal"
  ).toLowerCase();

  if (priority.includes("emergency") || customer?.isEmergency === true) return 0;
  return 2;
}

export function getStatusRank(status) {
  switch (status) {
    case "serving": return 0;
    case "waiting": return 1;
    case "completed": return 2;
    case "cancelled": return 3;
    default: return 1;
  }
}

export function sortSessionPatients(patients) {
  return [...patients].sort((a, b) => {
    const statusDiff = getStatusRank(getCustomerStatus(a)) - getStatusRank(getCustomerStatus(b));
    if (statusDiff) return statusDiff;

    const priorityDiff = getPriorityRank(a) - getPriorityRank(b);
    if (priorityDiff) return priorityDiff;

    return (
      Number(a?.sequence ?? a?.tokenSequence ?? Number.MAX_SAFE_INTEGER) -
      Number(b?.sequence ?? b?.tokenSequence ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

export function sortTodayPatients(patients) {
  const priorityOrder = (patient) => {
    const rank = getPriorityRank(patient);
    return rank === 0 ? 0 : rank === 1 ? 1 : 2;
  };

  return [...patients].sort((a, b) => {
    const aStatus = getCustomerStatus(a);
    const bStatus = getCustomerStatus(b);

    if (aStatus === "completed" && bStatus !== "completed") return 1;
    if (bStatus === "completed" && aStatus !== "completed") return -1;

    return priorityOrder(a) - priorityOrder(b);
  });
}