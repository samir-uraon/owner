import { getStatus } from "../utils/patientUtils";

export default function StatusBadge({ status }) {
  const normalized = getStatus(status);

  const styles = {
    waiting: "bg-amber-50 text-amber-700 ring-amber-200",
    serving: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
  };

  const labels = {
    waiting: "Waiting",
    serving: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[normalized]}`}
    >
      {labels[normalized]}
    </span>
  );
}