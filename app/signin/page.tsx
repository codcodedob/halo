"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from "firebase/firestore";

import { auth, db } from "@/lib/firebase";

export default function SignInPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolveUsernameAndRedirect(uid: string) {
    // Your users are stored with docId = uid AND field { id: uid }
    const direct = await getDoc(doc(db, "users", uid));
    if (direct.exists()) {
      const d: any = direct.data();
      if (d.username) {
        router.replace(`/@${d.username}`);
        return;
      }
    }

    // Fallback: query by field id == uid
    const usersRef = collection(db, "users");
    const q1 = query(usersRef, where("id", "==", uid), limit(1));
    const snap = await getDocs(q1);
    const found = snap.docs[0];

    if (found) {
      const d: any = found.data();
      if (d.username) {
        router.replace(`/@${d.username}`);
        return;
      }
    }

    // Absolute fallback (should not happen in production)
    router.replace(`/${uid}`);
  }

  async function submit() {
    setError(null);
    setBusy(true);

    try {
      let userCred;

      if (mode === "signin") {
        userCred = await signInWithEmailAndPassword(auth, email, password);
      } else {
        userCred = await createUserWithEmailAndPassword(auth, email, password);

        // OPTIONAL: minimal user doc creation if it doesn't exist yet
        const uid = userCred.user.uid;
        const userRef = doc(db, "users", uid);
        const snap = await getDoc(userRef);

        if (!snap.exists()) {
          await setDoc(userRef, {
            id: uid,
            email,
            username: email.split("@")[0], // placeholder; user can change later
            haloId: null,
            status: "ACTIVE",
            createdAt: Date.now(),
          });
        }
      }

      await resolveUsernameAndRedirect(userCred.user.uid);
    } catch (e: any) {
      setError(e?.message ?? "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto p-6">
      <h1 className="text-2xl font-semibold">HALO</h1>
      <p className="mt-1 text-sm text-white/60">
        Sign in to your HALO identity.
      </p>

      <div className="mt-4 space-y-3">
        <input
          className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-sm outline-none"
          placeholder="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />

        <input
          className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-sm outline-none"
          placeholder="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />

        {error ? (
          <div className="text-sm text-red-300">{error}</div>
        ) : null}

        <button
          className="w-full rounded-xl bg-white text-black px-3 py-2 text-sm font-semibold disabled:opacity-60"
          disabled={busy || !email || password.length < 6}
          onClick={submit}
        >
          {busy
            ? "Working…"
            : mode === "signin"
            ? "Sign in"
            : "Create account"}
        </button>

        <button
          className="text-xs text-white/60 underline"
          onClick={() =>
            setMode(mode === "signin" ? "signup" : "signin")
          }
          disabled={busy}
        >
          {mode === "signin"
            ? "Need an account? Sign up"
            : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}
