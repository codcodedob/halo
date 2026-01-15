"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { doc, getDoc } from "firebase/firestore";

import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/useAuth";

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

function normalize(input: string) {
  const decoded = decodeURIComponent(input || "");
  const noAt = decoded.startsWith("@") ? decoded.slice(1) : decoded;
  return noAt.trim();
}

async function resolveUidFromTakenUserNames(username: string) {
  const tries = Array.from(
    new Set([username, username.toLowerCase(), username.toUpperCase()].filter(Boolean))
  );

  for (const key of tries) {
    const ref = doc(db, "takenUserNames", key);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data: any = snap.data();
      if (typeof data?.id === "string" && data.id) {
        return { uid: data.id as string, canonical: key };
      }
    }
  }
  return null;
}

export default function SharePostPage() {
  const params = useParams<{ username: string; postId: string }>();
  const rawUser = params?.username ?? "";
  const postId = params?.postId ?? "";

  const handle = useMemo(() => normalize(rawUser), [rawUser]);

  const { user } = useAuth();

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [post, setPost] = useState<Post | null>(null);
  const [ownerUid, setOwnerUid] = useState<string | null>(null);
  const [canonicalHandle, setCanonicalHandle] = useState(handle);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setBusy(true);
      setErr(null);
      setPost(null);

      try {
        if (!handle) throw new Error("Missing username");
        if (!postId) throw new Error("Missing post id");

        const resolved = await resolveUidFromTakenUserNames(handle);
        if (!resolved) throw new Error(`User not found: @${handle}`);

        if (cancelled) return;
        setOwnerUid(resolved.uid);
        setCanonicalHandle(resolved.canonical);

        const postRef = doc(db, "posts", postId);
        const postSnap = await getDoc(postRef);
        if (!postSnap.exists()) throw new Error("Post not found");

        const data = postSnap.data() as any;

        const p: Post = {
          id: postSnap.id,
          ownerId: data.ownerId,
          createdAt: data.createdAt,
          caption: data.caption ?? null,
          visibility: data.visibility ?? "private",
          kind: data.kind ?? "document",
          downloadURL: data.downloadURL,
          mimeType: data.mimeType,
          sizeBytes: data.sizeBytes,
        };

        // Ensure the post actually belongs to this username
        if (p.ownerId !== resolved.uid) {
          throw new Error("Post does not belong to this user.");
        }

        if (!cancelled) setPost(p);
      } catch (e: any) {
        if (!cancelled) setErr(e?.message ?? "Failed to load post");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [handle, postId]);

  const isOwner = !!user?.uid && !!ownerUid && user.uid === ownerUid;
  const canView = post
    ? post.visibility === "public" || isOwner
    : false;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-2xl font-semibold">HALO</div>
          <div className="text-sm text-white/60">
            Post by <span className="text-white/80">@{canonicalHandle}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/@${canonicalHandle}`}
            className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
          >
            Back to feed
          </Link>
        </div>
      </div>

      {busy ? (
        <div className="text-white/70">Loading…</div>
      ) : err ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-red-300">
          {err}
        </div>
      ) : !post ? (
        <div className="text-white/70">Not found.</div>
      ) : !canView ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-yellow-200">
          This post is <b>private</b>. Sign in as the owner to view it.
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-sm text-white/70">
            <span className="text-white">{post.kind ?? "file"}</span>{" "}
            <span className="text-white/40">•</span>{" "}
            <span className="text-white/60">{post.visibility ?? "private"}</span>
          </div>

          {post.caption ? <div className="mt-2">{post.caption}</div> : null}

          <div className="mt-2 text-xs text-white/50">
            {new Date(post.createdAt).toLocaleString()}
          </div>

          {post.downloadURL ? (
            <div className="mt-4 space-y-3">
              {post.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={post.downloadURL}
                  alt={post.caption ?? "HALO post"}
                  className="w-full rounded-xl border border-white/10 object-cover"
                />
              ) : post.kind === "video" ? (
                <video
                  src={post.downloadURL}
                  controls
                  className="w-full rounded-xl border border-white/10"
                />
              ) : (
                <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white/70">
                  Document:{" "}
                  <span className="text-white/90">
                    {post.mimeType ?? "file"}
                  </span>
                </div>
              )}

              <a
                className="inline-flex rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                href={post.downloadURL}
                target="_blank"
                rel="noreferrer"
              >
                Open file
              </a>
            </div>
          ) : (
            <div className="mt-4 text-white/60">No file URL.</div>
          )}
        </div>
      )}
    </div>
  );
}
