import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center px-4 py-16 text-center bg-white">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
        404 — Page Not Found
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#060d11] sm:text-4xl">
        This page could not be found
      </h1>
      <p className="mt-3 max-w-md text-sm text-slate-500">
        The item or page you are looking for may have been moved, sold out, or removed.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#060d11] px-5 text-xs font-semibold text-white transition-transform duration-75 ease-out hover:bg-slate-800 active:scale-[0.98] touch-manipulation [-webkit-tap-highlight-color:transparent]"
        >
          Back to Home
        </Link>
        <Link
          href="/shop"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 text-xs font-semibold text-[#060d11] transition-transform duration-75 ease-out hover:bg-slate-50 active:scale-[0.98] touch-manipulation [-webkit-tap-highlight-color:transparent]"
        >
          Browse Shop
        </Link>
      </div>
    </main>
  );
}
