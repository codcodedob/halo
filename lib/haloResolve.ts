import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Your user docs appear to be stored in Firestore with docId == uid
 * AND also contain field { id: uid }. This function supports both patterns.
 */
export async function getUserByUid(uid: string): Promise<{
  uid: string;
  haloId: string;
  username?: string;
} | null> {
  // Fast path: doc id == uid
  const direct = await getDoc(doc(db, "users", uid));
  if (direct.exists()) {
    const d: any = direct.data();
    return {
      uid: d.id || uid,
      haloId: d.haloId,
      username: d.username,
    };
  }

  // Fallback: query by field id == uid
  const usersRef = collection(db, "users");
  const q1 = query(usersRef, where("id", "==", uid), limit(1));
  const s1 = await getDocs(q1);
  const found = s1.docs[0];
  if (!found) return null;

  const d: any = found.data();
  return {
    uid: d.id || found.id,
    haloId: d.haloId,
    username: d.username,
  };
}

/**
 * HALO range docs: collection "haloranges"
 * We want "all docs where range array contains my haloId"
 */
export type HaloRangeDoc = {
  docId: string;     // Firestore doc id
  id?: string;       // field "id" if present
  name?: string;
  username?: string;
  user?: string;     // creator uid
  range: string[];   // array of haloIds
  timeStamp?: any;
};

export async function getHaloRangesThatIncludeHaloId(haloId: string): Promise<HaloRangeDoc[]> {
  const ref = collection(db, "haloranges");
  const q1 = query(ref, where("range", "array-contains", haloId), limit(100));
  const snap = await getDocs(q1);

  return snap.docs.map((docSnap) => {
    const d: any = docSnap.data();
    return {
      docId: docSnap.id,
      id: d.id,
      name: d.name,
      username: d.username,
      user: d.user,
      range: Array.isArray(d.range) ? d.range : [],
      timeStamp: d.timeStamp,
    };
  });
}
