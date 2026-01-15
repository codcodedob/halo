"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";

import { db } from "@/lib/firebase";
import FeedView from "@/components/FeedView";

function normalize(input: string) {
  const decoded = decodeURIComponent(input || "");
  const noAt = decoded.startsWith("@") ? decoded.slice(1) : decoded;
  return noAt.trim();
}

async function getUsernameMapping(username: string) {
  // Try exact, then lower, then upper (doc IDs are case-sensitive)
  const tries = Array.from(
    new Set([username, username.toLowerCase(), username.toUpperCase()].filter(Boolean))
  );

  for (const key of tries) {
    const ref = doc(db, "takenUserNames", key);
    const snap = await getDoc(ref);
    if (snap.exists()) return { key, data: snap.data() as any };
  }
  return null;
}

export default function UsernameFeedPage() {
  const params = useParams<{ username: string }>();
  const raw = params?.username ?? "";
  const username = useMemo(() => normalize(raw), [raw]);

  const [ownerUid, setOwnerUid] = useState<string | null>(null);
  const [displayHandle, setDisplayHandle] = useState<string>(username);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setBusy(true);
      setErr(null);
      setOwnerUid(null);

      try {
        if (!username) {
          setErr("Missing username.");
          return;
        }

        const found = await getUsernameMapping(username);

        if (!found) {
          setErr(`User not found: @${username}`);
          return;
        }

        const uid = found.data?.id;
        if (!uid || typeof uid !== "string") {
          setErr(`Invalid mapping for @${found.key} (missing id).`);
          return;
        }

        if (!cancelled) {
          setOwnerUid(uid);
          setDisplayHandle(found.key); // preserve canonical casing stored in doc id
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message ?? "Failed to resolve username.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [username]);

  if (busy) return <div className="p-6 text-white/70">Loading @{username}…</div>;

  if (err) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <div className="text-2xl font-semibold">HALO</div>
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-red-300">
          {err}
        </div>
      </div>
    );
  }

  if (!ownerUid) return <div className="p-6 text-white/70">User not found.</div>;

  return <FeedView ownerUid={ownerUid} handle={displayHandle} />;
}
