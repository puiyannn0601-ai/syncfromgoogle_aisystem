import { 
  collection, getDocs, query, where, limit, 
  doc, setDoc, deleteDoc, orderBy 
} from 'firebase/firestore';
import { db, auth } from './firebase';

import { getFirstShipmentDate } from './utils/shipmentDate';

export interface DiagnosticReport {
  timestamp: string;
  dataSources: any;
  frontendState: any;
  syncLogic: any;
  firestoreRules: any;
  summary: string;
}

export const diagnoseDataSources = async (userProfile: any) => {
  console.log("--- Diagnosing Data Sources ---");
  const results: any = {};

  try {
    // 1. Invoices count
    const invoicesSnap = await getDocs(collection(db, 'invoices'));
    results.invoicesTotalCount = invoicesSnap.size;

    // 2. MonitorQueue count
    const monitorSnap = await getDocs(collection(db, 'monitorQueue'));
    results.monitorQueueTotalCount = monitorSnap.size;

    // 3. Auth status
    results.authStatus = {
      uid: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified
    };

    // 4. User permissions
    results.userProfile = {
      role: userProfile?.role,
      status: userProfile?.status,
      isApproved: userProfile?.status === 'approved'
    };

    // 5. Sample Invoices
    const invoicesSampleQ = query(collection(db, 'invoices'), limit(5));
    const invoicesSampleSnap = await getDocs(invoicesSampleQ);
    results.invoicesSample = invoicesSampleSnap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        orderId: data.orderId,
        status: data.status,
        shipDate1: getFirstShipmentDate(data),
        uid: data.uid
      };
    });

    // 6. Sample MonitorQueue
    const monitorSampleQ = query(collection(db, 'monitorQueue'), limit(5));
    const monitorSampleSnap = await getDocs(monitorSampleQ);
    results.monitorQueueSample = monitorSampleSnap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        orderId: data.orderId,
        status: data.status,
        addedAt: data.addedAt?.toDate?.()?.toISOString() || data.addedAt
      };
    });

    console.log("Data Sources Results:", results);
    return results;
  } catch (error) {
    console.error("diagnoseDataSources error:", error);
    return { error: String(error) };
  }
};

export const diagnoseFrontendState = (states: {
  records: any[];
  monitorOrders: any[];
  editedMergedData: any[];
  lastUploadedRecords: any[];
}) => {
  console.log("--- Diagnosing Frontend State ---");
  const results = {
    recordsLength: states.records.length,
    monitorOrdersLength: states.monitorOrders.length,
    editedMergedDataLength: states.editedMergedData.length,
    lastUploadedRecordsLength: states.lastUploadedRecords.length,
    samples: {
      records: states.records.slice(0, 3),
      monitorOrders: states.monitorOrders.slice(0, 3),
      editedMergedData: states.editedMergedData.slice(0, 3),
      lastUploadedRecords: states.lastUploadedRecords.slice(0, 3)
    }
  };

  console.log("Frontend State Results:", results);
  return results;
};

export const diagnoseSyncLogic = (handleSyncToMonitor: any) => {
  console.log("--- Diagnosing Sync Logic ---");
  const results: any = {
    handleSyncToMonitorExists: typeof handleSyncToMonitor === 'function'
  };

  // We can't easily inspect the function body at runtime, 
  // but we can log its existence and provide a checklist.
  results.checklist = [
    "Does it write to 'invoices'?",
    "Does it write to 'monitorQueue'?",
    "Are IDs consistent?",
    "Is status set to 'pending'?",
    "Is shipDate1 checked?"
  ];

  console.log("Sync Logic Results:", results);
  return results;
};

export const diagnoseFirestoreRules = async () => {
  console.log("--- Diagnosing Firestore Rules ---");
  const results: any = {};

  const testDocId = `diag_test_${Date.now()}`;

  // Test Invoices
  try {
    await getDocs(query(collection(db, 'invoices'), limit(1)));
    results.invoicesRead = "SUCCESS";
  } catch (e) {
    results.invoicesRead = `FAILED: ${String(e)}`;
  }

  try {
    const testRef = doc(db, 'invoices', testDocId);
    await setDoc(testRef, { test: true, createdAt: new Date(), uid: auth.currentUser?.uid });
    results.invoicesWrite = "SUCCESS";
    await deleteDoc(testRef);
    results.invoicesDelete = "SUCCESS";
  } catch (e) {
    results.invoicesWrite = `FAILED: ${String(e)}`;
  }

  // Test MonitorQueue
  try {
    await getDocs(query(collection(db, 'monitorQueue'), limit(1)));
    results.monitorQueueRead = "SUCCESS";
  } catch (e) {
    results.monitorQueueRead = `FAILED: ${String(e)}`;
  }

  try {
    const testRef = doc(db, 'monitorQueue', testDocId);
    await setDoc(testRef, { test: true, addedAt: new Date() });
    results.monitorQueueWrite = "SUCCESS";
    await deleteDoc(testRef);
    results.monitorQueueDelete = "SUCCESS";
  } catch (e) {
    results.monitorQueueWrite = `FAILED: ${String(e)}`;
  }

  console.log("Firestore Rules Results:", results);
  return results;
};

export const runFullDiagnosis = async (userProfile: any, states: any, handleSyncToMonitor: any) => {
  const dataSources = await diagnoseDataSources(userProfile);
  const frontendState = diagnoseFrontendState(states);
  const syncLogic = diagnoseSyncLogic(handleSyncToMonitor);
  const firestoreRules = await diagnoseFirestoreRules();

  const report: DiagnosticReport = {
    timestamp: new Date().toISOString(),
    dataSources,
    frontendState,
    syncLogic,
    firestoreRules,
    summary: ""
  };

  // Generate Summary
  let summary = "Diagnosis Summary:\n";
  if (dataSources.invoicesTotalCount > 0 && frontendState.recordsLength === 0) {
    summary += "- ALERT: Firestore has invoices but frontend 'records' state is empty. Check query filters (uid) or permissions.\n";
  }
  if (dataSources.monitorQueueTotalCount !== dataSources.invoicesTotalCount && dataSources.monitorQueueTotalCount > 0) {
    summary += "- INFO: monitorQueue count differs from invoices. This is expected if only some are pending.\n";
  }
  if (firestoreRules.invoicesRead !== "SUCCESS" || firestoreRules.monitorQueueRead !== "SUCCESS") {
    summary += "- CRITICAL: Permission denied on one or more collections.\n";
  }
  if (userProfile?.status !== 'approved') {
    summary += "- WARNING: User status is not 'approved'. Listeners may be blocked.\n";
  }

  report.summary = summary;
  console.log("%c--- FINAL DIAGNOSTIC REPORT ---", "color: white; background: blue; font-weight: bold; padding: 4px;");
  console.table({
    Invoices_DB: dataSources.invoicesTotalCount,
    Invoices_UI: frontendState.recordsLength,
    Monitor_DB: dataSources.monitorQueueTotalCount,
    Monitor_UI: frontendState.monitorOrdersLength,
    User_Role: userProfile?.role,
    User_Status: userProfile?.status
  });
  console.log(report.summary);
  console.log("Full Report Object:", report);

  return report;
};
