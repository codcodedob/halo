"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";

export default function ShareModal({
  open,
  onClose,
  url,
  title,
  onCopy,
  onNativeShare,
  autoCopy = true,
}: {
  open: boolean;
  onClose: () => void;
  url: string;
  title: string;
  onCopy: () => Promise<void>;
  onNativeShare: () => Promise<void>;
  autoCopy?: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [qrErr, setQrErr] = useState<string | null>(null);

  // Generate QR locally whenever modal opens or url changes
  useEffect(() => {
    let cancelled = false;

    async function gen() {
      setQrErr(null);
      setQrDataUrl("");
      if (!open || !url) return;

      try {
        const dataUrl = await QRCode.toDataURL(url, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 220,
          scale: 6,
        });
        if (!cancelled) setQrDataUrl(dataUrl);
      } catch (e: any) {
        if (!cancelled) setQrErr(e?.message ?? "Failed to generate QR");
      }
    }

    gen();
    return () => {
      cancelled = true;
    };
  }, [open, url]);

  // Escape key closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Optional: auto-copy when opening
  useEffect(() => {
    if (!open) return;
    if (!autoCopy) return;
    onCopy().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const subtitle = useMemo(() => {
    if (!url) return "";
    return url;
  }, [url]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[999]">
      <div
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="absolute left-1/2 top-1/2 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2">
        <div className="rounded-3xl border border-white/10 bg-[#0b0b0b] shadow-2xl">
          <div className="p-5 border-b border-white/10 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-lg font-semibold">Share</div>
              <div className="text-sm text-white/60 truncate">{title}</div>
            </div>
            <button
              className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
              onClick={onClose}
            >
              Close
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-xs text-white/60 mb-2">Permalink</div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={subtitle}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white/90"
                />
                <button
                  className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                  onClick={onCopy}
                >
                  Copy
                </button>
              </div>
              <div className="text-xs text-white/50 mt-2">
                {autoCopy ? "Copied automatically when opened." : ""}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 flex items-center gap-4">
              <div className="w-[140px] h-[140px] rounded-xl border border-white/10 bg-white flex items-center justify-center overflow-hidden">
                {qrErr ? (
                  <div className="p-2 text-xs text-red-500">{qrErr}</div>
                ) : qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt="QR Code"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-xs text-black/60">Generating…</div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-sm text-white/70">
                  Scan to open on another device.
                </div>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                >
                  Open link
                </a>
                <button
                  onClick={onNativeShare}
                  className="inline-flex rounded-xl bg-white text-black px-3 py-2 text-sm font-semibold"
                >
                  Send via…
                </button>
              </div>
            </div>

            <div className="text-xs text-white/50">
              “Send via…” uses your device’s share sheet when available.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
