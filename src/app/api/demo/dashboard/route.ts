import { NextResponse } from 'next/server';
import { store } from '@/lib/db/store';

export async function GET() {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Demo data is available only in development.' }, { status: 404 });
  }

  const inspections = store.getInspections();
  const orders = store.getOrders();
  const deliveries = store.getDeliveries();
  const alerts = store.getAlerts();
  const accepted = inspections.filter((entry) => entry.decision === 'APPROVED').length;
  const review = inspections.filter((entry) => entry.decision === 'REVIEW').length;
  const rejected = inspections.filter((entry) => entry.decision === 'REJECTED').length;
  const total = inspections.length;
  const averageScore = total ? Math.round(inspections.reduce((sum, entry) => sum + entry.overallScore, 0) / total) : 0;

  return NextResponse.json({
    metrics: {
      total_inspections: total,
      fresh_count: accepted,
      review_count: review,
      rejected_count: rejected,
      fresh_rate: total ? Math.round((accepted / total) * 100) : 0,
      reject_rate: total ? Math.round((rejected / total) * 100) : 0,
      average_quality_score: averageScore,
      total_orders: orders.length,
      packing_completed: store.getPackingRecords().filter((record) => record.status === 'PACKED').length,
      ready_for_dispatch: orders.filter((order) => order.status === 'READY').length,
      in_transit: deliveries.filter((delivery) => delivery.status === 'IN_TRANSIT').length,
      delivered: deliveries.filter((delivery) => delivery.status === 'DELIVERED').length,
      delayed: deliveries.filter((delivery) => delivery.riskLevel === 'HIGH').length,
      temperature_alerts: alerts.filter((alert) => alert.type === 'TEMPERATURE' && !alert.isRead).length,
      transit_alerts: alerts.filter((alert) => ['VIBRATION', 'DELIVERY', 'DELAY'].includes(alert.type) && !alert.isRead).length,
    },
    inspections: inspections.slice(0, 10).map((entry) => ({
      inspectionId: entry.id,
      product: entry.productName,
      inspectionType: 'single' as const,
      imageUrl: entry.imageUrl,
      condition: entry.decision === 'APPROVED' ? 'Fresh' as const : entry.decision === 'REJECTED' ? 'Rejected' as const : 'Needs Review' as const,
      confidence: 0,
      qualityScore: entry.overallScore,
      grade: entry.overallScore >= 85 ? 'A' : entry.overallScore >= 70 ? 'B' : 'C',
      defects: entry.defects.map((defect) => `${defect.type}: ${defect.locationDescription}`),
      decision: entry.decision === 'APPROVED' ? 'ACCEPT' as const : entry.decision === 'REJECTED' ? 'REJECT' as const : 'REVIEW' as const,
      timestamp: entry.inspectedAt,
      employeeId: entry.inspectorId,
      warehouseId: 'WH-MTH-001',
    })),
  });
}
