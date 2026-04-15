import React, { useState, useMemo } from 'react';
import { Plus, FileText, Package, Truck, Gift, Settings, User as UserIcon, ChevronUp, ChevronDown, Trash2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { createEmptyOrder, InvoiceData } from '../App';
import { OrderDetailsRenderer } from './OrderDetailsRenderer';

interface MultiOrderManagerProps {
  userId: string;
  customerInfo: { name: string; phone: string; countryCode: string; address: string };
  orders: InvoiceData[];
  activeOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
  onUpdateOrder: (orderId: string, field: string, value: any) => void;
  onBulkUpdateOrder: (orderId: string, updates: {[key: string]: any}) => void;
  onAddOrder: (newOrder: InvoiceData) => void;
  onDeleteOrder: (orderId: string) => void;
  isEditable?: boolean;
  giftMappings?: any;
  customFieldMapping?: any;
  showAllFieldsMapping?: boolean;
  csNames?: string[];
  shippingMethods?: string[];
  shippingLocations?: string[];
  shippingMethodMappings?: Record<string, string | null>;
  productUnitMapping?: Record<string, string>;
}

export const MultiOrderManager: React.FC<MultiOrderManagerProps> = ({
  userId,
  customerInfo,
  orders,
  activeOrderId,
  onSelectOrder,
  onUpdateOrder,
  onBulkUpdateOrder,
  onAddOrder,
  onDeleteOrder,
  isEditable = true,
  giftMappings = [],
  customFieldMapping = [],
  showAllFieldsMapping = false,
  csNames = [],
  shippingMethods = [],
  shippingLocations = [],
  shippingMethodMappings = {},
  productUnitMapping = {}
}) => {
  // Sort orders by date descending
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      const dateA = new Date(a.orderDate || 0).getTime();
      const dateB = new Date(b.orderDate || 0).getTime();
      return dateB - dateA;
    });
  }, [orders]);

  const activeOrder = useMemo(() => 
    sortedOrders.find(o => (o.id || o.orderId) === activeOrderId) || sortedOrders[0], 
    [sortedOrders, activeOrderId]
  );

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleAddOrder = () => {
    const newOrder = createEmptyOrder(userId, customerInfo);
    onAddOrder(newOrder);
    // Note: Parent should handle selecting the new order once it's added
  };

  return (
    <div className="flex flex-col h-full bg-[#FBFBFA] rounded-2xl overflow-hidden border border-[#E5E5E0]">
      {/* Order Selector Tabs */}
      <div className="px-6 py-4 bg-white border-b border-[#E5E5E0] flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {sortedOrders.map((order, idx) => {
            const orderId = order.id || order.orderId || '';
            const isActive = orderId === activeOrderId;
            const isConfirming = confirmDeleteId === orderId;

            return (
              <div key={`order-tab-${orderId}-${idx}`} className="flex items-center gap-1">
                <button
                  onClick={() => onSelectOrder(orderId)}
                  className={`px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-[#5A5A40] text-white shadow-md scale-105'
                      : 'bg-[#F5F5F0] text-[#5A5A40] hover:bg-[#E5E5E0]'
                  }`}
                >
                  Order {idx + 1} ({order.orderId})
                </button>
                {isEditable && isActive && (
                  <div className="flex items-center gap-1 ml-1">
                    {isConfirming ? (
                      <div className="flex items-center gap-1 bg-red-50 p-1 rounded-lg border border-red-100 animate-in fade-in zoom-in duration-200">
                        <span className="text-[8px] font-bold text-red-600 uppercase px-1">Confirm?</span>
                        <button
                          onClick={() => {
                            onDeleteOrder(orderId);
                            setConfirmDeleteId(null);
                          }}
                          className="p-1 bg-red-600 text-white rounded-md hover:bg-red-700 transition-all"
                          title="Confirm Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1 bg-gray-200 text-gray-600 rounded-md hover:bg-gray-300 transition-all"
                          title="Cancel"
                        >
                          <Plus className="w-3 h-3 rotate-45" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(orderId)}
                        className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                        title="Delete Order"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {isEditable && (
            <button
              onClick={handleAddOrder}
              className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-all active:scale-95 flex items-center gap-1 text-[10px] font-bold uppercase"
              title="Add New Order"
            >
              <Plus className="w-3 h-3" /> New
            </button>
          )}
        </div>
        <div className="hidden md:block text-[10px] font-bold text-[#5A5A40] opacity-40 uppercase tracking-widest">
          {orders.length} Total Orders
        </div>
      </div>

      {/* Order Content */}
      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeOrderId}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeOrder ? (
              <OrderDetailsRenderer
                record={activeOrder}
                onUpdate={(field, value) => onUpdateOrder(activeOrder.id || activeOrder.orderId || '', field, value)}
                onBulkUpdate={(updates) => onBulkUpdateOrder(activeOrder.id || activeOrder.orderId || '', updates)}
                isEditable={isEditable}
                giftMappings={giftMappings}
                customFieldMapping={customFieldMapping}
                showAllFieldsMapping={showAllFieldsMapping}
                csNames={csNames}
                shippingMethods={shippingMethods}
                shippingLocations={shippingLocations}
                shippingMethodMappings={shippingMethodMappings}
                productUnitMapping={productUnitMapping}
              />
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                <Package className="w-12 h-12 mb-4 opacity-20" />
                <p className="text-sm font-medium">No order selected</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
