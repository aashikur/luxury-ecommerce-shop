'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled application error:', error);
  }, [error]);

  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center px-4 py-16 text-center bg-white">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-500">
        Something went wrong
      </p>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#060d11] sm:text-3xl">
        We hit an unexpected error
      </h1>
      <p className="mt-3 max-w-md text-sm text-slate-500">
        Please try again. If the problem persists, return to the homepage.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#076E46] px-5 text-xs font-semibold text-white transition-transform duration-75 ease-out hover:bg-[#055C3A] active:scale-[0.98] touch-manipulation [-webkit-tap-highlight-color:transparent] cursor-pointer"
        >
          Try Again
        </button>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 text-xs font-semibold text-[#060d11] transition-transform duration-75 ease-out hover:bg-slate-50 active:scale-[0.98] touch-manipulation [-webkit-tap-highlight-color:transparent]"
        >
          Back to Home
        </Link>
      </div>
    </main>
  );
}
