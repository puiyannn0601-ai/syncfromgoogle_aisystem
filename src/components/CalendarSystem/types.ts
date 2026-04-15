import { Timestamp } from 'firebase/firestore';

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay: boolean;
  extendedProps: {
    orderId: string;
    name: string;
    phone: string;
    address: string;
    type: 'shipment' | 'gift' | 'special';
    index?: number;
    giftName?: string;
    status?: string;
    packedStatus?: boolean;
    originalData: any;
  };
  backgroundColor?: string;
  borderColor?: string;
  textColor?: string;
}

export interface CalendarSettings {
  id?: string;
  uid: string;
  displayFields: {
    shipments: boolean[]; // [shipDate1, shipDate2, ...]
    gifts: boolean[]; // [giftDeliveryStatus1, giftDeliveryStatus2, ...]
    specialProduct: boolean;
  };
  groupingRules: {
    groupByShipment: boolean;
    groupBySpecial: boolean;
    groupByGift: boolean;
  };
  colors: {
    shipment: string;
    gift: string;
    special: string;
  };
  updatedAt: Timestamp;
}
