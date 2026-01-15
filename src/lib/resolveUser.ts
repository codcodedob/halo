import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

export type ResolvedUser = {
  uid: string;
  username: string;
};

function normalizeUsername(input: string) {
  const decoded = decodeURIComponent(input || "");
  const noAt = decoded.startsWith("@") ? decoded.slice(1) : decoded;
  return noAt.trim();
}

/**
 * Resolve a public username to a UID using `takenUserNames`.
 *
 * Firestore structure:
 * takenUserNames/{USERNAME} -> { id: "<uid>" }
 */
export async function resolveUserByUsername(
  input: string
): Promise<ResolvedUser | null> {
  const username = normalizeUsername(input);
  if (!username) return null;

  // IMPORTANT:
  // Use the exact username as stored in takenUserNames
  // (case-sensitive by design — usernames are unique)
  const ref = doc(db, "takenUserNames", username);
  const snap = await getDoc(ref);

  if (!snap.exists()) return null;

  const data = snap.data();
  const uid = data?.id;

  if (!uid || typeof uid !== "string") return null;

  return {
    uid,
    username,
  };
}
