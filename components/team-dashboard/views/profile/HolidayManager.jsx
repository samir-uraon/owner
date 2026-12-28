import { useEffect, useState } from "react";
import { CalendarDays, LoaderCircle, Plus, X } from "lucide-react";
import { toast } from "react-toastify";
import { API } from "../../utils/constants";
import { formatDate, getLocalDate } from "../../utils/dateUtils";

export default function HolidayManager({ profile, onProfileChange, onProfileSaved }) {
  const [holidayDate, setHolidayDate] = useState(getLocalDate());
  const [holidayDates, setHolidayDates] = useState(() => {
    const raw = profile?.holidays || profile?.holidayDates || [];
    return Array.isArray(raw) ? raw.filter((d) => d >= getLocalDate()).sort() : [];
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const today = getLocalDate();
    const raw = profile?.holidays || profile?.holidayDates || [];
    setHolidayDates(
      Array.isArray(raw) ? [...new Set(raw.filter((d) => d >= today))].sort() : []
    );
  }, [profile?.holidays, profile?.holidayDates]);

  async function saveHolidayDates(nextDates) {
    setSaving(true);
    try {
      const response = await fetch(API.profile, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ holidayDates: nextDates }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.message || "Unable to save holiday dates.");

      const savedProfile = result?.profile;
      const today = getLocalDate();
      const rawSaved = savedProfile?.holidayDates || savedProfile?.holidays;
      const savedDates = Array.isArray(rawSaved)
        ? rawSaved.filter((d) => d >= today).sort()
        : [...nextDates].sort();

      setHolidayDates(savedDates);

      if (savedProfile) {
        const updatedProfile = { ...profile, ...savedProfile, holidays: savedDates };
        onProfileChange?.(updatedProfile);
        onProfileSaved?.(updatedProfile);
      }

      toast.success("Holiday dates saved.");
    } catch (err) {
      toast.error(err.message || "Unable to save holiday dates.");
    } finally {
      setSaving(false);
    }
  }

  function addHolidayDate() {
    const today = getLocalDate();
    if (!holidayDate || holidayDate < today) return toast.error("Choose today or a future date.");
    if (holidayDates.includes(holidayDate)) return toast.info("This date is already selected.");
    saveHolidayDates([...holidayDates, holidayDate].sort());
  }

  return (
    <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="font-bold text-slate-900">Set holidays</h3>
        <span className="text-xs text-slate-500">
          {holidayDates.length} upcoming date{holidayDates.length === 1 ? "" : "s"}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        Add individual dates when you are unavailable. Past dates expire automatically.
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="date"
          value={holidayDate}
          min={getLocalDate()}
          onChange={(e) => setHolidayDate(e.target.value)}
          className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          aria-label="Holiday date"
        />
        <button
          type="button"
          onClick={addHolidayDate}
          disabled={saving}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}
          Add date
        </button>
      </div>

      {holidayDates.length ? (
        <div className="mt-4 space-y-2">
          {holidayDates.map((date) => (
            <div
              key={date}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <CalendarDays size={17} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">{formatDate(date)}</p>
                  <p className="text-xs text-slate-500">Doctor unavailable</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => saveHolidayDates(holidayDates.filter((d) => d !== date))}
                disabled={saving}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                aria-label={`Remove holiday ${date}`}
              >
                <X size={16} /> Remove
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
          No upcoming holidays selected.
        </p>
      )}
    </section>
  );
}