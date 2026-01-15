"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { signOut } from "firebase/auth";

import { db, auth } from "@/lib/firebase";
import { useAuth } from "@/lib/useAuth";

type Post = {
  id: string;
  ownerId: string;
  createdAt: number;
  caption?: string | null;
  visibility: "private" | "public" | "friends";
  kind: "image" | "video" | "document";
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

export default function FeedPage() {
  const { user, loading } = useAuth();
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params.userId;

  const isOwner = user?.uid === userId;

  const [posts, setPosts] = useState<Post[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/signin");
  }, [user, loading, router]);

  async function load() {
    setBusy(true);
    setErr(null);
    try {
      const qy = query(
        collection(db, "posts"),
        where("ownerId", "==", userId),
        // later: if not owner, add where("visibility","==","public")
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(qy);
      setPosts(snap.docs.map((d) => d.data() as Post));
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load feed");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!userId) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function doSignOut() {
    await signOut(auth);
    router.replace("/signin");
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">HALO</h1>
          <div className="text-sm text-white/60">
            Route: <span className="text-white/80">/{userId}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOwner ? (
            <Link
              href="/upload"
              className="rounded-xl bg-white text-black px-3 py-2 text-sm font-semibold"
            >
              Upload
            </Link>
          ) : user?.uid ? (
            <Link
              href={`/${user.uid}`}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm"
            >
              My HALO
            </Link>
          ) : null}

          <button
            onClick={doSignOut}
            className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm"
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-3 flex items-center gap-2">
        <button
          onClick={load}
          disabled={busy}
          className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
        >
          {busy ? "Refreshing…" : "Refresh"}
        </button>

        {err ? (
          <div className="text-sm text-red-300 ml-2">
            {err}
            <span className="text-xs text-red-200/70 ml-2">
              (Rules can be fixed later.)
            </span>
          </div>
        ) : null}
      </div>

      {posts.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/70">
          No posts yet.
          {isOwner ? (
            <div className="mt-2">
              <Link className="underline" href="/upload">
                Upload your first file
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm text-white/70">
                    <span className="text-white">{p.kind}</span>{" "}
                    <span className="text-white/40">•</span>{" "}
                    <span className="text-white/60">{p.visibility}</span>{" "}
                    {p.sizeBytes ? (
                      <>
                        <span className="text-white/40">•</span>{" "}
                        <span className="text-white/60">{fmtBytes(p.sizeBytes)}</span>
                      </>
                    ) : null}
                  </div>

                  {p.caption ? <div className="mt-1">{p.caption}</div> : null}

                  <div className="mt-1 text-xs text-white/50">
                    {new Date(p.createdAt).toLocaleString()}
                  </div>
                </div>

                {p.downloadURL ? (
                  <a
                    className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                    href={p.downloadURL}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open
                  </a>
                ) : null}
              </div>

              {p.downloadURL ? (
                <div className="mt-3">
                  {p.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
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
                      Document: <span className="text-white/90">{p.mimeType ?? "file"}</span>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
