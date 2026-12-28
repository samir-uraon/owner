import { BriefcaseMedical } from "lucide-react";
import { InfoItem } from "../../ui/Field";

export default function ProfileInfoView({ isDoctor, profile, displayedServices }) {
  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-sm font-bold text-slate-900">Personal information</h3>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InfoItem label="Full name" value={profile?.name} />
          <InfoItem label="Email address" value={profile?.email} />
          <InfoItem label="Phone number" value={profile?.phone} />
          <InfoItem
            label="Experience"
            value={
              profile?.experience !== null &&
              profile?.experience !== undefined &&
              profile?.experience !== ""
                ? `${profile.experience} years`
                : ""
            }
          />
          {isDoctor && (
            <>
              <InfoItem label="Specialization" value={profile?.specialization} />
              <InfoItem
                label="Consultation charge"
                value={
                  profile?.fee !== null &&
                  profile?.fee !== undefined &&
                  profile?.fee !== ""
                    ? `₹${profile.fee}`
                    : ""
                }
              />
              <InfoItem
                label="Appointment duration"
                value={
                  profile?.duration !== null &&
                  profile?.duration !== undefined &&
                  profile?.duration !== ""
                    ? `${profile.duration} minutes`
                    : ""
                }
              />
            </>
          )}
          <InfoItem label="Business / clinic" value={profile?.businessName} />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
        <h3 className="font-bold text-slate-900">Services</h3>
        {isDoctor ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50/60 p-4">
            <div>
              <p className="font-semibold text-slate-900">General Consultation</p>
              <p className="mt-1 text-xs text-slate-500">Fixed doctor service</p>
            </div>
            <p className="text-lg font-bold text-violet-700">₹{profile?.fee ?? "—"}</p>
          </div>
        ) : displayedServices.length ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {displayedServices.map((service, index) => (
              <div
                key={service.id || index}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                  <BriefcaseMedical size={18} />
                </div>
                <p className="break-words text-sm font-semibold text-slate-800">
                  {service.name || "Unnamed service"}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No services have been added.</p>
        )}
      </section>
    </div>
  );
}