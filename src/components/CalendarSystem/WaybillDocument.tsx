import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';

// Register a font that supports Chinese characters
Font.register({
  family: 'Noto Sans TC',
  src: 'https://fonts.gstatic.com/s/notosanstc/v35/-n077VOfS_B8HMR26dg_S9at.ttf',
});

const styles = StyleSheet.create({
  page: {
    flexDirection: 'column',
    backgroundColor: '#FFFFFF',
    padding: 20,
    fontFamily: 'Noto Sans TC',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    borderBottomStyle: 'solid',
    paddingBottom: 5,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  orderId: {
    fontSize: 10,
    color: '#666',
  },
  section: {
    marginVertical: 5,
  },
  label: {
    fontSize: 8,
    color: '#666',
    marginBottom: 2,
  },
  value: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  address: {
    fontSize: 10,
    marginTop: 2,
  },
  productList: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#000000',
    borderTopStyle: 'solid',
    paddingTop: 5,
  },
  productItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 9,
    marginBottom: 2,
  },
  specialMarker: {
    marginTop: 10,
    padding: 5,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FEB2B2',
    borderStyle: 'solid',
    borderRadius: 4,
  },
  specialText: {
    fontSize: 9,
    color: '#C53030',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    textAlign: 'center',
    fontSize: 8,
    color: '#999',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    borderTopStyle: 'solid',
    paddingTop: 5,
  },
});

interface WaybillData {
  orderId: string;
  name: string;
  phone: string;
  address: string;
  products: { name: string; qty: string }[];
  isSpecial: boolean;
  shipDate: string;
  waybillNo: string;
}

interface WaybillDocumentProps {
  orders: WaybillData[];
}

export const WaybillDocument: React.FC<WaybillDocumentProps> = ({ orders }) => (
  <Document>
    {orders.map((order, index) => (
      <Page key={`page-${order.orderId}-${index}`} size="A6" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>WAYBILL</Text>
          <View>
            <Text style={styles.orderId}>Order: {order.orderId}</Text>
            <Text style={styles.orderId}>No: {order.waybillNo}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>收件人 / Recipient</Text>
          <Text style={styles.value}>{order.name}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>電話 / Phone</Text>
          <Text style={styles.value}>{order.phone}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>地址 / Address</Text>
          <Text style={styles.address}>{order.address}</Text>
        </View>

        <View style={styles.productList}>
          <Text style={styles.label}>產品清單 / Product List</Text>
          {order.products.map((prod, pIdx) => (
            <View key={`prod-${order.orderId}-${pIdx}`} style={styles.productItem}>
              <Text style={{ flex: 1 }}>{prod.name}</Text>
              <Text style={{ width: 40, textAlign: 'right' }}>x {prod.qty}</Text>
            </View>
          ))}
        </View>

        {order.isSpecial && (
          <View style={styles.specialMarker}>
            <Text style={styles.specialText}>⚠️ 特別款式 / SPECIAL ITEM</Text>
          </View>
        )}

        <View style={styles.footer}>
          <Text>發貨日期: {order.shipDate} | Invoice Master 系統生成</Text>
        </View>
      </Page>
    ))}
  </Document>
);
