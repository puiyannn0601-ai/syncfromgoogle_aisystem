import React from 'react';
import { SmartCalendar as CalendarComponent } from '../components/CalendarSystem/Calendar';
import { motion } from 'motion/react';

interface SmartCalendarPageProps {
  records: any[];
  user: any;
  profileMapping: any;
  onSelectOrder?: (id: string, data?: any) => void;
}

export default function SmartCalendarPage({ records, user, profileMapping, onSelectOrder }: SmartCalendarPageProps) {
  return (
    <div className="p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">智能日曆 Smart Calendar</h1>
        <p className="text-sm text-[#5A5A40] opacity-60 mt-1">即時同步上載數據，輕鬆管理發貨時程。</p>
      </header>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm"
      >
        <div className="p-4">
          <CalendarComponent 
            uid={user?.uid || ''} 
            role={user?.role} 
            onSelectOrder={onSelectOrder}
          />
        </div>
      </motion.div>
    </div>
  );
}
