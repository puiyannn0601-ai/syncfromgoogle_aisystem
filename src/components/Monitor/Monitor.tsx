import React, { useState, useEffect, useMemo } from 'react';
import { 
  Search, Filter, CheckCircle2, AlertTriangle, Edit3, 
  Download, ChevronDown, ChevronUp, MoreHorizontal, 
  Check, X, AlertCircle, Info, ArrowUpDown, Loader2,
  History, List, ShieldAlert, Clock, Calendar as CalendarIcon,
  PackageSearch, FileText, User as UserIcon, ArrowRight,
  CheckCircle, XCircle, Edit, Eye, Database, FileSpreadsheet, Upload, Globe, Store
} from 'lucide-react';
import { 
  collection, query, where, onSnapshot, doc, 
  updateDoc, writeBatch, serverTimestamp, getDocs,
  addDoc, deleteDoc, Timestamp, orderBy, limit as firestoreLimit, getDoc
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage } from '../../firebase';
import { detectAnomalies, ANOMALY_RULES, Anomaly } from './utils';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { getStableRecordKey } from '../../App';
import { getFirstShipmentDate } from '../../utils/shipmentDate';
import { DataConflict } from '../../types';

interface MonitorOrder extends Record<string, any> {
  id: string;
  orderId: string;
  name: string;
  status: string;
  anomalies: Anomaly[];
}

interface AnomalyLog {
  id?: string;
  orderId: string;
  orderName: string;
  anomalyCode: string;
  anomalyMessage: string;
  severity: 'low' | 'medium' | 'high';
  action: 'forced_confirm' | 'auto_fixed' | 'manual_fixed' | 'ignored';
  handledBy: string;
  handledAt: Timestamp;
  createdAt: Timestamp;
}

type MonitorTab = 'all' | 'anomaly' | 'today' | 'overdue' | 'pending_date' | 'checked' | 'special' | 'merger' | 'conflicts';

import { parseQuantityWithUnit } from '../../App';

interface MonitorProps {
  userProfile?: any;
  records?: any[];
  profileMapping?: any;
}

export const Monitor: React.FC<MonitorProps> = ({ userProfile, records: initialRecords, profileMapping }) => {
  const [orders, setOrders] = useState<MonitorOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<MonitorTab>('all');
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [isConfirmingBatch, setIsConfirmingBatch] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [anomalyLogs, setAnomalyLogs] = useState<AnomalyLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [showMonitoredItems, setShowMonitoredItems] = useState(false);
  const [mergeSuggestions, setMergeSuggestions] = useState<any[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [conflicts, setConflicts] = useState<DataConflict[]>([]);
  const [loadingConflicts, setLoadingConflicts] = useState(false);
  const [showUploadHistoryModal, setShowUploadHistoryModal] = useState(false);
  const [uploadBackups, setUploadBackups] = useState<any[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const [showRestoreConflictModal, setShowRestoreConflictModal] = useState(false);
  const [restoreConflicts, setRestoreConflicts] = useState<any[]>([]);
  const [currentRestoreBackup, setCurrentRestoreBackup] = useState<any>(null);
  const [showUploadTemplates, setShowUploadTemplates] = useState(false);
  const [uploadType, setUploadType] = useState<'online' | 'offline' | 'excel' | null>(null);
  const [mappingConfig, setMappingConfig] = useState<any>(null);
  const [excelData, setExcelData] = useState<any[]>([]);

  // Stats for tabs
  const tabStats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const twoWeeksAgoStr = twoWeeksAgo.toISOString().split('T')[0];

    return {
      all: orders.filter(o => o.status === 'pending').length,
      anomaly: orders.filter(o => o.anomalies.length > 0).length,
      today: orders.filter(o => {
        const firstDate = getFirstShipmentDate(o);
        if (firstDate === today) return true;
        for (let i = 2; i <= 10; i++) {
          const d = o[`shipDate${i}`] || o[`shipdate${i}`] || o[`ShipDate${i}`];
          if (d === today) return true;
        }
        return false;
      }).length,
      overdue: orders.filter(o => {
        const firstDate = getFirstShipmentDate(o);
        const firstStatus = o.status1 || o.Status1;
        if (firstDate && firstDate < today && firstStatus !== 'done' && firstStatus !== 'checked') return true;
        for (let i = 2; i <= 10; i++) {
          const date = o[`shipDate${i}`] || o[`shipdate${i}`] || o[`ShipDate${i}`];
          const status = o[`status${i}`];
          if (date && date < today && status !== 'done' && status !== 'checked') return true;
        }
        return false;
      }).length,
      pending_date: orders.filter(o => {
        // Find last shipDate
        let lastDate = '';
        let lastIdx = 0;
        for (let i = 1; i <= 10; i++) {
          if (o[`shipDate${i}`]) {
            lastDate = o[`shipDate${i}`];
            lastIdx = i;
          }
        }
        return lastDate && lastDate < twoWeeksAgoStr && !o[`shipDate${lastIdx + 1}`];
      }).length,
      checked: orders.filter(o => o.status === 'checked').length,
      special: orders.filter(o => {
        if (o.specialProduct || o.SpecialProduct) return true;
        for (let i = 1; i <= 20; i++) {
          if (o[`OrderProductSpecial${i}`] === true) return true;
        }
        return Object.keys(o).some(key => key.toLowerCase().includes('shipproductsspecial') && o[key] === true);
      }).length,
      merger: mergeSuggestions.length,
      conflicts: conflicts.length
    };
  }, [orders, mergeSuggestions, conflicts]);

  useEffect(() => {
    if (initialRecords) {
      const mappedRecords = initialRecords.map(order => ({
        ...order,
        anomalies: detectAnomalies(order, initialRecords)
      }));
      setOrders(mappedRecords);
      setLoading(false);
      return;
    }

    if (!auth.currentUser || !userProfile) return;

    // Fetch all pending and checked orders for monitoring
    const baseQ = query(collection(db, 'invoices'), where('status', 'in', ['pending', 'checked']));

    const unsubscribe = onSnapshot(baseQ, (snapshot) => {
      const allFetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      const filtered = allFetched.filter(order => getFirstShipmentDate(order));
      const mappedOrders = filtered.map(order => ({
        ...order,
        anomalies: detectAnomalies(order, allFetched)
      }));
      
      setOrders(mappedOrders);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userProfile, initialRecords]);

  const fetchMergeSuggestions = async () => {
    setLoadingSuggestions(true);
    try {
      const q = query(collection(db, 'unified_profiles'), where('hasConflict', '==', true));
      const snapshot = await getDocs(q);
      const suggestions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setMergeSuggestions(suggestions);
    } catch (error) {
      console.error("Error fetching merge suggestions:", error);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  useEffect(() => {
    fetchMergeSuggestions();
    
    // Fetch conflicts
    setLoadingConflicts(true);
    const conflictsQ = query(
      collection(db, 'data_conflicts'), 
      where('status', '==', 'pending'),
      orderBy('detectedAt', 'desc')
    );
    const unsubscribeConflicts = onSnapshot(conflictsQ, (snapshot) => {
      const fetchedConflicts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DataConflict));
      setConflicts(fetchedConflicts);
      setLoadingConflicts(false);
    }, (error) => {
      console.error("Error fetching conflicts:", error);
      setLoadingConflicts(false);
    });

    return () => unsubscribeConflicts();
  }, []);

  const logAudit = async (action: 'CREATE' | 'UPDATE' | 'DELETE' | 'BATCH_REPAIR' | 'AUTO_SCHEDULE', targetId: string, targetType: 'invoice' | 'profile' | 'setting', changes?: any, details?: string) => {
    try {
      await addDoc(collection(db, 'audit_trail'), {
        timestamp: serverTimestamp(),
        operator: auth.currentUser?.email || 'Unknown',
        operatorUid: auth.currentUser?.uid || 'Unknown',
        action,
        targetId,
        targetType,
        changes,
        details,
        userAgent: navigator.userAgent
      });
    } catch (error) {
      console.error("Audit log failed:", error);
    }
  };

  const handleMerge = async (phone: string, selectedName: string) => {
    try {
      const profileRef = doc(db, 'unified_profiles', phone);
      const profileSnap = await getDocs(query(collection(db, 'unified_profiles'), where('__name__', '==', phone)));
      const oldName = profileSnap.docs[0]?.data()?.name;

      await updateDoc(profileRef, {
        name: selectedName,
        hasConflict: false,
        updatedAt: serverTimestamp()
      });
      
      // Also update all invoices with this phone
      const q = query(collection(db, 'invoices'), where('phone', '==', phone));
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      snapshot.docs.forEach(doc => {
        batch.update(doc.ref, { name: selectedName, updatedAt: serverTimestamp() });
      });
      await batch.commit();
      
      await logAudit('UPDATE', phone, 'profile', { name: { old: oldName, new: selectedName } }, `Merged profile for phone ${phone} to name ${selectedName}`);
      
      setMergeSuggestions(prev => prev.filter(s => s.id !== phone));
      alert("合併成功");
    } catch (error) {
      console.error("Merge error:", error);
      alert("合併失敗");
    }
  };

  const resolveConflict = async (
    conflict: DataConflict, 
    action: 'use_excel' | 'keep_current' | 'manual_input',
    manualValue?: string
  ) => {
    try {
      const batch = writeBatch(db);
      
      // 決定最終值
      let finalValue: any;
      if (action === 'use_excel') finalValue = conflict.excelValue;
      else if (action === 'keep_current') finalValue = conflict.currentValue;
      else finalValue = manualValue;
      
      // 1. 更新訂單
      const orderRef = doc(db, 'invoices', conflict.orderId);
      batch.update(orderRef, {
        [conflict.field]: finalValue,
        updatedAt: serverTimestamp(),
        [`${conflict.field}_source`]: action === 'use_excel' ? 'excel' : 'manual',
        [`${conflict.field}_modifiedAt`]: serverTimestamp(),
        [`${conflict.field}_modifiedBy`]: auth.currentUser?.email
      });
      
      // 2. 標記衝突已解決
      const conflictRef = doc(db, 'data_conflicts', conflict.id!);
      batch.update(conflictRef, {
        status: 'resolved',
        resolvedAt: serverTimestamp(),
        resolvedBy: auth.currentUser?.email,
        resolvedAction: action,
        manualInputValue: manualValue || null
      });
      
      await batch.commit();
      
      await logAudit('UPDATE', conflict.orderId, 'invoice', { [conflict.field]: { old: conflict.currentValue, new: finalValue } }, `Resolved conflict for field ${conflict.field} using ${action}`);
      
      alert("衝突已解決");
    } catch (error) {
      console.error("Resolve conflict error:", error);
      alert("解決衝突失敗");
    }
  };
  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const q = query(collection(db, 'anomalyLogs'), orderBy('createdAt', 'desc'), firestoreLimit(50));
      const snapshot = await getDocs(q);
      const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AnomalyLog));
      setAnomalyLogs(logs);
    } catch (error) {
      console.error("Error fetching logs:", error);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (showLogsModal) fetchLogs();
  }, [showLogsModal]);

  const fetchBackups = async () => {
    setLoadingBackups(true);
    try {
      const q = query(collection(db, 'excel_backups'), orderBy('uploadedAt', 'desc'), firestoreLimit(20));
      const snap = await getDocs(q);
      setUploadBackups(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } catch (error) {
      console.error("Error fetching backups:", error);
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if (showUploadHistoryModal) fetchBackups();
  }, [showUploadHistoryModal]);

  const handleUploadExcelBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingExcel(true);
    try {
      const uploadId = `BACKUP_${Date.now()}`;
      const storageRef = ref(storage, `excel_backups/${uploadId}_${file.name}`);
      await uploadBytes(storageRef, file);
      const downloadUrl = await getDownloadURL(storageRef);

      // Read excel to get record count
      const reader = new FileReader();
      reader.onload = async (evt) => {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        await addDoc(collection(db, 'excel_backups'), {
          uploadId,
          fileName: file.name,
          fileUrl: downloadUrl,
          uploadedAt: serverTimestamp(),
          uploadedBy: auth.currentUser?.email,
          recordCount: data.length
        });
        fetchBackups();
      };
      reader.readAsBinaryString(file);
    } catch (error) {
      console.error("Error uploading backup:", error);
      alert("上載備份失敗");
    } finally {
      setIsUploadingExcel(false);
    }
  };

  const handleRestoreBackup = async (backup: any) => {
    try {
      const response = await fetch(backup.fileUrl);
      const arrayBuffer = await response.arrayBuffer();
      const wb = XLSX.read(arrayBuffer, { type: 'buffer' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(ws) as any[];

      const conflicts: any[] = [];
      const batch = writeBatch(db);
      let restoredCount = 0;

      for (const row of data) {
        const orderId = row.orderId || row['訂單編號'];
        const phone = row.phone || row['電話'];
        if (!orderId || !phone) continue;

        const q = query(collection(db, 'invoices'), where('orderId', '==', orderId), where('phone', '==', phone));
        const snap = await getDocs(q);

        if (snap.empty) continue;

        const docSnap = snap.docs[0];
        const systemData = docSnap.data();
        const updates: any = {};
        const rowConflicts: any = [];

        // Compare fields
        Object.keys(row).forEach(key => {
          const excelVal = row[key];
          const sysVal = systemData[key];

          if (excelVal !== undefined && excelVal !== null && excelVal !== '') {
            if (sysVal === undefined || sysVal === null || sysVal === '') {
              updates[key] = excelVal;
            } else if (String(sysVal) !== String(excelVal)) {
              rowConflicts.push({
                field: key,
                systemValue: sysVal,
                excelValue: excelVal,
                systemUpdatedAt: systemData.updatedAt
              });
            }
          }
        });

        if (rowConflicts.length > 0) {
          conflicts.push({
            id: docSnap.id,
            orderId,
            name: systemData.name,
            conflicts: rowConflicts
          });
        } else if (Object.keys(updates).length > 0) {
          batch.update(docSnap.ref, { ...updates, updatedAt: serverTimestamp() });
          restoredCount++;
        }
      }

      if (conflicts.length > 0) {
        setRestoreConflicts(conflicts);
        setCurrentRestoreBackup(backup);
        setShowRestoreConflictModal(true);
      } else {
        await batch.commit();
        alert(`恢復完成！已自動更新 ${restoredCount} 筆記錄。`);
      }
    } catch (error) {
      console.error("Error restoring backup:", error);
      alert("恢復失敗");
    }
  };

  const resolveRestoreConflict = async (orderId: string, field: string, value: any) => {
    try {
      const orderRef = doc(db, 'invoices', orderId);
      await updateDoc(orderRef, {
        [field]: value,
        updatedAt: serverTimestamp()
      });
      
      // Remove from local conflict list
      setRestoreConflicts(prev => prev.map(o => {
        if (o.id === orderId) {
          return { ...o, conflicts: o.conflicts.filter((c: any) => c.field !== field) };
        }
        return o;
      }).filter(o => o.conflicts.length > 0));
      
    } catch (error) {
      console.error("Error resolving conflict:", error);
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const countOrderProducts = (order: any) => {
    let count = 0;
    for (let i = 1; i <= 20; i++) {
      if (order[`orderproductname${i}`] || order[`OrderProductName${i}`] || order[`orderProductName${i}`]) count++;
    }
    return count;
  };

  const sortedAndFilteredOrders = useMemo(() => {
    let result = [...orders];
    const today = new Date().toISOString().split('T')[0];
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const twoWeeksAgoStr = twoWeeksAgo.toISOString().split('T')[0];

    // Tab Filtering
    switch (activeTab) {
      case 'all':
        result = result.filter(o => o.status === 'pending');
        break;
      case 'anomaly':
        result = result.filter(o => o.anomalies.length > 0);
        break;
      case 'today':
        result = result.filter(o => {
          const firstDate = getFirstShipmentDate(o);
          return firstDate === today || o.shipDate2 === today || o.shipdate2 === today;
        });
        break;
      case 'overdue':
        result = result.filter(o => {
          const firstDate = getFirstShipmentDate(o);
          const firstStatus = o.status1 || o.Status1;
          if (firstDate && firstDate < today && firstStatus !== 'done' && firstStatus !== 'checked') return true;
          for (let i = 2; i <= 10; i++) {
            const date = o[`shipDate${i}`] || o[`shipdate${i}`] || o[`ShipDate${i}`];
            const status = o[`status${i}`];
            if (date && date < today && status !== 'done' && status !== 'checked') return true;
          }
          return false;
        });
        break;
      case 'pending_date':
        result = result.filter(o => {
          let lastDate = '';
          let lastIdx = 0;
          for (let i = 1; i <= 10; i++) {
            if (o[`shipDate${i}`]) {
              lastDate = o[`shipDate${i}`];
              lastIdx = i;
            }
          }
          return lastDate && lastDate < twoWeeksAgoStr && !o[`shipDate${lastIdx + 1}`];
        });
        break;
      case 'checked':
        result = result.filter(o => o.status === 'checked');
        break;
      case 'special':
        result = result.filter(o => {
          if (o.specialProduct || o.SpecialProduct) return true;
          for (let i = 1; i <= 20; i++) {
            if (o[`OrderProductSpecial${i}`] === true) return true;
          }
          return Object.keys(o).some(key => key.toLowerCase().includes('shipproductsspecial') && o[key] === true);
        });
        break;
    }

    // Search
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(o => 
        o.orderId?.toLowerCase().includes(lowerSearch) || 
        o.name?.toLowerCase().includes(lowerSearch) ||
        o.phone?.toLowerCase().includes(lowerSearch)
      );
    }

    // Sort
    if (sortConfig) {
      result.sort((a, b) => {
        const valA = a[sortConfig.key] || '';
        const valB = b[sortConfig.key] || '';
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [orders, searchTerm, activeTab, sortConfig]);

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedOrders);
    if (newSelected.has(id)) newSelected.delete(id);
    else newSelected.add(id);
    setSelectedOrders(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedOrders.size === sortedAndFilteredOrders.length) {
      setSelectedOrders(new Set());
    } else {
      setSelectedOrders(new Set(sortedAndFilteredOrders.map(o => o.id)));
    }
  };

  const confirmOrder = async (order: MonitorOrder, forced = false) => {
    try {
      const orderRef = doc(db, 'invoices', order.id);
      const updates: any = {
        status: 'checked',
        checkedAt: serverTimestamp(),
        checkedBy: auth.currentUser?.email || 'Unknown',
      };

      for (let i = 1; i <= 10; i++) {
        if (order[`shipDate${i}`]) {
          updates[`status${i}`] = 'checked';
        }
      }

      await updateDoc(orderRef, updates);

      if (forced && order.anomalies.length > 0) {
        // Log anomalies
        const batch = writeBatch(db);
        order.anomalies.forEach(anomaly => {
          const logRef = doc(collection(db, 'anomalyLogs'));
          batch.set(logRef, {
            orderId: order.orderId,
            orderName: order.name,
            anomalyCode: anomaly.code,
            anomalyMessage: anomaly.message,
            severity: 'medium',
            action: 'forced_confirm',
            handledBy: auth.currentUser?.email || 'Unknown',
            handledAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    } catch (error) {
      console.error("Error confirming order:", error);
      alert("確認訂單失敗");
    }
  };

  const batchConfirm = async () => {
    const selectedList = orders.filter(o => selectedOrders.has(o.id));
    const hasAnomalies = selectedList.some(o => o.anomalies.length > 0);

    if (hasAnomalies) {
      alert("選中的訂單中有異常，請先處理異常訂單再進行批量確認。");
      return;
    }

    setIsConfirmingBatch(true);
    try {
      const batch = writeBatch(db);
      selectedList.forEach(order => {
        const orderRef = doc(db, 'invoices', order.id);
        const updates: any = {
          status: 'checked',
          checkedAt: serverTimestamp(),
          checkedBy: auth.currentUser?.email || 'Unknown',
        };
        for (let i = 1; i <= 10; i++) {
          if (order[`shipDate${i}`]) updates[`status${i}`] = 'checked';
        }
        batch.update(orderRef, updates);
      });
      await batch.commit();
      setSelectedOrders(new Set());
      alert(`成功批量確認 ${selectedList.length} 筆訂單`);
    } catch (error) {
      console.error("Batch confirm error:", error);
      alert("批量確認失敗");
    } finally {
      setIsConfirmingBatch(false);
    }
  };

  const exportToExcel = () => {
    // Only export checked orders as per prompt
    // But usually users want to export what they see. 
    // Prompt says: "匯出內容：status === 'checked' 的訂單"
    // I'll fetch them from Firestore or filter existing if we have them.
    // For now, let's export the currently filtered list if they are checked, 
    // or provide a separate button for all checked.
    
    const checkedOrders = orders.filter(o => o.status === 'checked');
    if (checkedOrders.length === 0) {
      alert("目前沒有已確認的訂單可供匯出。");
      return;
    }

    // Define priority headers
    const priority = ['orderId', 'name', 'phone', 'address', 'orderDate', 'channel', 'status', 'shiptotal', 'remarks'];
    
    // Get all keys
    const allKeys = new Set<string>();
    checkedOrders.forEach(o => {
      Object.keys(o).forEach(k => {
        if (!k.startsWith('__') && k !== 'id' && k !== 'uid' && k !== 'anomalies') {
          allKeys.add(k);
        }
      });
    });

    // Sort keys
    const sortedKeys = Array.from(allKeys).sort((a, b) => {
      const aIdx = priority.indexOf(a.toLowerCase());
      const bIdx = priority.indexOf(b.toLowerCase());
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return a.localeCompare(b);
    });

    const worksheetData = checkedOrders.map(order => {
      const row: any = {};
      sortedKeys.forEach(key => {
        let val = (order as any)[key];
        
        // Calculate shiptotal if missing
        if (key.toLowerCase() === 'shiptotal' && (!val || val === 0)) {
          // Try totalAmount first
          const totalAmt = (order as any).totalAmount || (order as any).total_amount;
          if (totalAmt) {
            val = totalAmt;
          } else {
            let total = 0;
            for (let i = 1; i <= 20; i++) {
              const qty = (order as any)[`orderproductqty${i}`] || (order as any)[`OrderProductQTY${i}`];
              if (qty) {
                const { value } = parseQuantityWithUnit(qty);
                total += value;
              }
            }
            if (total > 0) val = total;
          }
        }

        row[key] = val === undefined || val === null ? '' : val;
      });
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(worksheetData, { header: sortedKeys });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Checked Orders");
    XLSX.writeFile(workbook, `Checked_Orders_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
  };

  return (
    <div className="flex flex-col h-full bg-[#F5F5F0] p-6 space-y-6 overflow-hidden">
      {/* Header & Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            </div>
            📋 訂單監控中心
          </h1>
          <p className="text-xs text-gray-400 mt-1 uppercase tracking-widest font-bold">Real-time Order Monitoring & Anomaly Detection</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowMonitoredItems(!showMonitoredItems)}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${
              showMonitoredItems ? 'bg-[#5A5A40] text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <List className="w-4 h-4" />
            監控項目清單
          </button>
          <button
            onClick={() => setShowLogsModal(true)}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all flex items-center gap-2 text-amber-600"
          >
            <History className="w-4 h-4" />
            📜 異常記錄 Log
          </button>
          <button
            onClick={() => setShowUploadHistoryModal(true)}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all flex items-center gap-2 text-blue-600"
          >
            <Database className="w-4 h-4" />
            📂 查看上載紀錄
          </button>
          <button
            onClick={exportToExcel}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            📥 匯出已確認
          </button>
          <button
            onClick={batchConfirm}
            disabled={selectedOrders.size === 0 || isConfirmingBatch}
            className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-emerald-200"
          >
            {isConfirmingBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            批量確認 ({selectedOrders.size})
          </button>
        </div>
      </div>

      {/* Upload Templates Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div 
          whileHover={{ y: -5 }}
          className="bg-white p-6 rounded-[32px] border border-[#E5E5E0] shadow-sm hover:shadow-md transition-all group cursor-pointer"
          onClick={() => { setUploadType('online'); setShowUploadTemplates(true); }}
        >
          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <Globe className="w-6 h-6 text-blue-600" />
          </div>
          <h3 className="text-lg font-serif font-bold text-[#1A1A1A]">Online Invoice</h3>
          <p className="text-xs text-[#5A5A40] opacity-60 mt-1">上載圖片/PDF，使用 n1n.ai AI 提取數據。</p>
        </motion.div>

        <motion.div 
          whileHover={{ y: -5 }}
          className="bg-white p-6 rounded-[32px] border border-[#E5E5E0] shadow-sm hover:shadow-md transition-all group cursor-pointer"
          onClick={() => { setUploadType('offline'); setShowUploadTemplates(true); }}
        >
          <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <Store className="w-6 h-6 text-emerald-600" />
          </div>
          <h3 className="text-lg font-serif font-bold text-[#1A1A1A]">Offline Receipt</h3>
          <p className="text-xs text-[#5A5A40] opacity-60 mt-1">上載門市收據圖片，使用 OCR + AI 提取。</p>
        </motion.div>

        <motion.div 
          whileHover={{ y: -5 }}
          className="bg-white p-6 rounded-[32px] border border-[#E5E5E0] shadow-sm hover:shadow-md transition-all group cursor-pointer"
          onClick={() => { setUploadType('excel'); setShowUploadTemplates(true); }}
        >
          <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <FileSpreadsheet className="w-6 h-6 text-amber-600" />
          </div>
          <h3 className="text-lg font-serif font-bold text-[#1A1A1A]">Excel Merge</h3>
          <p className="text-xs text-[#5A5A40] opacity-60 mt-1">上載 Excel，使用欄位映射配置合併數據。</p>
        </motion.div>
      </div>

      {/* Monitored Items List (Collapsible) */}
      <AnimatePresence>
        {showMonitoredItems && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-white rounded-2xl p-6 border border-black/5 shadow-sm overflow-hidden"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#5A5A40]" />
                當前監控項目清單
              </h3>
              <span className="text-[10px] bg-[#F5F5F0] px-2 py-1 rounded-full font-bold text-[#5A5A40]">ACTIVE</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Object.entries(ANOMALY_RULES).map(([code, rule], idx) => (
                <div key={`rule-${code}-${idx}`} className="flex items-start gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="w-6 h-6 bg-white rounded-lg flex items-center justify-center text-[10px] font-mono font-bold text-[#5A5A40] border border-gray-200">
                    {code}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-700">{rule.message}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">{rule.severity.toUpperCase()}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tabs */}
      <div className="flex items-center gap-2 bg-white p-1 rounded-2xl shadow-sm border border-black/5 overflow-x-auto no-scrollbar">
        {(['all', 'anomaly', 'today', 'overdue', 'pending_date', 'checked', 'special', 'merger', 'conflicts'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === tab 
              ? 'bg-[#5A5A40] text-white shadow-lg shadow-[#5A5A40]/20' 
              : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            {tab === 'all' && <List className="w-4 h-4" />}
            {tab === 'anomaly' && <AlertTriangle className="w-4 h-4" />}
            {tab === 'today' && <Clock className="w-4 h-4" />}
            {tab === 'overdue' && <ShieldAlert className="w-4 h-4" />}
            {tab === 'pending_date' && <CalendarIcon className="w-4 h-4" />}
            {tab === 'checked' && <CheckCircle2 className="w-4 h-4" />}
            {tab === 'special' && <PackageSearch className="w-4 h-4" />}
            {tab === 'merger' && <UserIcon className="w-4 h-4" />}
            {tab === 'conflicts' && <AlertCircle className="w-4 h-4" />}
            
            {tab === 'all' ? '📋 全部待確認' : 
             tab === 'anomaly' ? '⚠️ 異常訂單' : 
             tab === 'today' ? '📦 今日應發貨' : 
             tab === 'overdue' ? '🔴 逾期發貨' : 
             tab === 'pending_date' ? '⏰ 待設定發貨日期' : 
             tab === 'checked' ? '✅ 已確認' : 
             tab === 'special' ? '🎁 特別款訂單' : 
             tab === 'merger' ? '👥 會員合併建議' : '⚠️ 數據衝突'}
            
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeTab === tab ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
            }`}>
              {tabStats[tab]}
            </span>
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-black/5 flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-[300px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="搜尋訂單編號、姓名、電話..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-[#5A5A40]/20 transition-all"
          />
        </div>
      </div>

      {/* Table / Merger / Conflicts View */}
      <div className="flex-1 bg-white rounded-2xl shadow-sm border border-black/5 overflow-hidden flex flex-col">
        {activeTab === 'merger' ? (
          <div className="p-8 overflow-y-auto">
            {/* ... existing merger view ... */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <h2 className="text-xl font-serif">會員合併建議</h2>
                <p className="text-xs text-gray-400 mt-1 uppercase tracking-widest font-bold">Duplicate phone numbers with different names detected</p>
              </div>
            </div>

            {loadingSuggestions ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
                <p className="mt-4 text-gray-500 font-medium">分析數據中...</p>
              </div>
            ) : mergeSuggestions.length === 0 ? (
              <div className="text-center py-20 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4" />
                <p className="text-gray-500 font-medium">目前沒有需要合併的會員資料</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {mergeSuggestions.map((suggestion, idx) => (
                  <div key={`${suggestion.id}-${idx}`} className="p-6 bg-gray-50 rounded-3xl border border-gray-100 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm border border-gray-100">
                          <UserIcon className="w-5 h-5 text-[#5A5A40]" />
                        </div>
                        <div>
                          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">電話號碼</p>
                          <p className="text-lg font-mono font-bold text-gray-900">{suggestion.phone}</p>
                        </div>
                      </div>
                      <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-[10px] font-bold uppercase tracking-wider">
                        發現 {suggestion.possibleNames?.length || 0} 個姓名
                      </span>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-bold text-gray-500">請選擇要保留的姓名：</p>
                      <div className="grid grid-cols-1 gap-2">
                        {suggestion.possibleNames?.map((name: string, pIdx: number) => (
                          <button
                            key={`merge-name-${suggestion.phone}-${name}-${pIdx}`}
                            onClick={() => handleMerge(suggestion.phone, name)}
                            className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-100 hover:border-emerald-500 hover:bg-emerald-50 transition-all group"
                          >
                            <span className="text-sm font-medium text-gray-700">{name}</span>
                            <Check className="w-4 h-4 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'conflicts' ? (
          <div className="p-8 overflow-y-auto">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
                <ShieldAlert className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h2 className="text-xl font-serif">數據衝突處理</h2>
                <p className="text-xs text-gray-400 mt-1 uppercase tracking-widest font-bold">Discrepancies between Excel and system data</p>
              </div>
            </div>

            {loadingConflicts ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-10 h-10 animate-spin text-red-500" />
                <p className="mt-4 text-gray-500 font-medium">載入衝突數據中...</p>
              </div>
            ) : conflicts.length === 0 ? (
              <div className="text-center py-20 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4" />
                <p className="text-gray-500 font-medium">目前沒有待處理的數據衝突</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6">
                {conflicts.map((conflict, idx) => (
                  <ConflictCard 
                    key={`${conflict.id}-${idx}`} 
                    conflict={conflict} 
                    onResolve={resolveConflict} 
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[1200px]">
            <thead className="sticky top-0 bg-gray-50 z-10">
              <tr className="border-b border-gray-100">
                <th className="p-4 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={selectedOrders.size === sortedAndFilteredOrders.length && sortedAndFilteredOrders.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('orderId')}>
                  <div className="flex items-center gap-1">
                    訂單編號 <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('name')}>
                  <div className="flex items-center gap-1">
                    客戶姓名 <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">電話</th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">地址</th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">產品摘要</th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">發貨日期</th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">異常提示</th>
                <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-20 text-center">
                    <Loader2 className="w-10 h-10 animate-spin text-emerald-500 mx-auto" />
                    <p className="mt-4 text-gray-500 font-medium">載入中...</p>
                  </td>
                </tr>
              ) : sortedAndFilteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-20 text-center">
                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Search className="w-8 h-8 text-gray-300" />
                    </div>
                    <p className="text-gray-500 font-medium">找不到符合條件的訂單</p>
                  </td>
                </tr>
              ) : (
                sortedAndFilteredOrders.map((order, idx) => (
                  <tr 
                    key={getStableRecordKey(order)} 
                    className={`group hover:bg-gray-50 transition-colors ${order.anomalies.length > 0 ? 'bg-amber-50/30' : ''}`}
                  >
                    <td className="p-4 text-center">
                      <input
                        type="checkbox"
                        checked={selectedOrders.has(order.id)}
                        onChange={() => toggleSelect(order.id)}
                        className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                      />
                    </td>
                    <td className="p-4 font-mono text-sm font-bold text-gray-900">{order.orderid || order.orderId}</td>
                    <td className="p-4 text-sm font-medium text-gray-700">{order.name || order.Name}</td>
                    <td className="p-4 text-sm text-gray-500">{order.phone || order.Phone}</td>
                    <td className="p-4 text-sm text-gray-500 max-w-xs truncate" title={order.address || order.Address}>
                      {order.address || order.Address}
                    </td>
                    <td className="p-4 text-sm text-gray-500">
                      {countOrderProducts(order)} 項產品
                    </td>
                    <td className="p-4 text-sm text-gray-500">{getFirstShipmentDate(order)}</td>
                    <td className="p-4">
                      {order.anomalies.length > 0 ? (
                        <div className="flex items-center gap-1 text-amber-600 group/hint relative">
                          <AlertTriangle className="w-4 h-4" />
                          <span className="text-xs font-bold">{order.anomalies.length} 項異常</span>
                          
                          {/* Tooltip */}
                          <div className="absolute bottom-full left-0 mb-2 w-64 bg-white p-3 rounded-xl shadow-xl border border-amber-100 opacity-0 group-hover/hint:opacity-100 pointer-events-none transition-all z-20">
                            <h4 className="text-xs font-bold text-amber-800 mb-2 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> 異常清單
                            </h4>
                            <ul className="space-y-1">
                              {order.anomalies.map((a, aIdx) => (
                                <li key={`anomaly-hint-${order.id}-${a.code}-${aIdx}`} className="text-[10px] text-gray-600 flex gap-1">
                                  <span className="font-mono text-amber-600">[{a.code}]</span>
                                  {a.message}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 className="w-4 h-4" />
                          <span className="text-xs font-bold">正常</span>
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => (window as any).openCustomerProfile?.(order.id, order)}
                          className="p-2 text-gray-400 hover:text-[#5A5A40] hover:bg-gray-100 rounded-lg transition-all"
                          title="查看客戶資料"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button 
                          className="p-2 text-gray-400 hover:text-[#5A5A40] hover:bg-gray-100 rounded-lg transition-all"
                          title="編輯詳情"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {order.anomalies.length > 0 ? (
                          <button 
                            onClick={() => {
                              if (confirm(`訂單 ${order.orderId} 存在 ${order.anomalies.length} 項異常，是否強制確認？`)) {
                                confirmOrder(order, true);
                              }
                            }}
                            className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                            title="強制確認"
                          >
                            <ShieldAlert className="w-5 h-5" />
                          </button>
                        ) : (
                          <button 
                            onClick={() => confirmOrder(order)}
                            className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all"
                            title="確認訂單"
                          >
                            <Check className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>

      {/* Anomaly Logs Modal */}
      <AnimatePresence>
        {showLogsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[32px] w-full max-w-4xl max-h-[80vh] overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="p-8 border-b border-gray-100 flex items-center justify-between bg-[#F5F5F0]/30">
                <div>
                  <h2 className="text-2xl font-serif flex items-center gap-3">
                    <History className="w-6 h-6 text-amber-600" />
                    異常處理記錄 Log
                  </h2>
                  <p className="text-xs text-gray-400 mt-1 uppercase tracking-widest font-bold">History of forced confirmations and manual fixes</p>
                </div>
                <button 
                  onClick={() => setShowLogsModal(false)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-gray-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8">
                {loadingLogs ? (
                  <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
                    <p className="mt-4 text-gray-500 font-medium">載入記錄中...</p>
                  </div>
                ) : anomalyLogs.length === 0 ? (
                  <div className="text-center py-20">
                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                      <FileText className="w-8 h-8 text-gray-300" />
                    </div>
                    <p className="text-gray-500 font-medium">尚無異常處理記錄</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {anomalyLogs.map((log, lIdx) => (
                      <div key={`log-${log.id || lIdx}-${lIdx}`} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm border border-gray-100">
                            <ShieldAlert className="w-5 h-5 text-amber-600" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-gray-900">{log.orderId}</span>
                              <span className="text-xs text-gray-500">{log.orderName}</span>
                            </div>
                            <p className="text-sm text-gray-700 mt-1">
                              <span className="font-bold text-amber-600 mr-2">[{log.anomalyCode || 'ERR'}]</span>
                              {log.anomalyMessage || '無詳細描述 (No description)'}
                            </p>
                            <div className="flex items-center gap-4 mt-2">
                              <span className="text-[10px] flex items-center gap-1 text-gray-400">
                                <UserIcon className="w-3 h-3" /> {log.handledBy}
                              </span>
                              <span className="text-[10px] flex items-center gap-1 text-gray-400">
                                <Clock className="w-3 h-3" /> {log.handledAt?.toDate().toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-[10px] font-bold uppercase tracking-wider">
                          {log.action.replace('_', ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
        {/* Upload History Modal */}
        {showUploadHistoryModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-[40px] w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-center bg-white">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center">
                    <Database className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900">上載紀錄與備份</h2>
                    <p className="text-sm text-gray-400">管理 Excel 備份並進行數據恢復</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all cursor-pointer">
                    <Upload className="w-4 h-4" />
                    {isUploadingExcel ? '上載中...' : '上載 Excel 備份'}
                    <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleUploadExcelBackup} disabled={isUploadingExcel} />
                  </label>
                  <button onClick={() => setShowUploadHistoryModal(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                    <X className="w-6 h-6 text-gray-400" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-8">
                {loadingBackups ? (
                  <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
                    <p className="mt-4 text-gray-500">載入備份中...</p>
                  </div>
                ) : uploadBackups.length === 0 ? (
                  <div className="text-center py-20">
                    <FileSpreadsheet className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                    <p className="text-gray-400">尚無備份記錄</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {uploadBackups.map((backup, bIdx) => (
                      <div key={`backup-${backup.id || bIdx}-${bIdx}`} className="p-5 bg-gray-50 rounded-3xl border border-gray-100 flex items-center justify-between group">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border border-gray-100">
                            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">{backup.fileName}</p>
                            <div className="flex items-center gap-4 mt-1">
                              <span className="text-xs text-gray-400 flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {backup.uploadedAt?.toDate().toLocaleString()}
                              </span>
                              <span className="text-xs text-gray-400 flex items-center gap-1">
                                <UserIcon className="w-3 h-3" /> {backup.uploadedBy}
                              </span>
                              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                                {backup.recordCount} 筆記錄
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a 
                            href={backup.fileUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl hover:bg-gray-50 transition-all"
                            title="下載"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          <button 
                            onClick={() => handleRestoreBackup(backup)}
                            className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                          >
                            恢復數據
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Restore Conflict Resolution Modal */}
        {showRestoreConflictModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-[40px] w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="px-8 py-6 border-b border-red-100 flex justify-between items-center bg-red-50/30">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6 text-red-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900">恢復衝突解決</h2>
                    <p className="text-sm text-red-600/60">Excel 數據與系統現有數據不一致，請手動選擇。</p>
                  </div>
                </div>
                <button onClick={() => setShowRestoreConflictModal(false)} className="p-2 hover:bg-red-100 rounded-full transition-colors">
                  <X className="w-6 h-6 text-red-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 space-y-8">
                {restoreConflicts.map((item, rIdx) => (
                  <div key={`restore-item-${item.id || rIdx}-${rIdx}`} className="bg-gray-50 rounded-[32px] border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 bg-white border-b border-gray-100 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-mono font-bold text-gray-400">#{item.orderId}</span>
                        <span className="text-lg font-serif font-bold text-gray-900">{item.name}</span>
                      </div>
                    </div>
                    <div className="p-6 space-y-4">
                      {item.conflicts.map((c: any, cIdx: number) => (
                        <div key={`restore-conflict-${item.id}-${c.field}-${cIdx}`} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-4 bg-white rounded-2xl border border-gray-100 relative group">
                            <span className="absolute top-3 right-4 text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Excel 數據</span>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">{c.field}</p>
                            <p className="text-sm font-bold text-gray-900">{c.excelValue || '(空)'}</p>
                            <button 
                              onClick={() => resolveRestoreConflict(item.id, c.field, c.excelValue)}
                              className="mt-3 w-full py-2 bg-emerald-50 text-emerald-600 rounded-xl text-xs font-bold hover:bg-emerald-600 hover:text-white transition-all"
                            >
                              採用 Excel
                            </button>
                          </div>
                          <div className="p-4 bg-white rounded-2xl border border-gray-100 relative group">
                            <span className="absolute top-3 right-4 text-[10px] font-bold text-blue-600 uppercase tracking-widest">系統現有</span>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">{c.field}</p>
                            <p className="text-sm font-bold text-gray-900">{c.systemValue || '(空)'}</p>
                            <button 
                              onClick={() => resolveRestoreConflict(item.id, c.field, c.systemValue)}
                              className="mt-3 w-full py-2 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-600 hover:text-white transition-all"
                            >
                              保留系統
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="px-8 py-6 border-t border-gray-100 bg-gray-50 flex justify-end">
                <button 
                  onClick={() => {
                    setShowRestoreConflictModal(false);
                    alert("已完成所有衝突處理。");
                  }}
                  className="px-8 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all"
                >
                  完成處理
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface ConflictCardProps {
  conflict: DataConflict;
  onResolve: (conflict: DataConflict, action: 'use_excel' | 'keep_current' | 'manual_input', manualValue?: string) => Promise<void>;
}

const ConflictCard: React.FC<ConflictCardProps> = ({ conflict, onResolve }) => {
  const [isManual, setIsManual] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [processing, setProcessing] = useState(false);

  const handleAction = async (action: 'use_excel' | 'keep_current' | 'manual_input') => {
    if (action === 'manual_input' && !manualValue) {
      alert("請輸入手動修正的值");
      return;
    }
    setProcessing(true);
    try {
      await onResolve(conflict, action, manualValue);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-red-100 shadow-sm overflow-hidden">
      <div className="p-4 bg-red-50/50 border-b border-red-100 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-red-600 uppercase tracking-widest">訂單編號</span>
            <span className="text-sm font-mono font-bold text-gray-900">{conflict.orderId}</span>
          </div>
          <div className="w-px h-8 bg-red-200" />
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-red-600 uppercase tracking-widest">客戶姓名</span>
            <span className="text-sm font-bold text-gray-700">{conflict.orderName}</span>
          </div>
          <div className="w-px h-8 bg-red-200" />
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-red-600 uppercase tracking-widest">衝突欄位</span>
            <span className="text-sm font-bold text-amber-600">{conflict.field}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {conflict.isManuallyModified && (
            <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-lg text-[10px] font-bold uppercase">
              人手修改過
            </span>
          )}
          <span className="text-[10px] text-gray-400 font-mono">
            {conflict.detectedAt?.toDate().toLocaleString()}
          </span>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center mb-8">
          <div className="space-y-2">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">目前系統值 (Current)</p>
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 text-sm font-medium text-gray-700 min-h-[52px] flex items-center">
              {String(conflict.currentValue || '(空)')}
            </div>
          </div>

          <div className="relative space-y-2">
            <div className="absolute -left-6 top-1/2 -translate-y-1/2 hidden md:block">
              <ArrowRight className="w-4 h-4 text-gray-300" />
            </div>
            <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Excel 建議值 (Suggested)</p>
            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-sm font-bold text-emerald-700 min-h-[52px] flex items-center">
              {String(conflict.excelValue || '(空)')}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => handleAction('use_excel')}
            disabled={processing}
            className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg shadow-emerald-200 disabled:opacity-50"
          >
            <CheckCircle className="w-4 h-4" />
            採用 Excel
          </button>
          <button
            onClick={() => handleAction('keep_current')}
            disabled={processing}
            className="px-6 py-2.5 bg-gray-800 text-white rounded-xl text-xs font-bold hover:bg-gray-900 transition-all flex items-center gap-2 shadow-lg shadow-gray-200 disabled:opacity-50"
          >
            <XCircle className="w-4 h-4" />
            保留系統值
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            {isManual ? (
              <div className="flex items-center gap-2 animate-in slide-in-from-right-4">
                <input
                  type="text"
                  value={manualValue}
                  onChange={(e) => setManualValue(e.target.value)}
                  placeholder="輸入修正值..."
                  className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-[#5A5A40]/20 w-48"
                />
                <button
                  onClick={() => handleAction('manual_input')}
                  disabled={processing}
                  className="p-2 bg-[#5A5A40] text-white rounded-xl hover:bg-[#4A4A30] transition-all disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsManual(false)}
                  className="p-2 bg-gray-100 text-gray-400 rounded-xl hover:bg-gray-200 transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsManual(true)}
                disabled={processing}
                className="px-6 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-50 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                <Edit className="w-4 h-4" />
                手動輸入
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
