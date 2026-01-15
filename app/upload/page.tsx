"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { doc, setDoc } from "firebase/firestore";

import { useAuth } from "@/lib/useAuth";
import { db, storage } from "@/lib/firebase";
import { getHaloRangesThatIncludeHaloId, getUserByUid, type HaloRangeDoc } from "@/lib/haloResolve";

type Visibility = "private" | "public" | "friends";

function kindFromMime(mime: string): "image" | "video" | "document" {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "document";
}

function uniq(arr: string[]) {
  return Array.from(new Set(arr.filter(Boolean)));
}

export default function UploadPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [myHaloId, setMyHaloId] = useState<string | null>(null);
  const [ranges, setRanges] = useState<HaloRangeDoc[]>([]);
  const [selectedRangeIds, setSelectedRangeIds] = useState<string[]>([]);
  const [rangesBusy, setRangesBusy] = useState(false);

  const canUpload = useMemo(() => !!user?.uid && !!file && !busy, [user, file, busy]);

  useEffect(() => {
    if (!loading && !user) router.replace("/signin");
  }, [loading, user, router]);

  useEffect(() => {
    async function loadRanges() {
      if (!user?.uid) return;
      setRangesBusy(true);
      setErr(null);

      try {
        const u = await getUserByUid(user.uid);
        if (!u?.haloId) {
          setErr("No haloId found for this user in Firestore users collection.");
          return;
        }

        setMyHaloId(u.haloId);

        const found = await getHaloRangesThatIncludeHaloId(u.haloId);
        setRanges(found);
        setSelectedRangeIds(found.map((r) => r.docId));
      } catch (e: any) {
        setErr(e?.message ?? "Failed to load halo ranges");
      } finally {
        setRangesBusy(false);
      }
    }

    loadRanges();
  }, [user?.uid]);

  function toggleRange(docId: string) {
    setSelectedRangeIds((prev) =>
      prev.includes(docId) ? prev.filter((x) => x !== docId) : [...prev, docId]
    );
  }

  async function upload() {
    if (!user?.uid || !file) return;

    setBusy(true);
    setErr(null);

    try {
      const id = crypto.randomUUID();
      const createdAt = Date.now();

      const storagePath = `haloUploads/${user.uid}/${id}/${file.name}`;
      const storageRef = ref(storage, storagePath);

      const snap = await uploadBytes(storageRef, file, {
        contentType: file.type || "application/octet-stream",
      });

      const downloadURL = await getDownloadURL(snap.ref);

      const selectedDocs = ranges.filter((r) => selectedRangeIds.includes(r.docId));
      const allowHaloIds = uniq(selectedDocs.flatMap((d) => d.range || []));

      await setDoc(doc(db, "posts", id), {
        id,
        ownerId: user.uid,
        ownerHaloId: myHaloId || null,
        createdAt,
        caption: caption.trim() || null,
        visibility,
        kind: kindFromMime(file.type || ""),
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        storagePath,
        downloadURL,
        selectedHaloRangeIds: selectedDocs.map((d) => d.docId),
        haloRules: { allowHaloIds },
      });

      router.replace(`/${user.uid}`);
    } catch (e: any) {
      setErr(e?.message ?? "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-6 max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Upload</h1>
          <p className="text-sm text-white/60">
            Upload → becomes a post → gated by HALO ranges (selected below).
          </p>
        </div>
        {user?.uid ? (
          <button className="text-sm underline text-white/70" onClick={() => router.push(`/${user.uid}`)}>
            Back to feed
          </button>
        ) : null}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
        <div>
          <div className="text-sm text-white/70 mb-1">File</div>
          <input type="file" className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {file ? (
            <div className="mt-2 text-xs text-white/60">
              {file.name} • {Math.round(file.size / 1024)} KB • {file.type || "unknown"}
            </div>
          ) : null}
        </div>

        <div>
          <div className="text-sm text-white/70 mb-1">Caption</div>
          <textarea
            className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-sm outline-none min-h-[90px]"
            placeholder="Optional caption..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="text-sm text-white/70">Visibility</div>
          <select
            className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-sm outline-none"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as Visibility)}
          >
            <option value="private">private</option>
            <option value="public">public</option>
            <option value="friends">friends (later)</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">HALO Ranges</div>
            <div className="text-xs text-white/60">
              Auto-loads all range docs where <span className="text-white/80">range[]</span> contains your haloId.
            </div>
          </div>
          <div className="text-xs text-white/60">
            {rangesBusy ? "Loading…" : myHaloId ? `haloId: ${myHaloId}` : "haloId: —"}
          </div>
        </div>

        {rangesBusy ? (
          <div className="text-sm text-white/60">Loading matching HALO ranges…</div>
        ) : ranges.length === 0 ? (
          <div className="text-sm text-white/60">
            No matching HALO range docs found for your haloId. (You can still upload; it just won’t be range-gated yet.)
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-white/60">
              Selected: <span className="text-white/80">{selectedRangeIds.length}</span> / {ranges.length}
            </div>

            <div className="space-y-2">
              {ranges.map((r) => (
                <label key={r.docId} className="flex items-start gap-2 rounded-xl border border-white/10 bg-black/30 p-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selectedRangeIds.includes(r.docId)}
                    onChange={() => toggleRange(r.docId)}
                  />
                  <div className="min-w-0">
                    <div className="text-sm">
                      <span className="text-white">{r.name ?? "Untitled range"}</span>
                      {r.username ? <span className="text-white/50"> • {r.username}</span> : null}
                    </div>
                    <div className="text-xs text-white/60">
                      docId: {r.docId} • haloIds in range: {r.range?.length ?? 0}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                onClick={() => setSelectedRangeIds(ranges.map((r) => r.docId))}
              >
                Select all
              </button>
              <button
                className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm"
                onClick={() => setSelectedRangeIds([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {err ? (
        <div className="text-sm text-red-300">
          {err}
        </div>
      ) : null}

      <button
        className="w-full rounded-xl bg-white text-black px-3 py-2 text-sm font-semibold disabled:opacity-60"
        disabled={!canUpload}
        onClick={upload}
      >
        {busy ? "Uploading…" : "Upload"}
      </button>
    </div>
  );
}
