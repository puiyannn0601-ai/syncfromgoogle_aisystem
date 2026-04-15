import React from 'react';
import { 
  Printer, 
  FileText, 
  Settings, 
  Layout,
  Save,
  RefreshCcw
} from 'lucide-react';
import { WaybillTemplateEditor } from '../components/CalendarSystem/WaybillTemplateEditor';

export default function Waybill() {
  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">運單模板 Waybill Template</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">自定義並預覽運單打印格式。</p>
        </div>
      </header>

      <div className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm overflow-hidden">
        <div className="p-8">
          <WaybillTemplateEditor />
        </div>
      </div>
    </div>
  );
}
