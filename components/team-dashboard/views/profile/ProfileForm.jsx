import { AlertCircle, LoaderCircle, Plus, Save, Upload, X } from "lucide-react";
import { Field } from "../../ui/Field";
import { inputClass } from "../../utils/constants";

export default function ProfileForm({
  isDoctor,
  form,
  update,
  uploading,
  saving,
  hasProfileChanges,
  uploadProfileImage,
  addStaffService,
  updateStaffService,
  removeStaffService,
  cancelEditing,
  onSubmit,
}) {
  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-8">
      <section>
        <h3 className="text-sm font-bold text-slate-900">Personal information</h3>
        <p className="mt-1 text-sm text-slate-500">
          Update your team account details.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input
              className={inputClass}
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              required
              maxLength={100}
              placeholder="Enter your full name"
            />
          </Field>

          <Field label="Email address">
            <input
              className={inputClass}
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
              type="email"
              required
              maxLength={254}
              placeholder="Enter your email address"
            />
          </Field>

          <Field label="Phone number">
            <input
              className={inputClass}
              value={form.phone}
              onChange={(event) => update("phone", event.target.value)}
              type="tel"
              maxLength={20}
              placeholder="Enter phone number"
            />
          </Field>

          <Field label="Experience (years)">
            <input
              className={inputClass}
              value={form.experience}
              onChange={(event) => update("experience", event.target.value)}
              type="number"
              min="0"
              max="100"
              placeholder="e.g. 3"
            />
          </Field>

          {isDoctor && (
            <>
              <Field label="Specialization">
                <input
                  className={inputClass}
                  value={form.specialization}
                  onChange={(event) => update("specialization", event.target.value)}
                  maxLength={100}
                  placeholder="e.g. General Physician"
                />
              </Field>

              <Field label="Consultation charge (₹)">
                <input
                  className={inputClass}
                  value={form.fee}
                  onChange={(event) => update("fee", event.target.value)}
                  type="number"
                  min="0"
                  step="1"
                  required
                  placeholder="e.g. 500"
                />
              </Field>

              <Field label="Appointment duration (minutes)">
                <input
                  className={inputClass}
                  value={form.duration}
                  onChange={(event) => update("duration", event.target.value)}
                  type="number"
                  min="1"
                  step="1"
                  placeholder="e.g. 20"
                />
              </Field>
            </>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 p-4">
        <h3 className="text-sm font-semibold text-slate-800">Profile photo</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          JPG, PNG or WebP. Maximum file size: 5 MB.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            {uploading ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <Upload size={17} />
            )}
            {uploading ? "Uploading..." : "Choose image"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              disabled={uploading}
              onChange={(event) => {
                uploadProfileImage(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>

          {form.profileImage && (
            <button
              type="button"
              onClick={() => update("profileImage", "")}
              className="text-sm font-medium text-rose-600 hover:text-rose-700"
            >
              Remove photo
            </button>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Services</h3>
            <p className="mt-1 text-sm text-slate-500">
              {isDoctor
                ? "General Consultation is fixed. You can change its charge."
                : "Add the services you provide as a staff member."}
            </p>
          </div>

          {!isDoctor && (
            <button
              type="button"
              onClick={addStaffService}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-100"
            >
              <Plus size={16} />
              Add service
            </button>
          )}
        </div>

        {isDoctor ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50/60 p-4">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">General Consultation</p>
              <p className="mt-1 text-xs text-slate-500">
                Fixed service · Cannot be removed
              </p>
            </div>

            <p className="shrink-0 text-lg font-bold text-violet-700">
              ₹{form.fee === "" ? "—" : form.fee}
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {form.services.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  No services added
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Use Add service to create your first service.
                </p>
              </div>
            )}

            {form.services.map((service, index) => (
              <div
                key={service.id}
                className="flex items-start gap-3 rounded-xl border border-slate-200 p-3"
              >
                <div className="min-w-0 flex-1">
                  <Field label={`Service ${index + 1}`}>
                    <input
                      className={inputClass}
                      value={service.name}
                      onChange={(event) =>
                        updateStaffService(index, "name", event.target.value)
                      }
                      placeholder="e.g. Reception, Billing"
                      maxLength={100}
                    />
                  </Field>
                </div>

                <button
                  type="button"
                  onClick={() => removeStaffService(index)}
                  aria-label={`Remove service ${index + 1}`}
                  className="mt-7 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-100 text-rose-600 hover:bg-rose-50"
                >
                  <X size={17} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={cancelEditing}
          disabled={saving || uploading}
          className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Cancel
        </button>

        {hasProfileChanges && (
          <button
            type="submit"
            disabled={saving || uploading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving profile..." : "Save profile"}
          </button>
        )}
      </div>
    </form>
  );
}