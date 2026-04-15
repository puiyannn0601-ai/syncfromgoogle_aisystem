import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, limit, onSnapshot, doc, updateDoc, deleteDoc, serverTimestamp, addDoc, where } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { motion, AnimatePresence } from 'motion/react';
import { StickyNote, Pencil, Trash2, CheckCircle2, History, Save, X, Plus, User as UserIcon, Undo2 } from 'lucide-react';
import { cn } from '../lib/utils';

export const MemoArea = () => {
  const [memos, setMemos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newMemoText, setNewMemoText] = useState('');
  const [newMemoCS, setNewMemoCS] = useState('');
  const [historyDate, setHistoryDate] = useState(new Date().toISOString().split('T')[0]);

  const CS_NAMES = ["Helen", "Myrna", "Tammy", "Issac", "Jenny", "Marcus"];

  useEffect(() => {
    // Fetch all recent memos to filter them in-memory for active/history
    const q = query(
      collection(db, 'memos'), 
      orderBy('createdAt', 'desc'), 
      limit(100)
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMemos(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, (error) => {
      console.error('Error fetching memos:', error);
      setLoading(false);
    });
    
    return () => unsubscribe();
  }, []);

  const { activeMemos, historyMemos } = React.useMemo(() => {
    const today = new Date().toDateString();
    
    const active = memos.filter(m => {
      if (m.status === 'pending') return true;
      // If done, only keep it in active if it was completed today
      if (m.status === 'done') {
        const completedDate = m.completedAt?.toDate?.()?.toDateString() || 
                             (m.doneAt?.toDate?.()?.toDateString()); // Fallback for old data
        return completedDate === today;
      }
      return false;
    });

    const history = memos.filter(m => {
      if (m.status === 'done') {
        const completedDate = m.completedAt?.toDate?.()?.toDateString() || 
                             (m.doneAt?.toDate?.()?.toDateString());
        return completedDate !== today;
      }
      return false;
    });

    return { activeMemos: active, historyMemos: history };
  }, [memos]);

  const filteredHistory = useMemo(() => {
    if (!historyDate) return historyMemos;
    return historyMemos.filter(m => {
      const completedDate = m.completedAt?.toDate?.()?.toISOString().split('T')[0] || 
                           (m.doneAt?.toDate?.()?.toISOString().split('T')[0]);
      return completedDate === historyDate;
    });
  }, [historyMemos, historyDate]);

  const handleEdit = (memo: any) => {
    setEditingId(memo.id);
    setEditText(memo.text);
  };

  const handleSave = async (id: string) => {
    try {
      await updateDoc(doc(db, 'memos', id), {
        text: editText,
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.email
      });
      setEditingId(null);
    } catch (error) {
      console.error('Error updating memo:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('確定要刪除此備忘錄嗎？')) return;
    try {
      await deleteDoc(doc(db, 'memos', id));
    } catch (error) {
      console.error('Error deleting memo:', error);
    }
  };

  const handleDone = async (id: string) => {
    try {
      await updateDoc(doc(db, 'memos', id), {
        status: 'done',
        completedAt: serverTimestamp(),
        completedBy: auth.currentUser?.email,
        // Keep doneAt/doneBy for backward compatibility if needed, but prefer completedAt
        doneAt: serverTimestamp(),
        doneBy: auth.currentUser?.email
      });
    } catch (error) {
      console.error('Error completing memo:', error);
    }
  };

  const handleUndone = async (id: string) => {
    try {
      await updateDoc(doc(db, 'memos', id), {
        status: 'pending',
        completedAt: null,
        completedBy: null,
        doneAt: null,
        doneBy: null,
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.email
      });
    } catch (error) {
      console.error('Error undoing memo:', error);
    }
  };

  const handleCreate = async () => {
    if (!newMemoText.trim()) {
      alert('請輸入備註內容');
      return;
    }
    try {
      await addDoc(collection(db, 'memos'), {
        text: newMemoText,
        csName: newMemoCS,
        status: 'pending',
        createdAt: serverTimestamp(),
        createdBy: auth.currentUser?.email,
        updatedAt: serverTimestamp()
      });
      setNewMemoText('');
      setNewMemoCS('');
      setShowCreateModal(false);
    } catch (error) {
      console.error('Error creating memo:', error);
      alert('新增失敗');
    }
  };

  if (loading && memos.length === 0) return null;

  return (
    <div className="space-y-6 mb-8">
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-amber-50 border border-amber-200 rounded-[32px] p-6 shadow-sm"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
              <StickyNote className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-amber-900 text-lg">📝 Memo Area</h3>
              <p className="text-xs text-amber-700 opacity-70">最近的客服備忘錄與提醒</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700 transition-all shadow-md shadow-amber-600/20"
            >
              <Plus className="w-4 h-4" />
              Create New Memo
            </button>
            <button 
              onClick={() => setShowHistory(!showHistory)}
              className="flex items-center gap-2 px-4 py-2 bg-white/50 hover:bg-white border border-amber-200 rounded-xl text-xs font-bold text-amber-700 transition-all"
            >
              <History className="w-4 h-4" />
              {showHistory ? '隱藏歷史' : '查看歷史'}
            </button>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {activeMemos.length > 0 ? (
            activeMemos.map((memo, idx) => (
              <motion.div 
                key={memo.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05 }}
                className={cn(
                  "bg-white/60 backdrop-blur-sm border p-4 rounded-2xl text-sm flex flex-col gap-3 group transition-all",
                  memo.status === 'done' ? "bg-gray-50/50 border-gray-200 opacity-80" : "border-amber-100 text-amber-800"
                )}
              >
                <div className="flex items-start gap-2">
                  <span className={cn(
                    "mt-1.5 w-1.5 h-1.5 rounded-full shrink-0",
                    memo.status === 'done' ? "bg-gray-300" : "bg-amber-400"
                  )} />
                  <div className="flex-1">
                    {editingId === memo.id ? (
                      <div className="space-y-2">
                        <textarea 
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="w-full p-2 bg-white border border-amber-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 min-h-[60px]"
                        />
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => handleSave(memo.id)}
                            className="flex items-center gap-1 px-2 py-1 bg-amber-600 text-white rounded-md text-[10px] font-bold"
                          >
                            <Save className="w-3 h-3" /> 儲存
                          </button>
                          <button 
                            onClick={() => setEditingId(null)}
                            className="flex items-center gap-1 px-2 py-1 bg-gray-200 text-gray-600 rounded-md text-[10px] font-bold"
                          >
                            <X className="w-3 h-3" /> 取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className={cn(
                        "font-medium leading-relaxed",
                        memo.status === 'done' ? "line-through text-gray-400" : ""
                      )}>
                        {memo.text}
                      </p>
                    )}
                    
                    <div className="flex items-center justify-between mt-1">
                      {memo.csName && (
                        <p className={cn(
                          "text-[10px] font-bold uppercase tracking-wider",
                          memo.status === 'done' ? "text-gray-400" : "opacity-60"
                        )}>
                          BY {memo.csName}
                        </p>
                      )}
                      
                      {memo.status === 'done' && (
                        <span className="text-[9px] text-green-600 bg-green-50 px-1.5 py-0.5 rounded flex items-center gap-1 font-bold">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          已完成 {memo.completedAt?.toDate?.()?.toLocaleDateString() || memo.doneAt?.toDate?.()?.toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {editingId !== memo.id && memo.status !== 'done' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-100 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => handleEdit(memo)}
                      className="p-1.5 hover:bg-amber-100 rounded-lg text-amber-600 transition-colors"
                      title="編輯"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => handleDone(memo.id)}
                      className="p-1.5 hover:bg-emerald-100 rounded-lg text-emerald-600 transition-colors"
                      title="完成"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => handleDelete(memo.id)}
                      className="p-1.5 hover:bg-red-100 rounded-lg text-red-600 transition-colors"
                      title="刪除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                
                {memo.status === 'done' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => handleUndone(memo.id)}
                      className="p-1.5 hover:bg-amber-50 rounded-lg text-amber-600 transition-colors"
                      title="恢復為未完成"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => handleDelete(memo.id)}
                      className="p-1.5 hover:bg-red-50 rounded-lg text-red-400 transition-colors"
                      title="刪除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </motion.div>
            ))
          ) : (
            <div className="col-span-full py-4 text-center text-amber-600/50 italic text-sm">
              目前沒有備忘錄
            </div>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] w-full max-w-md overflow-hidden shadow-2xl"
            >
              <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-center bg-white">
                <h3 className="text-xl font-serif font-bold text-gray-900">新增備忘錄</h3>
                <button onClick={() => setShowCreateModal(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-5 h-5 text-gray-400" />
                </button>
              </div>
              <div className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400">備註內容</label>
                  <textarea 
                    value={newMemoText}
                    onChange={(e) => setNewMemoText(e.target.value)}
                    placeholder="輸入備忘錄內容..."
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 min-h-[120px]"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400">指派 CS</label>
                  <div className="relative">
                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <select 
                      value={newMemoCS}
                      onChange={(e) => setNewMemoCS(e.target.value)}
                      className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 appearance-none"
                    >
                      <option value="">選擇 CS (可選)</option>
                      {CS_NAMES.map((name, idx) => (
                        <option key={`${name}-${idx}`} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="px-8 py-6 bg-gray-50 flex justify-end gap-3">
                <button 
                  onClick={() => setShowCreateModal(false)}
                  className="px-6 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-100 transition-all"
                >
                  取消
                </button>
                <button 
                  onClick={handleCreate}
                  className="px-6 py-2.5 bg-amber-600 text-white rounded-xl text-sm font-bold hover:bg-amber-700 transition-all shadow-lg shadow-amber-600/20"
                >
                  確認新增
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {showHistory && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-gray-50 border border-gray-200 rounded-[32px] p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <History className="w-5 h-5 text-gray-400" />
                  <h3 className="font-serif font-bold text-gray-700 text-lg">歷史記錄 History</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase">按日期篩選:</span>
                  <input 
                    type="date"
                    value={historyDate}
                    onChange={(e) => setHistoryDate(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredHistory.map((memo) => (
                  <div key={memo.id} className="bg-white border border-gray-100 p-4 rounded-2xl text-sm text-gray-500 shadow-sm group relative">
                    <p className="line-through opacity-60 leading-relaxed">{memo.text}</p>
                    <div className="mt-3 pt-3 border-t border-gray-50 flex flex-col gap-1">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> DONE BY {memo.completedBy || memo.doneBy || 'Unknown'}
                      </p>
                      <p className="text-[9px] text-gray-400">
                        {memo.completedAt?.toDate?.()?.toLocaleString() || memo.doneAt?.toDate?.()?.toLocaleString()}
                      </p>
                    </div>
                    
                    <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => handleUndone(memo.id)}
                        className="p-1.5 bg-white shadow-sm border border-gray-100 hover:bg-amber-50 rounded-lg text-amber-600 transition-colors"
                        title="恢復為未完成"
                      >
                        <Undo2 className="w-3 h-3" />
                      </button>
                      <button 
                        onClick={() => handleDelete(memo.id)}
                        className="p-1.5 bg-white shadow-sm border border-gray-100 hover:bg-red-50 rounded-lg text-red-400 transition-colors"
                        title="刪除"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
                {filteredHistory.length === 0 && (
                  <p className="col-span-full text-center py-8 text-gray-400 text-xs italic">
                    {historyDate ? `在 ${historyDate} 沒有已完成的備忘錄` : '暫無歷史記錄'}
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
