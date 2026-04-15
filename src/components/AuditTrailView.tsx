import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, deleteDoc, doc, limit, where, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { History, Trash2, Search } from 'lucide-react';
import { cn } from '../lib/utils';

interface AuditLog {
  id: string;
  timestamp: any;
  operator: string;
  action: string;
  targetId: string;
  details?: string;
  changes?: any;
}

interface AuditTrailViewProps {
  userProfile: any;
}

export const AuditTrailView: React.FC<AuditTrailViewProps> = ({ userProfile }) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'audit_trail'), orderBy('timestamp', 'desc'), limit(100));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AuditLog));
      setLogs(fetchedLogs);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleDeleteLog = async (id: string) => {
    if (userProfile?.role !== 'admin') return;
    if (!window.confirm('Are you sure you want to delete this log?')) return;
    try {
      await deleteDoc(doc(db, 'audit_trail', id));
    } catch (error) {
      console.error("Error deleting log:", error);
    }
  };

  const cleanupAuditLogs = async () => {
    if (userProfile?.role !== 'admin') return;
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    
    const q = query(collection(db, 'audit_trail'), where('timestamp', '<', ninetyDaysAgo));
    const snapshot = await getDocs(q);
    if (snapshot.empty) return;

    const batch = writeBatch(db);
    snapshot.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    console.log(`Cleaned up ${snapshot.size} old audit logs.`);
  };

  useEffect(() => {
    cleanupAuditLogs();
  }, []);

  const filteredLogs = logs.filter(log => 
    log.operator.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.targetId.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.action.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0] min-h-[600px] flex flex-col">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-serif flex items-center gap-3">
            <History className="w-6 h-6 text-[#5A5A40]" />
            📜 審計追蹤 (Audit Trail)
          </h2>
          <p className="text-xs text-[#5A5A40] opacity-50 uppercase tracking-widest font-bold">System Activity & Security Logs</p>
        </div>
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search logs..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[#F5F5F0] border-none rounded-xl text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-white z-10">
            <tr className="border-b border-gray-100">
              <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Time</th>
              <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Operator</th>
              <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Action</th>
              <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Target</th>
              <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Details</th>
              {userProfile?.role === 'admin' && <th className="p-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr><td colSpan={6} className="p-10 text-center text-gray-400">Loading logs...</td></tr>
            ) : filteredLogs.length === 0 ? (
              <tr><td colSpan={6} className="p-10 text-center text-gray-400">No logs found.</td></tr>
            ) : (
              filteredLogs.map(log => (
                <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                  <td className="p-4 text-xs text-gray-500 whitespace-nowrap">
                    {log.timestamp?.toDate().toLocaleString()}
                  </td>
                  <td className="p-4 text-xs font-medium text-gray-700">{log.operator}</td>
                  <td className="p-4">
                    <span className={cn(
                      "px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                      log.action === 'CREATE' ? "bg-emerald-100 text-emerald-700" :
                      log.action === 'UPDATE' ? "bg-blue-100 text-blue-700" :
                      log.action === 'DELETE' ? "bg-red-100 text-red-700" :
                      "bg-amber-100 text-amber-700"
                    )}>
                      {log.action}
                    </span>
                  </td>
                  <td className="p-4 text-xs text-gray-500 font-mono">{log.targetId}</td>
                  <td className="p-4 text-xs text-gray-500">
                    {log.details || (log.changes ? JSON.stringify(log.changes) : '-')}
                  </td>
                  {userProfile?.role === 'admin' && (
                    <td className="p-4 text-right">
                      <button 
                        onClick={() => handleDeleteLog(log.id)}
                        className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
