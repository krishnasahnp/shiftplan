import React from 'react';
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import type { ReportModel } from './export';
import { formatHM, toDecimalHours } from '@/lib/time';

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: 'Helvetica', color: '#141b2d' },
  header: {
    backgroundColor: '#004aad',
    color: '#ffffff',
    padding: 14,
    borderRadius: 8,
    marginBottom: 14,
  },
  title: { fontSize: 16, fontWeight: 'bold' },
  subtitle: { fontSize: 9, marginTop: 4, opacity: 0.85 },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#eef2f8',
    padding: 6,
    fontWeight: 'bold',
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
  },
  row: {
    flexDirection: 'row',
    padding: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  footer: {
    flexDirection: 'row',
    padding: 8,
    marginTop: 6,
    backgroundColor: '#e6eefa',
    fontWeight: 'bold',
  },
  colDate: { width: '14%' },
  colSite: { width: '20%' },
  colMember: { width: '20%' },
  colTime: { width: '13%' },
  colDur: { width: '11%', textAlign: 'right' },
  colStatus: { width: '11%', textAlign: 'right' },
  colMoney: { width: '11%', textAlign: 'right' },
});

export async function buildPdfReport(model: ReportModel): Promise<Buffer> {
  const totalMins = model.rows.reduce((s, r) => s + r.workedMinutes, 0);
  const totalBillable = model.rows.reduce((s, r) => s + (r.billableAmount ?? 0), 0);

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{model.title}</Text>
          <Text style={styles.subtitle}>
            Period: {model.periodLabel} · Generated {new Date().toLocaleString('en-GB')}
          </Text>
        </View>

        <View style={styles.tableHeader}>
          <Text style={styles.colDate}>Date</Text>
          <Text style={styles.colSite}>Workplace</Text>
          <Text style={styles.colMember}>Member</Text>
          <Text style={styles.colTime}>In - Out</Text>
          <Text style={styles.colDur}>Hours</Text>
          <Text style={styles.colStatus}>Status</Text>
          {model.includeMoney ? <Text style={styles.colMoney}>Amount</Text> : null}
        </View>

        {model.rows.map((r, i) => (
          <View key={i} style={styles.row}>
            <Text style={styles.colDate}>{r.date}</Text>
            <Text style={styles.colSite}>{r.workplaceName}</Text>
            <Text style={styles.colMember}>{r.memberName}</Text>
            <Text style={styles.colTime}>
              {r.checkIn} - {r.checkOut}
            </Text>
            <Text style={styles.colDur}>
              {formatHM(r.workedMinutes)} ({toDecimalHours(r.workedMinutes).toFixed(2)})
            </Text>
            <Text style={styles.colStatus}>{r.status}</Text>
            {model.includeMoney ? (
              <Text style={styles.colMoney}>£{(r.billableAmount ?? r.labourCost ?? 0).toFixed(2)}</Text>
            ) : null}
          </View>
        ))}

        <View style={styles.footer}>
          <Text style={{ width: '67%' }}>Grand Total ({model.rows.length} entries)</Text>
          <Text style={styles.colDur}>
            {formatHM(totalMins)} ({toDecimalHours(totalMins).toFixed(2)}h)
          </Text>
          <Text style={styles.colStatus} />
          {model.includeMoney ? (
            <Text style={styles.colMoney}>£{totalBillable.toFixed(2)}</Text>
          ) : null}
        </View>
      </Page>
    </Document>
  );

  const buf = await renderToBuffer(doc);
  return Buffer.from(buf);
}
