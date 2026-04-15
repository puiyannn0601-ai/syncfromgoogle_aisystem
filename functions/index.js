/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const XLSX = require('xlsx');

admin.initializeApp();

/**
 * Scheduled Daily Report Archive
 * Runs every day at midnight (00:00)
 * 
 * To deploy:
 * 1. Ensure you have firebase-tools installed
 * 2. Run `firebase deploy --only functions`
 */
exports.dailyReportScheduler = functions.pubsub.schedule('0 0 * * *').onRun(async (context) => {
  const db = admin.firestore();
  const storage = admin.storage();

  try {
    // 1. Fetch settings
    const settingsDoc = await db.collection('settings').doc('dailyReport').get();
    if (!settingsDoc.exists || !settingsDoc.data().autoArchiveEnabled) {
      console.log('Auto archive is disabled in settings.');
      return null;
    }

    // 2. Fetch latest data (from invoices)
    // In a real scenario, you might want to fetch based on specific criteria
    const snapshot = await db.collection('invoices').orderBy('createdAt', 'desc').get();
    const dataToExport = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    if (dataToExport.length === 0) {
      console.log('No records to export.');
      return null;
    }

    // 3. Fetch column mapping (optional but recommended for consistency)
    // For this example, we'll use all keys from the first record
    const headers = Object.keys(dataToExport[0]);

    // 4. Generate Excel
    const ws = XLSX.utils.json_to_sheet(dataToExport, { header: headers });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Invoices");
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // 5. Upload to Storage
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `Daily_Report_${timestamp}_AUTO.xlsx`;
    const bucket = storage.bucket();
    const file = bucket.file(`daily_reports/${fileName}`);

    await file.save(buffer, {
      metadata: { 
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        metadata: {
          generatedBy: 'SYSTEM_AUTO',
          recordCount: dataToExport.length
        }
      }
    });

    // Get a long-lived download URL
    const [fileUrl] = await file.getSignedUrl({
      action: 'read',
      expires: '03-01-2500' // Far future
    });

    // 6. Save metadata to Firestore
    await db.collection('dailyReports').add({
      fileName,
      fileUrl,
      generatedAt: admin.firestore.FieldValue.serverTimestamp(),
      recordCount: dataToExport.length,
      generatedBy: 'SYSTEM_AUTO'
    });

    console.log(`Auto report archived successfully: ${fileName}`);
  } catch (error) {
    console.error('Error in dailyReportScheduler:', error);
  }
  return null;
});
