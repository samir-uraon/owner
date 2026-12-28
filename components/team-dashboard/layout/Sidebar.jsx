import Image from "next/image";
import { ArrowRight, LoaderCircle, LogOut, Pencil, Store, UserRound, X } from "lucide-react";

export default function Sidebar({
  mobileMenuOpen,
  setMobileMenuOpen,
  navItems,
  activeView,
  navigate,
  profile,
  roleLabel,
  handleLogout,
  loggingOut,
}) {
  return (
    <>
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-slate-200/70 bg-white transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[70px] shrink-0 items-center justify-between border-b border-slate-100 px-5">
          <button
            type="button"
            onClick={() => navigate("overview")}
            className="flex min-w-0 items-center gap-3 rounded-lg text-left"
          >
            <Image
              src="/logo.png"
              alt="Zeriy"
              width={42}
              height={42}
              priority
              className="h-11 w-11 shrink-0 rounded-lg object-contain sm:h-10 sm:w-10 sm:rounded-xl"
            />
            <div className="min-w-0">
              <p className="text-lg font-extrabold tracking-tight text-slate-900">Zeriy</p>
              <p className="text-[11px] font-medium text-slate-500">{roleLabel} workspace</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 lg:hidden"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 scrollbar-none">
          <p className="px-3 text-[13px] md:text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            MENU
          </p>

          <nav className="mt-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[15px] md:text-[12px] font-semibold transition-all duration-200 ${
                    active
                      ? "bg-violet-50 text-violet-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {active && (
                    <span className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-r-full bg-violet-600" />
                  )}
                  <Icon
                    strokeWidth={active ? 2.2 : 1.8}
                    className={`h-[23px] w-[23px] shrink-0 md:h-6 md:w-6 ${
                      active ? "text-violet-600" : "text-slate-400 transition group-hover:text-slate-600"
                    }`}
                  />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600" />}
                </button>
              );
            })}
          </nav>

          <div className="mt-8">
            <p className="px-3 text-[14px] md:text-[11px] font-bold uppercase tracking-[0.15em] text-slate-400">
              ACCOUNT
            </p>
            <div className="mt-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-violet-100 text-violet-700">
                  {profile?.profileImage ? (
                    <img src={profile.profileImage} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <UserRound className="h-[30px] w-[30px] md:h-5 md:w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-slate-900 md:text-base">
                    {profile?.name || `${roleLabel} account`}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-slate-500 md:text-xs">
                    {profile?.email || roleLabel}
                  </p>
                </div>
              </div>

              {profile?.businessName && (
                <div className="mt-3 flex items-start gap-2 border-t border-slate-200/80 pt-3">
                  <Store className="-mt-1 h-[25px] w-[25px] shrink-0 text-violet-500 md:h-6 md:w-6" />
                  <p className="break-words text-[14px] leading-5 text-slate-600 md:text-[11px]">
                    {profile.businessName}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => navigate("profile")}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] md:text-[11px] font-semibold text-slate-700 transition hover:border-violet-200 hover:text-violet-700"
              >
                <Pencil className="h-[20px] w-[20px] md:h-5 md:w-5" />
                Manage Profile
                <ArrowRight className="ml-auto h-[20px] w-[20px] md:h-5 md:w-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-2">
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loggingOut ? (
              <LoaderCircle size={18} className="shrink-0 animate-spin" />
            ) : (
              <LogOut size={18} className="shrink-0" />
            )}
            {loggingOut ? "Signing out..." : "Log out"}
          </button>
        </div>
      </aside>
    </>
  );
}