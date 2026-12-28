import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Pencil, Plus, Save, X } from "lucide-react";
import { toast } from "react-toastify";
import { Field } from "../../ui/Field";
import TimeSelect from "../../ui/TimeSelect";
import { API, DAYS_OF_WEEK, inputClass } from "../../utils/constants";
import { normalizeWeeklySchedule } from "../../utils/patientUtils";

export default function WeeklySchedule({
  role,
  isDoctor,
  schedule,
  profile,
  onScheduleChange,
  onProfileChange,
  onProfileSaved,
  setError,
  setSuccess,
}) {
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [weeklySchedule, setWeeklySchedule] = useState(() =>
    normalizeWeeklySchedule(schedule)
  );

  useEffect(() => {
    setWeeklySchedule(normalizeWeeklySchedule(schedule));
  }, [schedule]);

  const hasScheduleChanges = useMemo(() => {
    const initialSchedule = normalizeWeeklySchedule(schedule);

    for (const day of DAYS_OF_WEEK) {
      const initialSlots = initialSchedule[day]?.slots || [];
      const currentSlots = weeklySchedule[day]?.slots || [];

      if (initialSlots.length !== currentSlots.length) return true;

      for (let i = 0; i < currentSlots.length; i += 1) {
        const a = initialSlots[i];
        const b = currentSlots[i];

        if (
          a.open !== b.open ||
          a.close !== b.close ||
          (isDoctor && a.checkupStartTime !== b.checkupStartTime) ||
          String(a.capacity) !== String(b.capacity)
        ) {
          return true;
        }
      }
    }

    return false;
  }, [weeklySchedule, schedule, isDoctor]);

  function updateDaySlot(day, index, field, value) {
    setWeeklySchedule((previous) => ({
      ...previous,
      [day]: {
        ...previous[day],
        slots: previous[day].slots.map((slot, slotIndex) =>
          slotIndex === index ? { ...slot, [field]: value } : slot
        ),
      },
    }));
    setError("");
    setSuccess("");
  }

  function addDaySlot(day) {
    setWeeklySchedule((previous) => ({
      ...previous,
      [day]: {
        ...previous[day],
        slots: [
          ...previous[day].slots,
          {
            open: "09:00 AM",
            close: "01:00 PM",
            checkupStartTime: "09:00 AM",
            capacity: 9,
          },
        ],
      },
    }));
    setError("");
    setSuccess("");
  }

  async function removeDaySlot(day, index) {
    const previousSchedule = weeklySchedule;
    const optimisticSchedule = {
      ...weeklySchedule,
      [day]: {
        ...weeklySchedule[day],
        slots: weeklySchedule[day].slots.filter((_, i) => i !== index),
      },
    };

    setWeeklySchedule(optimisticSchedule);
    setError("");
    setSuccess("");

    const savedDaySlots = normalizeWeeklySchedule(schedule)[day]?.slots || [];
    if (index >= savedDaySlots.length) return;

    try {
      const response = await fetch(
        `${API.schedule}?role=${encodeURIComponent(role)}&day=${encodeURIComponent(day)}&slotIndex=${index}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ role, day, slotIndex: index }),
        }
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || data?.message || "Failed to delete schedule slot.");
      }

      const normalizedSaved = normalizeWeeklySchedule(data?.schedule || optimisticSchedule);
      setWeeklySchedule(normalizedSaved);
      onScheduleChange?.(normalizedSaved);
      toast.success("Slot removed successfully.");
    } catch (err) {
      setWeeklySchedule(previousSchedule);
      setError(err.message || "Failed to delete schedule slot.");
    }
  }

  function validateSchedule() {
    for (const day of DAYS_OF_WEEK) {
      const slots = weeklySchedule[day]?.slots || [];

      for (let index = 0; index < slots.length; index += 1) {
        const slot = slots[index];
        const capacity = Number(slot.capacity);

        if (!slot.open || !slot.close || (isDoctor && !slot.checkupStartTime)) {
          return `${day}, slot ${index + 1}: please select all times.`;
        }
        if (!Number.isInteger(capacity) || capacity < 1) {
          return `${day}, slot ${index + 1}: capacity must be at least 1.`;
        }
      }
    }
    return "";
  }

  async function saveWeeklySchedule(event) {
    event.preventDefault();
    if (savingSchedule || !hasScheduleChanges) return;

    const scheduleError = validateSchedule();
    if (scheduleError) {
      setError(scheduleError);
      return;
    }

    setSavingSchedule(true);
    setError("");
    setSuccess("");

    try {
      const cleanSchedule = Object.fromEntries(
        DAYS_OF_WEEK.map((day) => [
          day,
          {
            ...weeklySchedule[day],
            slots: weeklySchedule[day].slots.map((slot) => ({
              open: slot.open,
              close: slot.close,
              checkupStartTime: slot.checkupStartTime,
              capacity: Number(slot.capacity),
            })),
          },
        ])
      );

      const response = await fetch(`${API.schedule}?role=${encodeURIComponent(role)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ role, schedule: cleanSchedule }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || result?.message || "Unable to save schedule.");
      }

      const normalizedSaved = normalizeWeeklySchedule(result?.schedule || cleanSchedule);
      const updatedProfile = { ...profile, schedule: normalizedSaved };

      setWeeklySchedule(normalizedSaved);
      onScheduleChange?.(normalizedSaved);
      onProfileChange?.(updatedProfile);
      onProfileSaved?.(updatedProfile);

      setEditingSchedule(false);
      toast.success("Schedule saved successfully");
    } catch (saveError) {
      setError(saveError.message || "Unable to save schedule.");
    } finally {
      setSavingSchedule(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-bold text-slate-900">Weekly schedule</h3>
          <p className="mt-1 text-sm text-slate-500">
            {editingSchedule
              ? "Add one or more sessions for each day. Select times using the dropdowns."
              : "Your configured working sessions."}
          </p>
        </div>

        {!editingSchedule && (
          <button
            type="button"
            onClick={() => {
              setEditingSchedule(true);
              setError("");
              setSuccess("");
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
          >
            <Pencil size={15} />
            Edit schedule
          </button>
        )}
      </div>

      {editingSchedule ? (
        <form onSubmit={saveWeeklySchedule} className="mt-5 space-y-4">
          {DAYS_OF_WEEK.map((day) => {
            const daySlots = weeklySchedule[day]?.slots || [];

            return (
              <div key={day} className="rounded-xl border border-slate-200 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-slate-900">{day}</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      {daySlots.length} session{daySlots.length === 1 ? "" : "s"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => addDaySlot(day)}
                    disabled={savingSchedule}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
                  >
                    <Plus size={15} />
                    Add slot
                  </button>
                </div>

                {daySlots.length === 0 ? (
                  <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                    No sessions scheduled for this day.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {daySlots.map((slot, index) => (
                      <div
                        key={`${day}-${index}`}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:p-4"
                      >
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-800">
                            Session {index + 1}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeDaySlot(day, index)}
                            disabled={savingSchedule}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <X size={15} />
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          <TimeSelect
                            label="Opening time"
                            value={slot.open}
                            disabled={savingSchedule}
                            onChange={(value) => {
                              updateDaySlot(day, index, "open", value);
                              updateDaySlot(day, index, "checkupStartTime", value);
                            }}
                          />

                          <TimeSelect
                            label="Closing time"
                            value={slot.close}
                            disabled={savingSchedule}
                            onChange={(value) => updateDaySlot(day, index, "close", value)}
                          />

                          {isDoctor && (
                            <TimeSelect
                              label="Checkup start time"
                              value={slot.checkupStartTime}
                              disabled={savingSchedule}
                              onChange={(value) =>
                                updateDaySlot(day, index, "checkupStartTime", value)
                              }
                            />
                          )}

                          <Field label="Capacity per slot">
                            <input
                              className={inputClass}
                              type="number"
                              min="1"
                              step="1"
                              required
                              value={slot.capacity}
                              disabled={savingSchedule}
                              onChange={(event) =>
                                updateDaySlot(
                                  day,
                                  index,
                                  "capacity",
                                  event.target.value === "" ? "" : Number(event.target.value)
                                )
                              }
                            />
                          </Field>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingSchedule(false);
                setError("");
                setSuccess("");
                setWeeklySchedule(normalizeWeeklySchedule(schedule));
              }}
              disabled={savingSchedule}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            {hasScheduleChanges && (
              <button
                type="submit"
                disabled={savingSchedule}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingSchedule ? (
                  <LoaderCircle size={17} className="animate-spin" />
                ) : (
                  <Save size={17} />
                )}
                {savingSchedule ? "Saving schedule..." : "Save schedule"}
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          {DAYS_OF_WEEK.map((day) => {
            const daySlots = normalizeWeeklySchedule(schedule)[day]?.slots || [];

            return (
              <div key={day} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-semibold text-slate-900">{day}</h4>
                  <span className="text-xs text-slate-500">
                    {daySlots.length} session{daySlots.length === 1 ? "" : "s"}
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No sessions scheduled.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {daySlots.map((slot, index) => (
                      <div key={`${day}-${index}`} className="rounded-lg bg-slate-50 p-3">
                        <p className="text-sm font-semibold text-slate-800">
                          {slot.open} – {slot.close}
                        </p>
                        {isDoctor && (
                          <p className="mt-1 text-xs text-slate-500">
                            Checkup starts: {slot.checkupStartTime}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">
                          Capacity: {slot.capacity}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}