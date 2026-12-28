import { Field } from "./Field";
import { inputClass } from "../utils/constants";
import { normalizeTimeValue } from "../utils/dateUtils";

export default function TimeSelect({ label, value, onChange, disabled }) {
  const normalized = normalizeTimeValue(value);
  const match = normalized.match(/^(\d{2}):(\d{2}) (AM|PM)$/);

  const hour = String(Number(match?.[1] || "09"));
  const minute = match?.[2] || "00";
  const period = match?.[3] || "AM";

  function updateTime(nextHour, nextMinute, nextPeriod) {
    onChange(`${String(Number(nextHour)).padStart(2, "0")}:${nextMinute} ${nextPeriod}`);
  }

  const selectClass = `${inputClass} appearance-none`;

  return (
    <Field label={label}>
      <div className="grid grid-cols-[1fr_1fr_1fr] gap-2">
        <select
          className={selectClass}
          value={hour}
          disabled={disabled}
          aria-label={`${label} hour`}
          onChange={(e) => updateTime(e.target.value, minute, period)}
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={String(n)}>
              {String(n).padStart(2, "0")}
            </option>
          ))}
        </select>

        <select
          className={selectClass}
          value={minute}
          disabled={disabled}
          aria-label={`${label} minute`}
          onChange={(e) => updateTime(hour, e.target.value, period)}
        >
          {Array.from({ length: 60 }, (_, i) => i).map((n) => (
            <option key={n} value={String(n).padStart(2, "0")}>
              {String(n).padStart(2, "0")}
            </option>
          ))}
        </select>

        <select
          className={selectClass}
          value={period}
          disabled={disabled}
          aria-label={`${label} AM or PM`}
          onChange={(e) => updateTime(hour, minute, e.target.value)}
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </Field>
  );
}