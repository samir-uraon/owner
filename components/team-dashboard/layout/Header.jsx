import { Menu, Plus, RefreshCw } from "lucide-react";
import { formatDate } from "../utils/dateUtils";

export default function Header({
  activeView,
  isDoctor,
  selectedDate,
  setMobileMenuOpen,
  handleOpenBookingModal,
  handleRefresh,
  isRefreshing,
}) {
  const title =
    activeView === "overview"
      ? "Overview"
      : activeView === "bookings"
        ? isDoctor
          ? "Patient queue"
          : "Bookings"
        : activeView === "today-checkup"
          ? "Today's Checkup"
          : "My profile";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <div className="flex h-[68px] items-center justify-between gap-3 px-5 sm:px-6 lg:h-[69px] lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-[24px] w-[24px] md:h-5 md:w-5" />
          </button>

          <div className="min-w-0">
            <p className="truncate text-xl font-bold text-slate-900">{title}</p>
            <p className="hidden text-xs text-slate-500 sm:block">
              {formatDate(selectedDate)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-4 sm:gap-5">
          <button
            type="button"
            onClick={handleOpenBookingModal}
            title="Book for Patient"
            aria-label="Book for Patient"
            className="group relative flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-0 sm:px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-700"
          >
            <Plus className="h-[23px] w-[23px] md:h-5 md:w-5" />
            <span className="hidden sm:inline">  Book for {isDoctor?"Patient":"Customer"}</span>
            <span className="pointer-events-none absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 sm:hidden">
              Book for {isDoctor?"Patient":"Customer"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title="Refresh dashboard"
            aria-label="Refresh dashboard"
            className="group relative flex h-9 w-9 sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-0 sm:px-3 text-sm font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-[20px] w-[20px] md:h-5 md:w-5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
            <span className="pointer-events-none absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 sm:hidden">
              Refresh dashboard
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}