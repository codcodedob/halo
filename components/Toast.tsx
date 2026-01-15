"use client";

import { useEffect } from "react";

export function Toast({
  message,
  onDone,
  ms = 1800,
}: {
  message: string;
  onDone: () => void;
  ms?: number;
}) {
  useEffect(() => {
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [ms, onDone]);

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[1000]">
      <div className="rounded-2xl border border-white/10 bg-black/80 px-4 py-3 text-sm text-white shadow-xl">
        {message}
      </div>
    </div>
  );
}
