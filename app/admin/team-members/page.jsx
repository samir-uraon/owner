
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  UserRound,
  Mail,
  Phone,
  Briefcase,
  IndianRupee,
  Clock,
  Building2,
  CalendarDays,
  Eye,
  X,
  ShieldCheck,
  Bell,
  AlertCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";

const WEEK_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export default function AdminTeamMembersPage() {
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);

  // ==========================================
  // FETCH MEMBERS
  // ==========================================

  const fetchMembers = useCallback(async () => {
    try {
      setLoading(true);

      const params = new URLSearchParams({
        search,
        role,
        page: String(page),
        limit: "10",
      });

      const response = await fetch(
        `/api/admin/team-members?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load team members"
        );
      }

      setMembers(data.members || []);

      setPagination(
        data.pagination || {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 0,
        }
      );
    } catch (error) {
      toast.error(
        error.message || "Failed to load team members"
      );
    } finally {
      setLoading(false);
    }
  }, [search, role, page]);

  useEffect(() => {
    const timer = setTimeout(fetchMembers, 300);

    return () => clearTimeout(timer);
  }, [fetchMembers]);

  // ==========================================
  // SUSPEND / ACTIVATE TEAM MEMBER
  // ==========================================

  const handleStatusChange = async (member) => {
    if (updatingId) return;

    const isSuspended =
      member.isSuspended === true ||
      member.status?.toLowerCase() === "suspended";

    const action = isSuspended ? "activate" : "suspend";

    const confirmed = window.confirm(
      action === "suspend"
        ? `Are you sure you want to suspend ${member.name}?`
        : `Are you sure you want to activate ${member.name}?`
    );

    if (!confirmed) return;

    try {
      setUpdatingId(member.id);

      const response = await fetch(
        "/api/admin/team-members",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            id: member.id,
            action,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Failed to update member status"
        );
      }

      const updatedMember = {
        ...member,
        isActive: data.isActive,
        isSuspended: data.isSuspended,
        status: data.status,
        updatedAt: new Date().toISOString(),
      };

      // Update table immediately
      setMembers((previous) =>
        previous.map((item) =>
          item.id === member.id
            ? updatedMember
            : item
        )
      );

      // Update details modal if open
      setSelectedMember((previous) =>
        previous?.id === member.id
          ? updatedMember
          : previous
      );

      toast.success(data.message);

    } catch (error) {
      toast.error(
        error.message || "Unable to update member status"
      );
    } finally {
      setUpdatingId(null);
    }
  };

  // ==========================================
  // HELPERS
  // ==========================================

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDateTime = (value) => {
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
  };

  const formatCategory = (category) => {
    if (!category) return "—";

    return category
      .split("-")
      .map(
        (word) =>
          word.charAt(0).toUpperCase() + word.slice(1)
      )
      .join(" ");
  };

  const statusClass = (status) => {
    switch (String(status).toLowerCase()) {
      case "active":
        return "bg-emerald-50 text-emerald-700";

      case "suspended":
        return "bg-red-50 text-red-700";

      default:
        return "bg-gray-100 text-gray-600";
    }
  };

  // ==========================================
  // DETAIL COMPONENTS
  // ==========================================

  const DetailItem = ({ label, value }) => (
    <div className="min-w-0 space-y-1">
      <p className="text-xs font-medium text-gray-500">
        {label}
      </p>

      <p className="break-words text-sm font-medium text-gray-900">
        {value ?? "—"}
      </p>
    </div>
  );

  const DetailSection = ({
    title,
    icon: Icon,
    children,
  }) => (
    <section className="space-y-4">
      <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
        <Icon size={18} className="text-violet-600" />

        <h3 className="font-semibold text-gray-900">
          {title}
        </h3>
      </div>

      {children}
    </section>
  );

  // ==========================================
  // MEMBER DETAILS MODAL
  // ==========================================

  const MemberDetailsModal = ({ member, onClose }) => {
    if (!member) return null;

    const isDoctor = member.role === "doctor";

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6"
        onClick={onClose}
      >
        <div
          className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          {/* HEADER */}

          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Member Details
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                Complete team member information
              </p>
            </div>

            <button
              onClick={onClose}
              className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              aria-label="Close details"
            >
              <X size={20} />
            </button>
          </div>

          {/* MODAL BODY */}

          <div className="overflow-y-auto p-5 sm:p-6">
            <div className="space-y-8">

              {/* PROFILE */}

              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                {member.profileImage ? (
                  <img
                    src={member.profileImage}
                    alt={member.name}
                    className="h-20 w-20 rounded-2xl border border-gray-100 object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
                    {isDoctor ? (
                      <Stethoscope size={30} />
                    ) : (
                      <UserRound size={30} />
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <h3 className="text-xl font-bold text-gray-900">
                    {member.name}
                  </h3>

                  <p className="mt-1 text-sm text-gray-500">
                    {member.role} · {formatCategory(member.category)}
                  </p>

                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${statusClass(
                      member.status
                    )}`}
                  >
                    {member.status}
                  </span>

                  <button
                    onClick={() => handleStatusChange(member)}
                    disabled={updatingId === member.id}
                    className={`mt-3 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      member.isSuspended ||
                      member.status?.toLowerCase() === "suspended"
                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "bg-red-50 text-red-700 hover:bg-red-100"
                    }`}
                  >
                    {updatingId === member.id ? (
                      <>
                        <RefreshCw
                          size={14}
                          className="animate-spin"
                        />
                        Updating...
                      </>
                    ) : member.isSuspended ||
                      member.status?.toLowerCase() === "suspended" ? (
                      "Activate Account"
                    ) : (
                      "Suspend Account"
                    )}
                  </button>
                </div>
              </div>

              {/* PERSONAL INFORMATION */}

              <DetailSection
                title="Personal Information"
                icon={UserRound}
              >
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <DetailItem label="Full Name" value={member.name} />
                  <DetailItem label="Phone" value={member.phone} />
                  <DetailItem label="Email" value={member.email} />
                  <DetailItem label="Member ID" value={member.id} />
                  <DetailItem label="Role" value={member.role} />
                  <DetailItem
                    label="Category"
                    value={formatCategory(member.category)}
                  />
                </div>
              </DetailSection>

              {/* PROFESSIONAL INFORMATION */}

              {isDoctor && (
                <DetailSection
                  title="Professional Information"
                  icon={Briefcase}
                >
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    <DetailItem
                      label="Specialization"
                      value={member.specialization}
                    />

                    <DetailItem
                      label="Experience"
                      value={
                        member.experience != null
                          ? `${member.experience} years`
                          : "—"
                      }
                    />

                    <DetailItem
                      label="Consultation Duration"
                      value={
                        member.duration != null
                          ? `${member.duration} minutes`
                          : "—"
                      }
                    />

                    <DetailItem
                      label="Consultation Fee"
                      value={
                        member.fee != null
                          ? `₹${member.fee}`
                          : "—"
                      }
                    />

                    <DetailItem
                      label="Booking Charge"
                      value={
                        member.bookingCharge != null
                          ? `₹${member.bookingCharge}`
                          : "—"
                      }
                    />
                  </div>

                  {/* SERVICES */}

                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold text-gray-900">
                      Services
                    </h4>

                    {member.services?.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border border-gray-100">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-gray-50 text-xs text-gray-500">
                            <tr>
                              <th className="px-4 py-3 font-semibold">
                                Service Name
                              </th>
                              <th className="px-4 py-3 font-semibold">
                                Charge
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-gray-100">
                            {member.services.map(
                              (service, index) => (
                                <tr key={index}>
                                  <td className="px-4 py-3 text-gray-900">
                                    {service.name || "—"}
                                  </td>

                                  <td className="px-4 py-3 font-medium text-gray-900">
                                    ₹{service.charge ?? 0}
                                  </td>
                                </tr>
                              )
                            )}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500">
                        No services added.
                      </p>
                    )}
                  </div>
                </DetailSection>
              )}

              {/* WEEKLY SCHEDULE */}

              {isDoctor && (
                <DetailSection
                  title="Weekly Schedule"
                  icon={Clock}
                >
                  <div className="space-y-3">
                    {WEEK_DAYS.map((day) => {
                      const daySchedule =
                        member.schedule?.[day];

                      const slots =
                        daySchedule?.slots || [];

                      return (
                        <div
                          key={day}
                          className="rounded-xl border border-gray-200 p-4"
                        >
                          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                              <p className="font-semibold text-gray-900">
                                {day}
                              </p>

                              <p className="mt-1 text-xs text-gray-500">
                                {daySchedule?.active
                                  ? "Working Day"
                                  : "Day Off"}
                              </p>
                            </div>

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-medium ${
                                daySchedule?.active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {daySchedule?.active
                                ? "Active"
                                : "Inactive"}
                            </span>
                          </div>

                          {slots.length > 0 && (
                            <div className="mt-3 space-y-2">
                              {slots.map((slot, index) => (
                                <div
                                  key={index}
                                  className="rounded-lg bg-gray-50 p-3"
                                >
                                  <p className="mb-3 text-xs font-semibold text-gray-600">
                                    Slot {index + 1}
                                  </p>

                                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                    <DetailItem
                                      label="Opening"
                                      value={slot.open}
                                    />

                                    <DetailItem
                                      label="Closing"
                                      value={slot.close}
                                    />

                                    <DetailItem
                                      label="Checkup Start"
                                      value={slot.checkupStartTime}
                                    />

                                    <DetailItem
                                      label="Capacity"
                                      value={slot.capacity}
                                    />
                                  </div>

                                  <div className="mt-3 border-t border-gray-200 pt-3">
                                    <DetailItem
                                      label="Slot Status"
                                      value={
                                        slot.active
                                          ? "Active"
                                          : "Inactive"
                                      }
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {slots.length === 0 && (
                            <p className="mt-3 text-xs text-gray-500">
                              No time slots configured.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </DetailSection>
              )}

              {/* HOLIDAY DATES */}

              {isDoctor && (
                <DetailSection
                  title="Holiday Dates"
                  icon={CalendarDays}
                >
                  {member.holidayDates?.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {member.holidayDates.map(
                        (date, index) => (
                          <span
                            key={`${date}-${index}`}
                            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800"
                          >
                            {formatDate(date)}
                          </span>
                        )
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">
                      No holidays configured.
                    </p>
                  )}
                </DetailSection>
              )}

              {/* EMERGENCY CONFIGURATION */}

              {isDoctor && (
                <DetailSection
                  title="Emergency Configuration"
                  icon={AlertCircle}
                >
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <DetailItem
                      label="Emergency Booking"
                      value={
                        member.isEmergency
                          ? "Enabled"
                          : "Disabled"
                      }
                    />

                    <DetailItem
                      label="Emergency Booking Charge"
                      value={
                        member.emergencyBookingCharge != null
                          ? `₹${member.emergencyBookingCharge}`
                          : "—"
                      }
                    />
                  </div>
                </DetailSection>
              )}

              {/* BUSINESS INFORMATION */}

            {/* BUSINESS INFORMATION */}

<DetailSection
  title="Business Information"
  icon={Building2}
>
  <div className="space-y-6">

    {/* BUSINESS DETAILS */}

    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-gray-900">
        Clinic / Business Details
      </h4>

      {member.clinicInfo ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem
            label="Business Name"
            value={member.clinicInfo.name}
          />

          <DetailItem
            label="Category"
            value={formatCategory(
              member.clinicInfo.category
            )}
          />

          <DetailItem
            label="Business ID"
            value={member.clinicInfo.id}
          />

          <DetailItem
            label="Business Phone"
            value={member.clinicInfo.phone}
          />

          <DetailItem
            label="Business Email"
            value={member.clinicInfo.email}
          />

          <DetailItem
            label="Business Owner ID"
            value={member.clinicInfo.ownerId}
          />

          <div className="sm:col-span-2 lg:col-span-3">
            <DetailItem
              label="Business Address"
              value={member.clinicInfo.address}
            />
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-500">
          Business information not available.
        </p>
      )}
    </div>

    {/* OWNER DETAILS */}

    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-gray-900">
        Owner Information
      </h4>

      {member.ownerInfo ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem
            label="Owner Name"
            value={member.ownerInfo.name}
          />

          <DetailItem
            label="Owner ID"
            value={member.ownerInfo.id}
          />

          <DetailItem
            label="Owner Phone"
            value={member.ownerInfo.phone}
          />

          <DetailItem
            label="Owner Email"
            value={member.ownerInfo.email}
          />
        </div>
      ) : (
        <p className="text-sm text-gray-500">
          Owner information not available.
        </p>
      )}
    </div>

    {/* TEAM MEMBER RELATIONSHIPS */}

    <div className="grid grid-cols-1 gap-5 border-t border-gray-100 pt-4 sm:grid-cols-2">
      <DetailItem
        label="Team Member Owner ID"
        value={member.ownerId}
      />

      <DetailItem
        label="Team Member Clinic ID"
        value={member.clinicId}
      />
    </div>

  </div>
</DetailSection>

              {/* ACCOUNT INFORMATION */}

              <DetailSection
                title="Account Information"
                icon={ShieldCheck}
              >
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <DetailItem
                    label="Account Status"
                    value={member.status}
                  />

                  <DetailItem
                    label="Must Change Password"
                    value={
                      member.mustChangePassword
                        ? "Yes"
                        : "No"
                    }
                  />

                  <DetailItem
                    label="Created At"
                    value={formatDateTime(member.createdAt)}
                  />

                  <DetailItem
                    label="Last Updated"
                    value={formatDateTime(member.updatedAt)}
                  />
                </div>
              </DetailSection>

              {/* NOTIFICATION SETTINGS */}

              <DetailSection
                title="Notification Settings"
                icon={Bell}
              >
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <DetailItem
                    label="Web Push Notifications"
                    value={
                      member.webPushEnabled
                        ? "Enabled"
                        : "Disabled"
                    }
                  />

                  <DetailItem
                    label="Mobile Push Notifications"
                    value={
                      member.expoPushEnabled
                        ? "Enabled"
                        : "Disabled"
                    }
                  />
                </div>
              </DetailSection>
            </div>
          </div>

          {/* FOOTER */}

          <div className="flex justify-end border-t border-gray-100 px-5 py-4">
            <button
              onClick={onClose}
              className="rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-black"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // MAIN PAGE
  // ==========================================

  return (
    <div className="min-h-screen bg-[#f7f8fc] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-violet-600">
              <Users size={17} />
              Platform Management
            </div>

            <h1 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">
              Team Members
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Monitor doctors and staff registered across Zeriy.
            </p>
          </div>

          <button
            onClick={fetchMembers}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* STATISTICS */}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Matching Members
            </p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {pagination.total.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Current Page
            </p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {pagination.totalPages
                ? pagination.page
                : 0}

              <span className="ml-2 text-base font-medium text-gray-400">
                / {pagination.totalPages}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Members Displayed
            </p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {members.length}
            </p>
          </div>
        </div>

        {/* FILTERS */}

        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search name, email, phone or specialization..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-4 text-sm text-gray-900 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>

            <select
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            >
              <option value="all">All Roles</option>
              <option value="doctor">Doctors</option>
              <option value="staff">Staff</option>
            </select>
          </div>
        </div>

        {/* TEAM DIRECTORY */}

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">
              Team Directory
            </h2>

            <span className="text-xs text-gray-400">
              {pagination.total.toLocaleString("en-IN")} records
            </span>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-gray-500">
              <RefreshCw
                size={18}
                className="animate-spin text-violet-600"
              />
              Loading team members...
            </div>
          ) : members.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <div className="rounded-2xl bg-violet-50 p-4 text-violet-600">
                <Users size={30} />
              </div>

              <h3 className="mt-4 font-semibold text-gray-800">
                No team members found
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                Try another search or role filter.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1250px] text-left">
                  <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">
                        Member
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Contact
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Professional
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Business
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Status
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Joined
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Details
                      </th>

                      <th className="px-5 py-4 font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {members.map((member) => {
                      const isDoctor = member.role === "doctor";

                      const MemberIcon = isDoctor
                        ? Stethoscope
                        : UserRound;

                      const isSuspended =
                        member.isSuspended === true ||
                        member.status?.toLowerCase() === "suspended";

                      const isUpdating =
                        updatingId === member.id;

                      return (
                        <tr
                          key={member.id}
                          className="transition hover:bg-gray-50"
                        >
                          {/* MEMBER */}

                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              {member.profileImage ? (
                                <img
                                  src={member.profileImage}
                                  alt={member.name}
                                  className="h-11 w-11 rounded-xl border border-gray-100 object-cover"
                                  onError={(event) => {
                                    event.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : (
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                                  <MemberIcon size={19} />
                                </div>
                              )}

                              <div>
                                <p className="font-semibold text-gray-900">
                                  {member.name}
                                </p>

                                <p className="mt-0.5 text-xs text-gray-400">
                                  ID: {member.id}
                                </p>

                                <p className="mt-1 text-xs text-gray-500">
                                  {member.role} · {formatCategory(member.category)}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* CONTACT */}

                          <td className="px-5 py-4">
                            <div className="space-y-2 text-sm text-gray-600">
                              {member.email && (
                                <p className="flex items-center gap-2">
                                  <Mail size={14} className="shrink-0 text-gray-400" />
                                  {member.email}
                                </p>
                              )}

                              {member.phone && (
                                <p className="flex items-center gap-2">
                                  <Phone size={14} className="shrink-0 text-gray-400" />
                                  {member.phone}
                                </p>
                              )}

                              {!member.email && !member.phone && "—"}
                            </div>
                          </td>

                          {/* PROFESSIONAL */}

                          <td className="px-5 py-4">
                            {isDoctor ? (
                              <div className="space-y-1.5 text-sm text-gray-700">
                                <p className="flex items-center gap-2 font-medium">
                                  <Briefcase size={14} className="text-gray-400" />
                                  {member.specialization || "—"}
                                </p>

                                <p className="text-xs text-gray-500">
                                  Experience: {member.experience ?? "—"} years
                                </p>

                                <div className="flex items-center gap-3 text-xs text-gray-500">
                                  <span className="flex items-center gap-1">
                                    <IndianRupee size={12} />
                                    {member.fee ?? "—"}
                                  </span>

                                  <span className="flex items-center gap-1">
                                    <Clock size={12} />
                                    {member.duration != null
                                      ? `${member.duration} min`
                                      : "—"}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-sm text-gray-500">
                                Staff Member
                              </span>
                            )}
                          </td>

                          {/* BUSINESS */}

                    {/* BUSINESS */}

<td className="px-5 py-4">
  <div className="min-w-[190px] space-y-2 text-xs">
    <div>
      <p className="font-semibold text-gray-900">
        {member.clinicInfo?.name || "Business not found"}
      </p>

      <p className="mt-0.5 text-gray-500">
        {formatCategory(
          member.clinicInfo?.category || member.category
        )}
      </p>
    </div>

    <div className="space-y-1 text-gray-500">
      <p className="flex items-center gap-2">
        <UserRound size={13} className="shrink-0" />
        {member.ownerInfo?.name || "Owner not found"}
      </p>

      {member.clinicInfo?.address && (
        <p className="break-words">
          {member.clinicInfo.address}
        </p>
      )}

      {member.clinicInfo?.phone && (
        <p>{member.clinicInfo.phone}</p>
      )}
    </div>
  </div>
</td>

                          {/* STATUS */}

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(
                                member.status
                              )}`}
                            >
                              {member.status}
                            </span>

                            
                          </td>

                          {/* JOINED */}

                          <td className="px-5 py-4">
                            <div className="flex items-center gap-2 text-sm text-gray-500">
                              <CalendarDays
                                size={14}
                                className="text-gray-400"
                              />
                              {formatDate(member.createdAt)}
                            </div>
                          </td>

                          {/* DETAILS */}

                          <td className="px-5 py-4">
                            <button
                              onClick={() => setSelectedMember(member)}
                              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                            >
                              <Eye size={15} />
                              View
                            </button>
                          </td>

                          {/* SUSPEND / ACTIVATE */}

                          <td className="px-5 py-4">
                            <button
                              onClick={() => handleStatusChange(member)}
                              disabled={Boolean(updatingId)}
                              className={`inline-flex min-w-[105px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                isSuspended
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  : "bg-red-50 text-red-700 hover:bg-red-100"
                              }`}
                            >
                              {isUpdating ? (
                                <>
                                  <RefreshCw
                                    size={14}
                                    className="animate-spin"
                                  />
                                  Updating
                                </>
                              ) : isSuspended ? (
                                "Activate"
                              ) : (
                                "Suspend"
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION */}

              <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-500">
                  Showing {members.length} of {pagination.total} members
                </p>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setPage((current) =>
                        Math.max(1, current - 1)
                      )
                    }
                    disabled={page <= 1 || loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <span className="px-2 text-sm text-gray-600">
                    {pagination.page} / {pagination.totalPages}
                  </span>

                  <button
                    onClick={() =>
                      setPage((current) =>
                        Math.min(
                          pagination.totalPages,
                          current + 1
                        )
                      )
                    }
                    disabled={
                      page >= pagination.totalPages ||
                      loading
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* MEMBER DETAILS MODAL */}

      {selectedMember && (
        <MemberDetailsModal
          member={selectedMember}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </div>
  );
}
