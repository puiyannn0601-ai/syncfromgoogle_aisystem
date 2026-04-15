import React, { useState, useEffect } from 'react';
import { X, Save, Settings, AlertTriangle, Plus, History, User as UserIcon, Clock, Trash2 } from 'lucide-react';
import { OrderDetailsRenderer } from './OrderDetailsRenderer';
import { InvoiceData } from '../App';
import { RepairConfirmModal } from './RepairConfirmModal';
import { collection, addDoc, serverTimestamp, query, where, onSnapshot, orderBy, limit, deleteDoc, doc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

interface CustomerProfileModalProps {
  isOpen: boolean;
  record: InvoiceData | null;
  onClose: () => void;
  onUpdate: (field: string, value: any) => void;
  onSave: () => Promise<void>;
  isSaving?: boolean;
  onAddNewOrder?: () => Promise<void>;
  onSelectOrder?: (record: InvoiceData) => void;
}

export const CustomerProfileModal: React.FC<CustomerProfileModalProps> = ({
  isOpen,
  record,
  onClose,
  onUpdate,
  onSave,
  isSaving = false,
  onAddNewOrder,
  onSelectOrder
}) => {
  const [repairModalOpen, setRepairModalOpen] = useState(false);
  const [pendingRepairs, setPendingRepairs] = useState<any[]>([]);
  const [isRepairing, setIsRepairing] = useState(false);
  const [customerOrders, setCustomerOrders] = useState<InvoiceData[]>([]);
  const [editLogs, setEditLogs] = useState<any[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  useEffect(() => {
    if (!isOpen || !record?.phone) return;

    const q = query(
      collection(db, 'invoices'),
      where('phone', '==', record.phone),
      orderBy('orderDate', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InvoiceData));
      setCustomerOrders(orders);
    });

    return () => unsubscribe();
  }, [isOpen, record?.phone]);

  useEffect(() => {
    if (!isOpen || !record?.id || !showLogs) return;

    const q = query(
      collection(db, 'order_edit_logs'),
      where('orderId', 'in', [record.orderId, record.id].filter(Boolean)),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setEditLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => unsubscribe();
  }, [isOpen, record?.id, record?.orderId, showLogs]);

  if (!isOpen || !record) return null;

  const isExcelSerial = (val: any) => {
    const num = Number(val);
    return !isNaN(num) && num > 40000 && num < 60000;
  };

  const convertExcelSerialToDate = (serial: number) => {
    if (typeof serial !== 'number' || isNaN(serial) || serial < 40000 || serial > 60000) return String(serial);
    const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
    return date.toISOString().split('T')[0];
  };

  const isManuallyModified = (field: string): boolean => {
    const modifiedAt = record[`${field}_modifiedAt`];
    if (modifiedAt) {
      const modifiedDate = typeof modifiedAt.toDate === 'function' ? modifiedAt.toDate() : new Date(modifiedAt);
      const daysSinceModified = (Date.now() - modifiedDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceModified < 7) return true;
    }
    return false;
  };

  const logRepair = async (field: string, oldValue: any, newValue: any) => {
    try {
      await addDoc(collection(db, 'order_edit_logs'), {
        orderId: record.orderId || record.id,
        field,
        oldValue,
        newValue,
        action: 'REPAIR',
        repairedBy: auth.currentUser?.email || 'unknown',
        repairedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Error logging repair:', err);
    }
  };

  const handleSingleRepair = async (field: string, label: string, value: any) => {
    if (isManuallyModified(field)) {
      const confirm = window.confirm(`此欄位在近期被人手修改過，確定要覆蓋嗎？`);
      if (!confirm) return;
    }

    const newValue = convertExcelSerialToDate(Number(value));
    setPendingRepairs([{ field, label, oldValue: value, newValue }]);
    setRepairModalOpen(true);
  };

  const handleRepairAll = () => {
    const repairs: any[] = [];
    const dateFields = [
      { key: 'orderDate', label: '訂單日期' },
      { key: 'deliveryDate', label: '送貨日期' }
    ];
    
    // Add shipDate1 to shipDate10
    for (let i = 1; i <= 10; i++) {
      dateFields.push({ key: `shipDate${i}`, label: `發貨日期 ${i}` });
    }

    dateFields.forEach(f => {
      const val = record[f.key];
      if (isExcelSerial(val)) {
        repairs.push({ 
          field: f.key, 
          label: f.label, 
          oldValue: val, 
          newValue: convertExcelSerialToDate(Number(val)) 
        });
      }
    });

    if (repairs.length === 0) {
      alert('沒有檢測到需要修復的 Excel 序列號日期。');
      return;
    }

    setPendingRepairs(repairs);
    setRepairModalOpen(true);
  };

  const confirmRepairs = async () => {
    if (!record.id) return;
    setIsRepairing(true);
    try {
      const { doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
      const docRef = doc(db, 'invoices', record.id);
      const updates: any = {};

      for (const repair of pendingRepairs) {
        // Update local state for immediate UI feedback
        onUpdate(repair.field, repair.newValue);
        
        // Prepare Firestore updates
        updates[repair.field] = repair.newValue;
        updates[`${repair.field}_modifiedAt`] = new Date();
        updates[`${repair.field}_modifiedBy`] = auth.currentUser?.email || 'unknown';
        
        await logRepair(repair.field, repair.oldValue, repair.newValue);
      }

      // Update Firestore
      await updateDoc(docRef, {
        ...updates,
        updatedAt: serverTimestamp()
      });

      setRepairModalOpen(false);
      alert(`已成功修復 ${pendingRepairs.length} 個欄位並已儲存到資料庫。`);
    } catch (err) {
      console.error('Repair failed:', err);
      alert('修復過程中發生錯誤。');
    } finally {
      setIsRepairing(false);
    }
  };

  const handleDeleteOrder = async (e: React.MouseEvent, order: InvoiceData) => {
    e.stopPropagation();
    if (!order.id) return;
    
    const confirm = window.confirm(`確定要刪除此訂單 (${order.orderId || '未命名'}) 嗎？此動作無法復原。`);
    if (!confirm) return;

    try {
      // 記錄刪除日誌
      await addDoc(collection(db, 'order_edit_logs'), {
        orderId: order.id,
        deletedOrderId: order.orderId,
        deletedOrderName: order.name,
        operator: auth.currentUser?.email || 'Unknown',
        operatorUid: auth.currentUser?.uid || 'Unknown',
        timestamp: serverTimestamp(),
        action: 'DELETE'
      });

      await deleteDoc(doc(db, 'invoices', order.id));
      
      // 更新本地訂單列表以確保 UI 即時反應
      const newOrders = customerOrders.filter(o => o.id !== order.id);
      setCustomerOrders(newOrders);
      
      // If the deleted order was the currently selected one, select another one or close
      if (record.id === order.id) {
        if (newOrders.length > 0) {
          onSelectOrder?.(newOrders[0]);
        } else {
          onClose();
        }
      }
    } catch (err) {
      console.error('Failed to delete order:', err);
      alert('刪除訂單失敗。');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-[#FBFBFA] rounded-[32px] w-full max-w-6xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl border border-white/20">
        {/* Header */}
        <div className="px-8 py-6 border-b border-[#E5E5E0] bg-white">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-6">
              <div>
                <h2 className="text-2xl font-serif font-bold text-[#1A1A1A]">
                  Customer Profile & Order History
                </h2>
                <p className="text-sm text-[#5A5A40] opacity-60 mt-1">
                  查看及編輯客戶詳細資料與訂單歷史紀錄。
                </p>
              </div>
              {onAddNewOrder && (
                <button
                  onClick={onAddNewOrder}
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#5A5A40] text-white rounded-xl font-bold hover:bg-[#4A4A30] transition-all shadow-md shadow-[#5A5A40]/10 text-sm"
                >
                  <Plus className="w-4 h-4" />
                  + New Order
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setShowLogs(!showLogs)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all text-sm",
                  showLogs ? "bg-blue-50 text-blue-600 border border-blue-200" : "bg-white border border-[#E5E5E0] text-[#5A5A40] hover:bg-[#F5F5F0]"
                )}
              >
                <History className="w-4 h-4" />
                {showLogs ? '隱藏日誌' : '查看日誌'}
              </button>
              <button 
                onClick={handleRepairAll}
                className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-600 border border-amber-200 rounded-xl font-bold hover:bg-amber-100 transition-all text-sm"
              >
                <Settings className="w-4 h-4" />
                修復全部日期
              </button>
              <button 
                onClick={onClose} 
                className="p-3 hover:bg-[#F5F5F0] rounded-2xl transition-all text-[#5A5A40] opacity-40 hover:opacity-100"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* Order Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
            {customerOrders.map((order, oIdx) => (
              <div key={`order-tab-${order.id || oIdx}-${oIdx}`} className="relative group shrink-0">
                <button
                  onClick={() => onSelectOrder?.(order)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 border pr-8",
                    record.id === order.id 
                      ? "bg-[#5A5A40] text-white border-[#5A5A40] shadow-md shadow-[#5A5A40]/20" 
                      : "bg-white text-[#5A5A40] border-[#E5E5E0] hover:bg-[#F5F5F0]"
                  )}
                >
                  <div className={cn(
                    "w-2 h-2 rounded-full",
                    order.status === 'done' ? "bg-emerald-400" : order.status === 'checked' ? "bg-amber-400" : "bg-gray-300"
                  )} />
                  {order.orderId || 'New Order'}
                  <span className="opacity-40 font-normal">({order.orderDate || 'No Date'})</span>
                </button>
                <button
                  onClick={(e) => handleDeleteOrder(e, order)}
                  className={cn(
                    "absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full transition-all",
                    record.id === order.id
                      ? "text-white/40 hover:text-white hover:bg-white/10"
                      : "text-[#5A5A40]/40 hover:text-red-500 hover:bg-red-50"
                  )}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
        
        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8 bg-[#FBFBFA] space-y-8">
          <OrderDetailsRenderer 
            record={record}
            isEditable={true}
            onUpdate={onUpdate}
            onRepair={handleSingleRepair}
          />

          {/* Edit Logs Section */}
          <AnimatePresence>
            {showLogs && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="bg-white border border-[#E5E5E0] rounded-[24px] overflow-hidden shadow-sm"
              >
                <div className="px-6 py-4 border-b border-[#F5F5F0] bg-[#FBFBFA] flex items-center gap-3">
                  <History className="w-5 h-5 text-[#5A5A40]" />
                  <h3 className="font-bold text-[#5A5A40] text-sm uppercase tracking-widest">編輯記錄 Edit History</h3>
                </div>
                <div className="p-6">
                  <div className="space-y-4">
                    {editLogs.length > 0 ? (
                      editLogs.map((log, lIdx) => (
                        <div key={`edit-log-${log.id || lIdx}-${lIdx}`} className="flex gap-4 p-4 bg-[#F5F5F0]/30 rounded-2xl border border-[#E5E5E0]/50">
                          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shrink-0 border border-[#E5E5E0]">
                            <UserIcon className="w-5 h-5 text-[#5A5A40] opacity-40" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-[#1A1A1A]">{log.operator}</span>
                              <span className="text-[10px] text-[#5A5A40] opacity-40 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {log.timestamp?.toDate().toLocaleString()}
                              </span>
                            </div>
                            <p className="text-xs text-[#5A5A40] leading-relaxed">
                              {log.action === 'CREATE' ? (
                                <span className="text-emerald-600 font-bold">建立了新訂單</span>
                              ) : log.action === 'DELETE' ? (
                                <span className="text-red-600 font-bold">刪除了訂單 (ID: {log.deletedOrderId})</span>
                              ) : log.changes ? (
                                <>
                                  修改了 <span className="font-bold text-[#1A1A1A]">{Object.keys(log.changes).join(', ')}</span>
                                  <div className="mt-2 space-y-1">
                                    {Object.entries(log.changes).map(([field, change]: [string, any]) => (
                                      <div key={field} className="flex items-center gap-2 text-[10px]">
                                        <span className="w-20 truncate font-bold text-gray-400">{field}:</span>
                                        <span className="px-1.5 py-0.5 bg-red-50 text-red-600 rounded line-through truncate max-w-[100px]">{String(change.old || '空')}</span>
                                        <span className="text-gray-300">→</span>
                                        <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-600 rounded font-bold truncate max-w-[100px]">{String(change.new || '空')}</span>
                                      </div>
                                    ))}
                                  </div>
                                </>
                              ) : (
                                <span>執行了 {log.action} 操作</span>
                              )}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-gray-400 italic text-sm">暫無編輯記錄</div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        
        {/* Footer */}
        <div className="px-8 py-6 border-t border-[#E5E5E0] flex justify-end gap-4 bg-white">
          <button 
            onClick={onClose}
            className="px-8 py-3 bg-white border border-[#E5E5E0] text-[#5A5A40] rounded-2xl font-bold hover:bg-[#F5F5F0] transition-all"
          >
            取消
          </button>
          <button 
            onClick={onSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-8 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20 disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                儲存中...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                儲存變更
              </>
            )}
          </button>
        </div>
      </div>

      <RepairConfirmModal 
        isOpen={repairModalOpen}
        onClose={() => setRepairModalOpen(false)}
        repairs={pendingRepairs}
        onConfirm={confirmRepairs}
        isProcessing={isRepairing}
      />
    </div>
  );
};
