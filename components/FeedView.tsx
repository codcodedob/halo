"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  limit as qLimit,
} from "firebase/firestore";

import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/useAuth";
import ShareModal from "@/components/ShareModal";
import { Toast } from "@/components/Toast";

type Post = {
  id: string;
  ownerId: string;
  createdAt: number;
  caption?: string | null;
  visibility?: "private" | "public" | "friends";
  kind?: "image" | "video" | "document";
  downloadURL?: string;
  mimeType?: string;
  sizeBytes?: number;
};

function fmtBytes(n?: number) {
  if (!n || n <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function FeedView({
  ownerUid,
  handle,
}: {
  ownerUid: string;
  handle: string;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const isOwner = user?.uid === ownerUid;

  const [posts, setPosts] = useState<Post[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Share UI state
  const [toast, setToast] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [sharePost, setSharePost] = useState<Post | null>(null);

  const shareUrl = useMemo(() => {
    return (postId: string) => {
      if (typeof window === "undefined") return `/@${handle}/p/${postId}`;
      return `${window.location.origin}/@${handle}/p/${postId}`;
    };
  }, [handle]);

  async function load() {
    setBusy(true);
    setErr(null);

    try {
      const PREVIEW_COUNT = 5;

      const clauses: any[] = [
        where("ownerId", "==", ownerUid),
        orderBy("createdAt", "desc"),
      ];

      // Non-owners only see public posts
      if (!isOwner) {
        clauses.unshift(where("visibility", "==", "public"));
      }

      // Logged-out users see preview only
      if (!user) {
        clauses.push(qLimit(PREVIEW_COUNT));
      }

      const qy = query(collection(db, "posts"), ...clauses);
      const snap = await getDocs(qy);

      setPosts(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        }))
      );
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load feed");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!ownerUid) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerUid, user?.uid]);

  async function copyLink(postId: string) {
    const url = shareUrl(postId);
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      // fallback
      try {
        window.prompt("Copy link:", url);
      } catch {}
    }
  }

  async function nativeShare(p: Post) {
    const url = shareUrl(p.id);

    if ((navigator as any)?.share) {
      try {
        await (navigator as any).share({
          title: `HALO • @${handle}`,
          text: p.caption ?? "",
          url,
        });
        return;
      } catch {
        // user cancelled
      }
    }

    // fallback to copy
    await copyLink(p.id);
  }

  async function logShareOpen(p: Post) {
    try {
      await fetch("/api/analytics/share-open", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ postId: p.id, handle }),
      });
    } catch {
      // ignore
    }
  }

  function openShare(p: Post) {
    setSharePost(p);
    setShareOpen(true);
    logShareOpen(p).catch(() => {});
  }

  return (
    <div className="p-6 space-y-4">
      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}

      <ShareModal
        open={shareOpen && !!sharePost}
        onClose={() => setShareOpen(false)}
        url={sharePost ? shareUrl(sharePost.id) : ""}
        title={sharePost ? `HALO • @${handle}` : "HALO"}
        autoCopy={true}
        onCopy={async () => {
          if (!sharePost) return;
          await copyLink(sharePost.id);
        }}
        onNativeShare={async () => {
          if (!sharePost) return;
          await nativeShare(sharePost);
        }}
      />

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">HALO</h1>
          <div className="text-sm text-white/60">
            Viewing <span className="text-white/80">@{handle}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              {isOwner && (
                <Link
                  href="/upload"
                  className="rounded-xl bg-white text-black px-3 py-2 text-sm font-semibold"
                >
                  Upload
                </Link>
              )}
              <button
                onClick={() => router.push("/signin")}
                className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
              >
                Switch account
              </button>
            </>
          ) : (
            <Link
              href="/signin"
              className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>

      {!user && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm text-white/70">
          Preview mode — sign in to see the full feed.
        </div>
      )}

      {/* Controls */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-3 flex items-center gap-2">
        <button
          onClick={load}
          disabled={busy}
          className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
        >
          {busy ? "Refreshing…" : "Refresh"}
        </button>

        {err && <div className="text-sm text-red-300 ml-2">{err}</div>}
      </div>

      {/* Feed */}
      {posts.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/70">
          No posts yet.
          {isOwner && (
            <div className="mt-2">
              <Link className="underline" href="/upload">
                Upload your first file
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm text-white/70">
                    <span className="text-white">{p.kind ?? "file"}</span>{" "}
                    <span className="text-white/40">•</span>{" "}
                    <span className="text-white/60">
                      {p.visibility ?? "private"}
                    </span>
                    {p.sizeBytes && (
                      <>
                        <span className="text-white/40">•</span>{" "}
                        <span className="text-white/60">
                          {fmtBytes(p.sizeBytes)}
                        </span>
                      </>
                    )}
                  </div>

                  {p.caption && <div className="mt-1">{p.caption}</div>}

                  <div className="mt-1 text-xs text-white/50">
                    {new Date(p.createdAt).toLocaleString()}
                  </div>
                </div>

                {/* ACTIONS */}
                <div className="flex items-center gap-2">
                  <Link
                    href={`/@${handle}/p/${p.id}`}
                    className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                  >
                    View
                  </Link>

                  <button
                    onClick={() => openShare(p)}
                    className="rounded-xl bg-white text-black px-3 py-2 text-sm font-semibold"
                  >
                    Share
                  </button>

                  {p.downloadURL && (
                    <a
                      className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                      href={p.downloadURL}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open
                    </a>
                  )}
                </div>
              </div>

              {p.downloadURL && (
                <div className="mt-3">
                  {p.kind === "image" ? (
                    <img
                      src={p.downloadURL}
                      alt={p.caption ?? "HALO post"}
                      className="w-full rounded-xl border border-white/10 object-cover"
                    />
                  ) : p.kind === "video" ? (
                    <video
                      src={p.downloadURL}
                      controls
                      className="w-full rounded-xl border border-white/10"
                    />
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white/70">
                      Document:{" "}
                      <span className="text-white/90">
                        {p.mimeType ?? "file"}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
