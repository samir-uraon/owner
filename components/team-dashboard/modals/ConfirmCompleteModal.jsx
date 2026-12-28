import { CheckCircle2, LoaderCircle } from "lucide-react";
import { getCustomerName } from "../utils/patientUtils";

export default function ConfirmCompleteModal({
  customer,
  updatingCustomerId,
  onClose,
  onConfirm,
}) {
  if (!customer) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex h-full items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !updatingCustomerId) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="complete-checkup-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          <CheckCircle2 size={25} />
        </div>

        <h2 id="complete-checkup-title" className="mt-4 text-lg font-bold text-slate-900">
          Are you sure?
        </h2>

        <p className="mt-2 text-sm leading-6 text-slate-600">
          Have you finished the checkup for{" "}
          <span className="font-semibold text-slate-900">{getCustomerName(customer)}</span>?
          This will mark the patient's checkup as completed.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={Boolean(updatingCustomerId)}
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={Boolean(updatingCustomerId)}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updatingCustomerId ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <CheckCircle2 size={16} />
            )}
            {updatingCustomerId ? "Updating..." : "Yes, mark complete"}
          </button>
        </div>
      </div>
    </div>
  );
}