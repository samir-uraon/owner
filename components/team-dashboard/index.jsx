"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  LayoutDashboard,
  LoaderCircle,
  Stethoscope,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-toastify";

import Sidebar from "./layout/Sidebar";
import Header from "./layout/Header";
import Footer from "./layout/Footer";
import OverviewView from "./views/OverviewView";
import BookingsView from "./views/BookingsView";
import TodayCheckupView from "./views/TodayCheckupView";
import TeamProfile from "./views/profile/TeamProfile";
import BookPatientModal from "./modals/BookPatientModal";
import ConfirmCompleteModal from "./modals/ConfirmCompleteModal";
import GoUpButton from "@/components/goToUpButton";
import EnableNotifications from "@/components/EnableNotification";

import { API } from "./utils/constants";
import { getDayName, getLocalDate, isHolidayDate } from "./utils/dateUtils";
import {
  getCustomerName,
  getCustomerPhone,
  getCustomerSession,
  getCustomerStatus,
  getCustomerToken,
  normalizeSlot,
  sortSessionPatients,
} from "./utils/patientUtils";

export default function TeamDashboard({ role = "staff" }) {
  const isDoctor = role === "doctor";
  const roleLabel = isDoctor ? "Doctor" : "Staff";

  // Centralized labels so doctor & staff never leak each other's wording
  const labels = isDoctor
    ? {
        todayNav: "Today's Checkup",
        bookingsNav: "Patient queue",
        entityLower: "patient",
        actionName: "checkup",
        actionNameCap: "Checkup",
        notifyTitle: "Your Checkup Is Ready!",
        notifyMessage: "Please proceed to the doctor's room. Your checkup is ready.",
        completeToast: "Patient checkup marked as complete.",
        startBlocked: "Start today's checkup session before starting a patient's checkup.",
        closeConfirm: (label) =>
          `Close ${label}? New checkups will be blocked for this session.`,
        serviceName: "Consultation",
        service: "General Consultation",
      }
    : {
        todayNav: "Today's Schedule",
        bookingsNav: "Bookings",
        entityLower: "customer",
        actionName: "service",
        actionNameCap: "Service",
        notifyTitle: "Your Turn Is Ready!",
        notifyMessage: "Please proceed to the service desk. Your turn is ready.",
        completeToast: "Booking marked as complete.",
        startBlocked: "Start today's session before starting a customer's service.",
        closeConfirm: (label) =>
          `Close ${label}? New bookings will be blocked for this session.`,
        serviceName: "Service",
        service: "General Service",
      };

  const theme = isDoctor
    ? {
        pageBg: "bg-[#f4fbfa]",
        loaderBg: "bg-teal-50/60",
        loaderIconWrap: "bg-teal-100 text-teal-700 ring-1 ring-teal-200/70",
        loaderSubtitle: "Loading doctor workspace, patients and schedule",
        noticeBox: "border-teal-200 bg-teal-50 text-teal-800",
      }
    : {
        pageBg: "bg-[#f7f8fc]",
        loaderBg: "bg-slate-50",
        loaderIconWrap: "bg-violet-100 text-violet-700 ring-1 ring-violet-200/70",
        loaderSubtitle: "Loading staff workspace, bookings and schedule",
        noticeBox: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };

  const [activeView, setActiveView] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedDate, setSelectedDate] = useState(getLocalDate);
  const [selectedSlot, setSelectedSlot] = useState("");

  const [profile, setProfile] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [customers, setCustomers] = useState([]);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const [todayCustomers, setTodayCustomers] = useState([]);
  const [loadingToday, setLoadingToday] = useState(false);
  const [updatingCustomerId, setUpdatingCustomerId] = useState("");
  const [confirmComplete, setConfirmComplete] = useState(null);
  const [todaySessionStates, setTodaySessionStates] = useState({});
  const [updatingSessionId, setUpdatingSessionId] = useState("");
  const [notifyingCustomerId, setNotifyingCustomerId] = useState(null);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    patientName: "",
    phone: "",
    gender: "Male",
    priority: "normal",
    date: getLocalDate(),
    slot: "",
  });

  const todayDate = getLocalDate();
  const todayDayName = getDayName(todayDate);

  const isTodayHoliday = useMemo(() => {
    const holidayList = profile?.holidays || profile?.holidayDates || [];
    return isHolidayDate(todayDate, holidayList);
  }, [todayDate, profile?.holidays, profile?.holidayDates]);

  const todaySlots = useMemo(() => {
    if (isTodayHoliday) return [];

    const daySchedule =
      schedule?.[todayDayName] ||
      schedule?.[todayDayName.toLowerCase()] ||
      schedule?.[todayDayName.toUpperCase()] ||
      {};

    const daySlots = Array.isArray(daySchedule)
      ? daySchedule
      : Array.isArray(daySchedule?.slots)
        ? daySchedule.slots
        : [];

    return daySlots.map(normalizeSlot).filter((slot) => slot.value);
  }, [schedule, todayDayName, isTodayHoliday]);

  const getTodaySessionPatients = (slot) => {
    const normalize = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();
    const keys = [slot.value, slot.label, `${slot.open}-${slot.close}`].map(normalize);

    return sortSessionPatients(
      todayCustomers.filter((customer) => {
        const value = normalize(getCustomerSession(customer));
        return value && keys.includes(value);
      })
    );
  };

  const getSessionState = (slot) =>
    todaySessionStates[String(slot.value)]?.status || "not-started";

  async function sendPatientNotification(customer) {
    const customerId = customer?._id;
    if (!customerId) return;

    try {
      setNotifyingCustomerId(customerId);

      const response = await fetch("/api/notifications/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: customer.userId,
          title: labels.notifyTitle,
          message: labels.notifyMessage,
          url: "/my-bookings",
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to send notification");
      }

      toast.success(
        isDoctor ? "Patient notified successfully!" : "Customer notified successfully!"
      );
    } catch (error) {
      console.error("Notification error:", error);
      toast.error(error.message || `Unable to notify ${labels.entityLower}`);
    } finally {
      setNotifyingCustomerId(null);
    }
  }

  const loadInitialData = useCallback(async () => {
    setLoadingSchedule(true);
    setPageError("");

    try {
      const response = await fetch(`${API.schedule}?role=${encodeURIComponent(role)}`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || result?.message || "Unable to load your profile.");
      }

      const data = result?.data || result?.profile || result;
      const profileData = data?.profile || data?.teamMember || data;
      const scheduleData = data?.schedule || profileData?.schedule || result?.schedule || {};

      setProfile({
        ...profileData,
        name: profileData?.name || profileData?.fullName || profileData?.displayName || "",
        email: profileData?.email || profileData?.emailAddress || "",
        phone: profileData?.phone || profileData?.mobile || "",
        profileImage:
          profileData?.profileImage || profileData?.image || profileData?.imageUrl || "",
        businessName:
          data?.businessName || profileData?.businessName || profileData?.clinicName || "",
        services: profileData?.services || [],
      });
      setSchedule(scheduleData);
    } catch (error) {
      setPageError(error.message || "Unable to load dashboard.");
    } finally {
      setLoadingSchedule(false);
      setLoadingInitial(false);
    }
  }, [role]);

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true);
    setPageError("");

    try {
      const params = new URLSearchParams({ role, date: selectedDate });
      if (selectedSlot) params.set("slot", selectedSlot);

      const response = await fetch(`${API.customers}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || result?.message || "Unable to load bookings.");
      }

      const list =
        result?.customers ||
        result?.patients ||
        result?.bookings ||
        result?.data?.customers ||
        result?.data?.patients ||
        result?.data?.bookings ||
        result?.data ||
        [];

      setCustomers(Array.isArray(list) ? list : []);
    } catch (error) {
      setCustomers([]);
      setPageError(error.message || "Unable to load bookings.");
    } finally {
      setLoadingCustomers(false);
    }
  }, [role, selectedDate, selectedSlot]);

  const loadTodayCustomers = useCallback(async () => {
    setLoadingToday(true);

    try {
      const params = new URLSearchParams({ role, date: getLocalDate() });
      const response = await fetch(`${API.customers}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result?.error || `Unable to load today's ${labels.entityLower}s.`
        );
      }

      const list =
        result?.customers ||
        result?.patients ||
        result?.bookings ||
        result?.data?.customers ||
        result?.data?.patients ||
        result?.data?.bookings ||
        result?.data ||
        [];

      setTodayCustomers(Array.isArray(list) ? list : []);
    } catch (error) {
      toast.error(error.message || `Unable to load today's ${labels.entityLower}s.`);
    } finally {
      setLoadingToday(false);
    }
  }, [role, labels.entityLower]);

  // Now runs for both doctor and staff
  const loadTodaySessionStates = useCallback(async () => {
    try {
      const params = new URLSearchParams({ role, date: todayDate });
      const response = await fetch(`${API.sessions}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || "Unable to load session states.");
      }

      const list = result?.sessions || result?.data?.sessions || [];
      const next = {};

      if (Array.isArray(list)) {
        for (const session of list) {
          const key = String(session?.sessionId || session?.id || session?.value || "");
          if (key) {
            next[key] = {
              ...session,
              status: session.status || "not-started",
              startedAt: session.startedAt || null,
            };
          }
        }
      }

      setTodaySessionStates(next);
    } catch (error) {
      console.error("Unable to load today's session states:", error);
    }
  }, [role, todayDate]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    loadTodayCustomers();
  }, [loadTodayCustomers]);

  useEffect(() => {
    loadTodaySessionStates();
  }, [loadTodaySessionStates]);

  async function updateTodaySession(slot, action) {
    const sessionId = String(slot?.value || "").trim();
    const sessionLabel = String(slot?.label || "").trim();
    const slotOpen = String(slot?.open || "").trim();
    const slotClose = String(slot?.close || "").trim();

    if (!sessionId || !slotOpen || !slotClose) {
      return toast.error("Session slot details are missing.");
    }

    const current = getSessionState(slot);
    if (action === "start" && current === "active") {
      return toast.error("This session is already active.");
    }
    if (action === "start" && current === "closed") {
      return toast.error("This session is already closed or cancelled.");
    }
    if (action === "close" && current !== "active") {
      return toast.error("Start the session before closing it.");
    }

    const confirmMessage = {
      start: `Start ${sessionLabel}?`,
      close: labels.closeConfirm(sessionLabel),
      cancel: `Cancel ${sessionLabel}? Waiting bookings will be moved to pending.`,
    };

    if (!window.confirm(confirmMessage[action])) return;
    if (updatingSessionId) return;

    setUpdatingSessionId(sessionId);

    try {
      const response = await fetch(API.sessions, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          action:
            action === "start"
              ? "start-session"
              : action === "close"
                ? "close-session"
                : "cancel-session",
          role,
          date: todayDate,
          sessionId,
          sessionLabel,
          slotOpen,
          slotClose,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || result?.success === false) {
        throw new Error(result?.error || result?.message || "Unable to update session.");
      }

      const updatedSession = result?.session || {};
      const status = updatedSession.status || (action === "start" ? "active" : "closed");

      setTodaySessionStates((previous) => ({
        ...previous,
        [sessionId]: {
          ...previous[sessionId],
          ...updatedSession,
          sessionId,
          sessionLabel,
          slotOpen,
          slotClose,
          status,
          cancel: action !== "start",
        },
      }));

      await Promise.all([loadTodayCustomers(), loadCustomers()]);
      toast.success(
        action === "start"
          ? "Today's session started successfully."
          : action === "close"
            ? "Today's session closed successfully."
            : `Session cancelled. ${result.bookingsUpdated || 0} bookings moved to pending.`
      );
    } catch (error) {
      toast.error(error.message || "Unable to update session.");
    } finally {
      setUpdatingSessionId("");
    }
  }

  async function closeTodaySessionAndCancelBookings(slot) {
    const sessionId = String(slot.value || "");
    const slotOpen = String(slot.open || slot.slotOpen || "");
    const slotClose = String(slot.close || slot.slotClose || "");

    if (!sessionId || !slotOpen || !slotClose) {
      toast.error("Session slot details are missing.");
      return false;
    }

    setUpdatingSessionId(sessionId);

    try {
      const response = await fetch(API.sessions, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          action: "close-session",
          role,
          date: todayDate,
          sessionId,
          sessionLabel: slot.label,
          slotOpen,
          slotClose,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || "Unable to cancel session.");
      }

      setTodaySessionStates((previous) => ({
        ...previous,
        [sessionId]: { ...previous[sessionId], status: "closed", cancel: true },
      }));

      await Promise.all([loadTodayCustomers(), loadCustomers()]);
      toast.success(
        `Session cancelled. ${result.bookingsUpdated || 0} waiting bookings moved to pending.`
      );
      return true;
    } catch (error) {
      toast.error(error.message || "Unable to cancel session.");
      return false;
    } finally {
      setUpdatingSessionId("");
    }
  }

  const startTodaySession = (slot) => updateTodaySession(slot, "start");
  const closeTodaySession = (slot) => updateTodaySession(slot, "close");

  const todayCheckupStart = (slot) => {
    const sessionId = String(slot?.sessionId || slot?.id || slot?.value || "");
    const sessionState = todaySessionStates[sessionId];

    if (sessionState?.startedAt) {
      const startedAt = new Date(sessionState.startedAt);
      if (!Number.isNaN(startedAt.getTime())) {
        return startedAt.toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
      }
    }

    return slot?.checkupStartTime || slot?.open || "Not configured";
  };

  async function startCheckup(customer) {
    const id = customer?._id || customer?.id || customer?.bookingId;
    if (!id) return toast.error("Booking ID is missing.");
    if (getCustomerStatus(customer) !== "waiting") return;

    const customerSession = getCustomerSession(customer);
    const normalizeSession = (v) => String(v || "").replace(/\s+/g, "").toLowerCase();
    const matchingSlot = todaySlots.find((slot) =>
      [slot.value, slot.label, `${slot.open}-${slot.close}`]
        .map(normalizeSession)
        .includes(normalizeSession(customerSession))
    );

    if (matchingSlot && getSessionState(matchingSlot) !== "active") {
      return toast.error(
        getSessionState(matchingSlot) === "closed"
          ? "This session is closed."
          : labels.startBlocked
      );
    }

    setUpdatingCustomerId(String(id));

    try {
      const response = await fetch(API.customers, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          bookingId: String(id),
          status: "serving",
          role,
          date: todayDate,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Unable to start ${labels.actionName}.`);
      }

      await Promise.all([loadTodayCustomers(), loadCustomers()]);
      toast.success(`${labels.actionNameCap} started.`);
    } catch (error) {
      toast.error(error.message || `Unable to start ${labels.actionName}.`);
    } finally {
      setUpdatingCustomerId("");
    }
  }

  async function completeCheckup() {
    const customer = confirmComplete;
    if (!customer) return;

    const id = customer?._id || customer?.id || customer?.bookingId;
    if (!id) return toast.error("Booking ID is missing.");

    setUpdatingCustomerId(String(id));

    try {
      const response = await fetch(API.customers, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          bookingId: String(id),
          status: "completed",
          role,
          date: todayDate,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Unable to complete ${labels.actionName}.`);
      }

      setConfirmComplete(null);
      await Promise.all([loadTodayCustomers(), loadCustomers()]);
      toast.success(labels.completeToast);
    } catch (error) {
      toast.error(error.message || `Unable to complete ${labels.actionName}.`);
    } finally {
      setUpdatingCustomerId("");
    }
  }

  const isSelectedDateHoliday = useMemo(() => {
    const holidayList = profile?.holidays || profile?.holidayDates || [];
    return isHolidayDate(selectedDate, holidayList);
  }, [selectedDate, profile?.holidays, profile?.holidayDates]);

  const slots = useMemo(() => {
    if (isSelectedDateHoliday) return [];

    const dayName = getDayName(selectedDate);
    const daySchedule =
      schedule?.[dayName] ||
      schedule?.[dayName.toLowerCase()] ||
      schedule?.[dayName.toUpperCase()] ||
      {};

    const daySlots = Array.isArray(daySchedule)
      ? daySchedule
      : Array.isArray(daySchedule?.slots)
        ? daySchedule.slots
        : [];

    return daySlots.map(normalizeSlot).filter((slot) => slot.value);
  }, [schedule, selectedDate, isSelectedDateHoliday]);

  const isBookingDateHoliday = useMemo(() => {
    const holidayList = profile?.holidays || profile?.holidayDates || [];
    return isHolidayDate(bookingForm.date, holidayList);
  }, [bookingForm.date, profile?.holidays, profile?.holidayDates]);

  const modalSlots = useMemo(() => {
    if (!bookingForm.date || isBookingDateHoliday) return [];

    const dayName = getDayName(bookingForm.date);
    const daySchedule =
      schedule?.[dayName] ||
      schedule?.[dayName.toLowerCase()] ||
      schedule?.[dayName.toUpperCase()] ||
      {};

    const daySlots = Array.isArray(daySchedule)
      ? daySchedule
      : Array.isArray(daySchedule?.slots)
        ? daySchedule.slots
        : [];

    return daySlots
      .map(normalizeSlot)
      .filter((slot) => slot.value)
      .map((slot) => {
        const isToday = bookingForm.date === todayDate;
        const sessionState = isToday
          ? todaySessionStates[String(slot.value)]?.status || "not-started"
          : "not-started";

        return { ...slot, isClosed: sessionState === "closed" };
      });
  }, [schedule, bookingForm.date, isBookingDateHoliday, todayDate, todaySessionStates]);

  useEffect(() => {
    if (!slots.length) {
      setSelectedSlot("");
      return;
    }

    setSelectedSlot((previous) =>
      previous && slots.some((slot) => slot.value === previous) ? previous : slots[0].value
    );
  }, [slots]);

  useEffect(() => {
    if (!bookingModalOpen) return;

    setBookingForm((prev) => {
      const openModalSlots = modalSlots.filter((slot) => !slot.isClosed);
      const slotStillAvailable = openModalSlots.some((slot) => slot.value === prev.slot);
      const nextSlot = slotStillAvailable ? prev.slot : openModalSlots[0]?.value || "";

      if (prev.slot === nextSlot) return prev;
      return { ...prev, slot: nextSlot };
    });
  }, [bookingModalOpen, modalSlots]);

  function handleOpenBookingModal() {
    setBookingForm({
      patientName: "",
      phone: "",
      gender: "Male",
      priority: "normal",
      date: selectedDate || getLocalDate(),
      slot: selectedSlot || slots[0]?.value || "",
    });
    setBookingModalOpen(true);
  }

  async function handleBookPatient(e) {
    e.preventDefault();

    if (!bookingForm.date) return toast.error("Please select an appointment date.");
    if (bookingForm.date < todayDate) return toast.error("Past dates cannot be selected.");
    if (isBookingDateHoliday) return toast.error("Selected date is marked as a holiday.");

    const chosenSlot = modalSlots.find((slot) => slot.value === bookingForm.slot);
    if (!chosenSlot) {
      return toast.error("Please select a valid session for the chosen appointment date.");
    }
    if (chosenSlot.isClosed) {
      return toast.error("This session has been closed for the selected date.");
    }
    if (!bookingForm.patientName?.trim()) {
      return toast.error(`Please enter ${labels.entityLower} name.`);
    }

    setBookingLoading(true);

    try {
      const actorId = profile?._id || profile?.id || profile?.userId || "";
      const actorName = profile?.name || roleLabel;

      const payload = {
        role,
        date: bookingForm.date,
        time:
          chosenSlot.time ||
          chosenSlot.checkupStartTime ||
          chosenSlot.checkupStart ||
          chosenSlot.open ||
          bookingForm.slot,
        slot: {
          open: chosenSlot.open || "",
          close: chosenSlot.close || "",
          checkupStartTime:
            chosenSlot.checkupStartTime ||
            chosenSlot.checkupStart ||
            chosenSlot.open ||
            "",
        },
        patient: {
          name: bookingForm.patientName.trim(),
          type: "walk-in",
          gender: bookingForm.gender || "",
          ...(bookingForm.age !== undefined && bookingForm.age !== ""
            ? { age: Number(bookingForm.age) }
            : {}),
        },
        phone: bookingForm.phone?.trim() || "",
        priority: bookingForm.priority || "normal",
        isEmergency: bookingForm.priority === "emergency",
        userId: actorId,
        userName: actorName,
        createdBy: { id: actorId, name: actorName, role },
        isDoctorCreated: isDoctor,
        bookingSource: role,
        serviceName: labels.serviceName,
        service: labels.service,
      };

      const response = await fetch(API.customers, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || result?.message || "Failed to book appointment.");
      }

      toast.success(
        `${isDoctor ? "Patient" : "Customer"} booked successfully!${result?.tokenNumber ? ` Token: ${result.tokenNumber}` : ""}`
      );
      setBookingModalOpen(false);
      await Promise.all([loadCustomers(), loadTodayCustomers()]);
    } catch (err) {
      toast.error(err.message || "Failed to book appointment.");
    } finally {
      setBookingLoading(false);
    }
  }

  const filteredCustomers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return customers.filter((customer) => {
      const status = getCustomerStatus(customer);
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!query) return true;

      return [
        getCustomerName(customer),
        getCustomerPhone(customer),
        getCustomerToken(customer),
        customer?.bookingReference,
        customer?.reference,
        customer?.status,
        customer?.service,
        customer?.serviceName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [customers, searchQuery, statusFilter]);

  const stats = useMemo(
    () => ({
      total: customers.length,
      waiting: customers.filter((c) => getCustomerStatus(c) === "waiting").length,
      serving: customers.filter((c) => getCustomerStatus(c) === "serving").length,
      completed: customers.filter((c) => getCustomerStatus(c) === "completed").length,
    }),
    [customers]
  );

  async function handleRefresh() {
    setRefreshing(true);
    await Promise.all([
      loadInitialData(),
      loadCustomers(),
      loadTodayCustomers(),
      loadTodaySessionStates(),
    ]);
    setRefreshing(false);
  }

  async function handleLogout() {
    if (loggingOut) return;
    if (!window.confirm("Are you sure you want to log out?")) return;

    setLoggingOut(true);
    try {
      await signOut({ callbackUrl: "/signin" });
    } catch (error) {
      console.error("Logout failed:", error);
      setLoggingOut(false);
    }
  }

  function navigate(view) {
    setActiveView(view);
    setMobileMenuOpen(false);
    setNotice("");
  }

  const firstName = profile?.name?.trim()
    ? profile.name.trim().replace(/^Dr\.?\s*/i, "").split(/\s+/)[0]
    : "";
  const welcomeName = firstName ? `${isDoctor ? "Dr. " : ""}${firstName}` : "";

  const navItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "bookings", label: labels.bookingsNav, icon: Users },
    {
      id: "today-checkup",
      label: labels.todayNav,
      icon: isDoctor ? Stethoscope : CalendarClock,
    },
    { id: "profile", label: "My profile", icon: UserRound },
  ];

  if (loadingInitial && !profile) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center px-4 ${theme.loaderBg}`}
      >
        <div className="text-center">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${theme.loaderIconWrap}`}
          >
            <LoaderCircle className="animate-spin" size={27} />
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-700">
            Preparing your dashboard...
          </p>
          <p className="mt-1 text-xs text-slate-500">{theme.loaderSubtitle}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen text-slate-800 ${theme.pageBg}`}>
      <Sidebar
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        navItems={navItems}
        activeView={activeView}
        navigate={navigate}
        profile={profile}
        roleLabel={roleLabel}
        isDoctor={isDoctor}
        handleLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <div className="min-h-screen lg:pl-[260px]">
        <Header
          activeView={activeView}
          isDoctor={isDoctor}
          selectedDate={selectedDate}
          setMobileMenuOpen={setMobileMenuOpen}
          handleOpenBookingModal={handleOpenBookingModal}
          handleRefresh={handleRefresh}
          isRefreshing={refreshing || loadingSchedule || loadingCustomers}
        />

        <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-5 sm:px-6 sm:py-7 lg:space-y-8 lg:px-8 lg:py-8">
          {pageError && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 shrink-0" size={18} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Something needs your attention</p>
                <p className="mt-1 break-words leading-6">{pageError}</p>
              </div>
              <button
                type="button"
                onClick={() => setPageError("")}
                className="shrink-0 rounded-lg p-1 hover:bg-rose-100"
                aria-label="Dismiss error"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {notice && (
            <div
              className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${theme.noticeBox}`}
            >
              <CheckCircle2 size={17} />
              {notice}
            </div>
          )}

          {/* Available for both doctor and staff with role-specific styling & labels */}
          {activeView === "today-checkup" && (
            <TodayCheckupView
              isDoctor={isDoctor}
              role={role}
              todaySlots={todaySlots}
              isTodayHoliday={isTodayHoliday}
              getTodaySessionPatients={getTodaySessionPatients}
              getSessionState={getSessionState}
              updatingSessionId={updatingSessionId}
              todayCheckupStart={todayCheckupStart}
              loadingToday={loadingToday}
              updatingCustomerId={updatingCustomerId}
              notifyingCustomerId={notifyingCustomerId}
              startTodaySession={startTodaySession}
              closeTodaySession={closeTodaySession}
              closeTodaySessionAndCancelBookings={closeTodaySessionAndCancelBookings}
              startCheckup={startCheckup}
              setConfirmComplete={setConfirmComplete}
              sendPatientNotification={sendPatientNotification}
            />
          )}

          {activeView === "overview" && (
            <OverviewView
              roleLabel={roleLabel}
              welcomeName={welcomeName}
              isDoctor={isDoctor}
              navigate={navigate}
              stats={stats}
              selectedDate={selectedDate}
              setSelectedDate={setSelectedDate}
              selectedSlot={selectedSlot}
              setSelectedSlot={setSelectedSlot}
              slots={slots}
              isSelectedDateHoliday={isSelectedDateHoliday}
              loadingCustomers={loadingCustomers}
              customers={customers}
              setSearchQuery={setSearchQuery}
            />
          )}

          {activeView === "bookings" && (
            <BookingsView
              isDoctor={isDoctor}
              selectedDate={selectedDate}
              setSelectedDate={setSelectedDate}
              selectedSlot={selectedSlot}
              setSelectedSlot={setSelectedSlot}
              slots={slots}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              customers={customers}
              stats={stats}
              filteredCustomers={filteredCustomers}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              loadingCustomers={loadingCustomers}
            />
          )}

          {activeView === "profile" && (
            <section className="space-y-5">
              <TeamProfile
                role={role}
                profile={profile || {}}
                schedule={schedule || {}}
                onProfileChange={setProfile}
                onScheduleChange={setSchedule}
                onProfileSaved={() => {
                  setNotice("Profile, schedule, and services updated successfully.");
                  window.setTimeout(() => setNotice(""), 3500);
                }}
              />
            </section>
          )}

          <BookPatientModal
            open={bookingModalOpen}
            onClose={() => setBookingModalOpen(false)}
            role={role}
            profile={profile}
            bookingForm={bookingForm}
            setBookingForm={setBookingForm}
            bookingLoading={bookingLoading}
            todayDate={todayDate}
            modalSlots={modalSlots}
            isBookingDateHoliday={isBookingDateHoliday}
            onSubmit={handleBookPatient}
          />

          <ConfirmCompleteModal
            isDoctor={isDoctor}
            customer={confirmComplete}
            updatingCustomerId={updatingCustomerId}
            onClose={() => setConfirmComplete(null)}
            onConfirm={completeCheckup}
          />

          <Footer />
        </main>
      </div>

      <EnableNotifications />
      <GoUpButton />
    </div>
  );
}