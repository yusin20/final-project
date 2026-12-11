import { getFirebaseClient } from './firebase-client.js?v=20261211-firebase-cloud-3';

export const firebaseCloudData = {
  async load(uid) {
    const { db, firestoreSdk } = await getFirebaseClient();
    const reference = firestoreSdk.doc(db, 'users', uid);
    const snapshot = await firestoreSdk.getDoc(reference);
    return snapshot.exists() ? snapshot.data().plannerData ?? null : null;
  },

  async save(uid, plannerData) {
    const { db, firestoreSdk } = await getFirebaseClient();
    const reference = firestoreSdk.doc(db, 'users', uid);
    const cleanData = JSON.parse(JSON.stringify(plannerData));
    await firestoreSdk.setDoc(reference, {
      plannerData: cleanData,
      updatedAt: firestoreSdk.serverTimestamp()
    });
  }
};
