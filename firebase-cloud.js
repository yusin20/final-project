import { getFirebaseClient } from './firebase-client.js?v=20261211-firebase-cloud-3';

const hasContent = value => Boolean(value && (
  ['subjects', 'tasks', 'projects', 'workTasks', 'monthlyGoals', 'suggestions', 'timetable', 'otherTasks'].some(key => Array.isArray(value[key]) && value[key].length) ||
  value.annualNote || value.dashboardQuote
));
const snapshotId = () => crypto.randomUUID ? crypto.randomUUID() : `backup-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const safeDocumentSize = 800 * 1024;
const stableStringify = value => Array.isArray(value) ? `[${value.map(stableStringify).join(',')}]` : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}` : JSON.stringify(value);
const fitBackups = (plannerData, backups) => {
  const kept = [...backups].slice(0, 5);
  while (kept.length && new TextEncoder().encode(JSON.stringify({plannerData, plannerBackups: kept})).length > safeDocumentSize) kept.pop();
  return kept;
};

export function createFirebaseCloudData(clientProvider = getFirebaseClient) {
 return {
  async load(uid) {
    const { db, firestoreSdk } = await clientProvider();
    const reference = firestoreSdk.doc(db, 'users', uid);
    const snapshot = await firestoreSdk.getDoc(reference);
    return snapshot.exists() ? snapshot.data().plannerData ?? null : null;
  },

  async backups(uid) {
    const { db, firestoreSdk } = await clientProvider();
    const snapshot = await firestoreSdk.getDoc(firestoreSdk.doc(db, 'users', uid));
    if (!snapshot.exists()) return [];
    return Array.isArray(snapshot.data().plannerBackups) ? snapshot.data().plannerBackups : [];
  },

  async save(uid, plannerData, {allowEmptyOverwrite = false} = {}) {
    const { db, firestoreSdk } = await clientProvider();
    const reference = firestoreSdk.doc(db, 'users', uid);
    const cleanData = JSON.parse(JSON.stringify(plannerData));
    await firestoreSdk.runTransaction(db, async transaction => {
      const snapshot = await transaction.get(reference);
      const previousDocument = snapshot.exists() ? snapshot.data() : {};
      const previousData = previousDocument.plannerData;
      if (!allowEmptyOverwrite && !hasContent(cleanData) && hasContent(previousData)) {
        const error = new Error('已阻止空白資料覆蓋現有雲端紀錄。');
        error.code = 'cloud/empty-overwrite-blocked';
        throw error;
      }
      let backups = Array.isArray(previousDocument.plannerBackups) ? previousDocument.plannerBackups : [];
      if (hasContent(previousData) && stableStringify(previousData) !== stableStringify(cleanData)) {
        backups = [{id: snapshotId(), createdAt: new Date().toISOString(), plannerData: previousData}, ...backups];
      }
      backups = fitBackups(cleanData, backups);
      transaction.set(reference, {
        plannerData: cleanData,
        plannerBackups: backups,
        updatedAt: firestoreSdk.serverTimestamp()
      });
    });
  },

  async restoreBackup(uid, backupId) {
    const { db, firestoreSdk } = await clientProvider();
    const reference = firestoreSdk.doc(db, 'users', uid);
    let restoredData = null;
    await firestoreSdk.runTransaction(db, async transaction => {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists()) throw new Error('找不到雲端資料文件。');
      const current = snapshot.data();
      const backups = Array.isArray(current.plannerBackups) ? current.plannerBackups : [];
      const selected = backups.find(item => item.id === backupId);
      if (!selected?.plannerData) throw new Error('找不到這個雲端還原點，請重新整理設定頁。');
      restoredData = selected.plannerData;
      const nextBackups = fitBackups(restoredData, [
        ...(hasContent(current.plannerData) ? [{id: snapshotId(), createdAt: new Date().toISOString(), plannerData: current.plannerData}] : []),
        ...backups.filter(item => item.id !== backupId)
      ]);
      transaction.set(reference, {
        plannerData: restoredData,
        plannerBackups: nextBackups,
        updatedAt: firestoreSdk.serverTimestamp()
      });
    });
    return restoredData;
  }
 };
}

export const firebaseCloudData = createFirebaseCloudData();
