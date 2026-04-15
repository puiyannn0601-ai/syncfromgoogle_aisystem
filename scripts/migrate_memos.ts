
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, query, where, updateDoc, doc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function migrateMemos() {
  console.log('Starting memo migration...');
  const memosRef = collection(db, 'memos');
  const q = query(memosRef, where('status', '==', 'done'));
  const snapshot = await getDocs(q);

  console.log(`Found ${snapshot.size} completed memos.`);
  
  let migratedCount = 0;
  for (const memoDoc of snapshot.docs) {
    const data = memoDoc.data();
    if (!data.completedAt) {
      const fallbackDate = data.doneAt || data.updatedAt || data.createdAt;
      const fallbackUser = data.doneBy || data.updatedBy || data.createdBy;
      
      if (fallbackDate) {
        await updateDoc(doc(db, 'memos', memoDoc.id), {
          completedAt: fallbackDate,
          completedBy: fallbackUser || 'system'
        });
        migratedCount++;
      }
    }
  }

  console.log(`Migration complete. Migrated ${migratedCount} memos.`);
  process.exit(0);
}

migrateMemos().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
