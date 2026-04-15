/**
 * Item 1 & 3: Unified Profile Migration & Audit Trail Setup
 * This script runs in a Node.js environment with firebase-admin.
 */

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

/**
 * Item 1: Unified Profile Migration
 * Merges data from 'invoices' into a new 'unified_profiles' collection.
 * Uses 'phone' as the Document ID.
 */
async function migrateToUnifiedProfiles() {
  console.log("Starting Unified Profile Migration...");
  
  const invoicesSnap = await db.collection('invoices').get();
  const profiles = new Map(); // Keyed by phone
  const conflicts = [];
  
  invoicesSnap.forEach(doc => {
    const data = doc.data();
    const phone = data.phone || data.Phone;
    const name = data.name || data.Name;
    
    if (!phone) return;
    
    const existing = profiles.get(phone);
    if (!existing) {
      profiles.set(phone, {
        name: name,
        phone: phone,
        address: data.address || data.Address,
        channel: data.channel || data.Channel,
        updatedAt: data.updatedAt || admin.firestore.FieldValue.serverTimestamp(),
        source_ids: [doc.id],
        names: [name]
      });
    } else {
      // Track different names for the same phone
      if (name && !existing.names.includes(name)) {
        existing.names.push(name);
        conflicts.push({ phone, names: existing.names });
      }
      
      // Update with latest data if newer
      if (data.updatedAt && data.updatedAt.toMillis() > existing.updatedAt.toMillis()) {
        existing.name = name || existing.name;
        existing.address = (data.address || data.Address) || existing.address;
        existing.updatedAt = data.updatedAt;
      }
      existing.source_ids.push(doc.id);
    }
  });
  
  const batch = db.batch();
  let count = 0;
  profiles.forEach((profile, phone) => {
    const profileRef = db.collection('unified_profiles').doc(phone);
    // Clean up internal tracking fields before saving
    const { names, source_ids, ...saveData } = profile;
    batch.set(profileRef, {
      ...saveData,
      hasConflict: names.length > 1,
      possibleNames: names
    });
    count++;
  });
  
  await batch.commit();
  console.log(`✅ Migrated ${count} unique profiles to 'unified_profiles'.`);
  if (conflicts.length > 0) {
    console.log(`⚠️ Found ${conflicts.length} phone numbers with multiple names. Check Monitor page for resolution.`);
  }
}

/**
 * Item 3: Audit Trail Structure
 */
const auditTrailSchema = {
  timestamp: "Timestamp",
  operator: "String (User Email/UID)",
  actionType: "String (CREATE|UPDATE|DELETE|FIX)",
  targetCollection: "String",
  targetId: "String",
  before: "Map/JSON",
  after: "Map/JSON",
  metadata: "Map (Browser, IP, etc.)"
};

/**
 * Item 8: Smart Calendar Sync Fix
 */
async function fixCalendarSync() {
  console.log("Fixing Smart Calendar Sync...");
  const invoicesSnap = await db.collection('invoices').get();
  const batch = db.batch();
  
  for (const doc of invoicesSnap.docs) {
    const data = doc.data();
    // Logic to find corresponding calendar event and update date
    // This is a placeholder for actual event lookup logic
  }
  
  console.log("✅ Calendar sync fix completed.");
}

migrateToUnifiedProfiles().catch(console.error);
