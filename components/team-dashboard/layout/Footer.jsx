export default function Footer() {
  return (
    <footer className="flex flex-row items-center justify-between gap-4 border-t border-slate-200/80 pt-3 text-xs text-slate-500">
      <p className="text-left">
        © {new Date().getFullYear()} <span className="font-semibold text-slate-700">Zeriy</span>. All rights reserved.
      </p>
      <p className="text-right font-medium tracking-wide">
        Made Simpler <span className="text-indigo-500">&</span> Much Faster
      </p>
    </footer>
  );
}