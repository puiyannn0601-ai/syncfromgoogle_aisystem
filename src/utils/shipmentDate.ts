
/**
 * Unified getter for the first shipment date across multiple possible field names.
 * Priority: shipDate1 > ShipDate1 > shipdate1 > deliveryDate
 */
export const getFirstShipmentDate = (record: any): string => {
  if (!record) return '';
  // Priority: 1. shipdate1 (canonical) 2. shipDate1 3. ShipDate1 4. deliveryDate
  return record.shipdate1 || record.shipDate1 || record.ShipDate1 || record.deliveryDate || '';
};

/**
 * Unified setter for the first shipment date to ensure all common fields are synchronized.
 * Updates: shipDate1, ShipDate1, shipdate1, deliveryDate
 */
export const applyFirstShipmentDate = (record: any, firstDate: string): any => {
  if (!firstDate) return record;
  return {
    ...record,
    shipDate1: firstDate,
    ShipDate1: firstDate,
    shipdate1: firstDate,
    deliveryDate: firstDate
  };
};
