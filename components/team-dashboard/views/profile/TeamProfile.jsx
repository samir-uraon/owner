import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Pencil, UserRound } from "lucide-react";
import { toast } from "react-toastify";
import { API } from "../../utils/constants";
import { normalizeTeamServices } from "../../utils/patientUtils";
import ProfileForm from "./ProfileForm";
import ProfileInfoView from "./ProfileInfoView";
import HolidayManager from "./HolidayManager";
import WeeklySchedule from "./WeeklySchedule";

export default function TeamProfile({
  role,
  profile,
  schedule,
  onProfileSaved,
  onProfileChange,
  onScheduleChange,
}) {
  const isDoctor = role === "doctor";

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    experience: "",
    specialization: "",
    fee: "",
    duration: "",
    services: [],
    profileImage: "",
    businessName: "",
  });

  useEffect(() => {
    setForm({
      name: profile?.name || "",
      email: profile?.email || "",
      phone: profile?.phone || "",
      experience: profile?.experience ?? "",
      specialization: profile?.specialization || "",
      fee: profile?.fee ?? "",
      duration: profile?.duration ?? "",
      services: normalizeTeamServices(profile?.services),
      profileImage: profile?.profileImage || "",
      businessName: profile?.businessName || "",
    });
  }, [profile]);

  const hasProfileChanges = useMemo(() => {
    const normalizeStr = (val) => String(val ?? "").trim();

    const baseChanged =
      normalizeStr(form.name) !== normalizeStr(profile?.name) ||
      normalizeStr(form.email).toLowerCase() !==
        normalizeStr(profile?.email).toLowerCase() ||
      normalizeStr(form.phone) !== normalizeStr(profile?.phone) ||
      normalizeStr(form.experience) !== normalizeStr(profile?.experience) ||
      normalizeStr(form.profileImage) !== normalizeStr(profile?.profileImage);

    if (baseChanged) return true;

    if (isDoctor) {
      return (
        normalizeStr(form.specialization) !== normalizeStr(profile?.specialization) ||
        normalizeStr(form.fee) !== normalizeStr(profile?.fee) ||
        normalizeStr(form.duration) !== normalizeStr(profile?.duration)
      );
    }

    const initialServices = normalizeTeamServices(profile?.services).map((s) =>
      s.name.trim()
    );
    const currentServices = form.services.map((s) => s.name.trim());

    if (initialServices.length !== currentServices.length) return true;
    return currentServices.some((name, idx) => name !== initialServices[idx]);
  }, [form, profile, isDoctor]);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setError("");
    setSuccess("");
  }

  function updateStaffService(index, field, value) {
    setForm((previous) => ({
      ...previous,
      services: previous.services.map((service, serviceIndex) =>
        serviceIndex === index ? { ...service, [field]: value } : service
      ),
    }));
    setError("");
    setSuccess("");
  }

  function addStaffService() {
    setForm((previous) => ({
      ...previous,
      services: [
        ...previous.services,
        { id: `new-${Date.now()}`, name: "", charge: "" },
      ],
    }));
  }

  function removeStaffService(index) {
    setForm((previous) => ({
      ...previous,
      services: previous.services.filter((_, i) => i !== index),
    }));
  }

  function cancelEditing() {
    setEditing(false);
    setError("");
    setSuccess("");
    setForm({
      name: profile?.name || "",
      email: profile?.email || "",
      phone: profile?.phone || "",
      experience: profile?.experience ?? "",
      specialization: profile?.specialization || "",
      fee: profile?.fee ?? "",
      duration: profile?.duration ?? "",
      services: normalizeTeamServices(profile?.services),
      profileImage: profile?.profileImage || "",
      businessName: profile?.businessName || "",
    });
  }

  async function uploadProfileImage(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file.")
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size must be 5 MB or less.");
      setError("Image size must be 5 MB or less.");

      return;
    }

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      const body = new FormData();
      body.append("image", file);
      body.append("file", file);

      const response = await fetch(API.uploadImage, { method: "POST", body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || result?.message || "Image upload failed.");
      }

      const imageUrl =
        result?.url || result?.imageUrl || result?.profileImage || result?.data?.url;
      if (!imageUrl) {
        throw new Error("The server did not return an image URL.");
      }

      update("profileImage", imageUrl);
      toast.success("Image Uploaded!");
      setSuccess("Image uploaded. Save your profile to apply changes.");
    } catch (uploadError) {
          toast.error(uploadError.message || "Unable to upload image.");

      setError(uploadError.message || "Unable to upload image.");
    } finally {
      setUploading(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (saving || uploading || !hasProfileChanges) return;

    if (!form.name.trim()) {
    toast.error("Please enter your name.");
      setError("Please enter your name.");
      return;
    }
    if (!isDoctor && form.services.some((s) => !s.name.trim())) {
            toast.error("Please enter a name for every staff service.");
      setError("Please enter a name for every staff service.");
      return;
    }
    if (
      isDoctor &&
      (form.fee === "" || !Number.isFinite(Number(form.fee)) || Number(form.fee) < 0)
    ) {
            toast.error("Please enter a valid consultation charge.");

      setError("Please enter a valid consultation charge.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const staffServices = form.services.map((s) => s.name.trim()).filter(Boolean);
      const payload = {
        role,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        profileImage: form.profileImage,
        experience: form.experience === "" ? null : Number(form.experience),
      };

      if (isDoctor) {
        payload.specialization = form.specialization.trim();
        payload.fee = Number(form.fee);
        payload.duration = form.duration === "" ? null : Number(form.duration);
        payload.services = [{ name: "General Consultation", charge: Number(form.fee) }];
      } else {
        payload.services = staffServices;
      }

      const response = await fetch(API.profile, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result?.error || result?.message || "Unable to save profile and services."
        );
      }

      const returnedProfile =
        result?.profile || result?.data?.profile || result?.data || {};

      const updatedProfile = {
        ...profile,
        ...returnedProfile,
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        profileImage: payload.profileImage,
        experience: payload.experience,
        ...(isDoctor
          ? {
              specialization: payload.specialization,
              fee: payload.fee,
              duration: payload.duration,
              services: payload.services,
            }
          : { services: staffServices }),
      };

      onProfileChange?.(updatedProfile);
      onProfileSaved?.(updatedProfile);
      setEditing(false);
      toast.success("Profile saved successfully");
    } catch (saveError) {
          toast.error(saveError.message || "Unable to save changes.");
  
      setError(saveError.message || "Unable to save changes.");
    } finally {
      setSaving(false);
    }
  }

  const displayedServices = normalizeTeamServices(profile?.services);

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm sm:rounded-3xl">
        <div className="h-24 bg-gradient-to-r from-violet-700 via-indigo-600 to-indigo-500 sm:h-32" />

        <div className="px-4 pb-5 sm:px-7 sm:pb-7">
          <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex min-w-0 items-end gap-3 sm:gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-violet-100 text-violet-700 shadow-sm sm:h-24 sm:w-24">
                {form.profileImage ? (
                  <img
                    src={form.profileImage}
                    alt="Profile"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound size={34} />
                )}
              </div>

              <div className="min-w-0 pb-1">
                <h2 className="truncate text-lg font-bold text-slate-900 sm:text-xl">
                  {profile?.name || "Your profile"}
                </h2>
                <p className="mt-1 text-sm capitalize text-slate-500">
                  {isDoctor ? "Doctor profile" : "Staff profile"}
                </p>
              </div>
            </div>

            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setSuccess("");
                  setError("");
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 sm:w-auto"
              >
                <Pencil size={16} />
                Edit profile
              </button>
            )}
          </div>

          {error && (
            <div className="mt-5 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mt-5 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {editing ? (
            <ProfileForm
              isDoctor={isDoctor}
              form={form}
              update={update}
              uploading={uploading}
              saving={saving}
              hasProfileChanges={hasProfileChanges}
              uploadProfileImage={uploadProfileImage}
              addStaffService={addStaffService}
              updateStaffService={updateStaffService}
              removeStaffService={removeStaffService}
              cancelEditing={cancelEditing}
              onSubmit={saveProfile}
            />
          ) : (
            <div className="mt-7 space-y-6">
              <ProfileInfoView
                isDoctor={isDoctor}
                profile={profile}
                displayedServices={displayedServices}
              />

              {isDoctor && (
                <HolidayManager
                  profile={profile}
                  onProfileChange={onProfileChange}
                  onProfileSaved={onProfileSaved}
                />
              )}
            </div>
          )}

          <WeeklySchedule
            role={role}
            isDoctor={isDoctor}
            schedule={schedule}
            profile={profile}
            onScheduleChange={onScheduleChange}
            onProfileChange={onProfileChange}
            onProfileSaved={onProfileSaved}
            setError={setError}
            setSuccess={setSuccess}
          />
        </div>
      </div>
    </div>
  );
}