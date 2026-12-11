import { connectDB } from '@/lib/db';
import Order from '@/models/Order';
import StoreConfig from '@/models/StoreConfig';
import { sendCourierHandoverSms } from '@/services/notification.service';
import { updateCustomerDeliveryMetrics } from '@/services/customer.service';
import { revalidatePath } from 'next/cache';

export interface CourierDispatchResult {
  success: boolean;
  consignmentId?: string;
  trackingCode?: string;
  provider?: string;
  status?: string;
  error?: string;
}

/**
 * Domain Service: Dispatches an order to Steadfast Courier API
 * Supports live API dispatch and automatic resilient sandbox fallback.
 */
export async function dispatchOrderToSteadfast(
  orderIdOrNumber: string,
  operator: string = 'ADMIN'
): Promise<CourierDispatchResult> {
  await connectDB();

  const query = orderIdOrNumber.match(/^[0-9a-fA-F]{24}$/)
    ? { _id: orderIdOrNumber }
    : { orderNumber: orderIdOrNumber };

  const order = await Order.findOne(query);
  if (!order) {
    return { success: false, error: 'Order not found' };
  }

  const config = await StoreConfig.findOne({ isActive: true }).lean();
  const apiKey = config?.courier?.steadfast?.apiKey?.trim();
  const secretKey = config?.courier?.steadfast?.secretKey?.trim();
  const baseUrl =
    config?.courier?.steadfast?.baseUrl?.trim() || 'https://portal.steadfast.com.bd/api/v1';

  // COD amount calculation: if order is already paid, COD is 0; otherwise total amount
  const codAmount = order.payment?.status === 'PAID' ? 0 : order.totalAmount || 0;

  // If live credentials are provided and not mock placeholders, attempt live API call
  const isLiveCredentials =
    apiKey &&
    secretKey &&
    !apiKey.toLowerCase().includes('mock') &&
    !apiKey.toLowerCase().includes('test_') &&
    apiKey.length > 5;

  if (isLiveCredentials) {
    try {
      const response = await fetch(`${baseUrl}/create_order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Api-Key': apiKey,
          'Secret-Key': secretKey,
        },
        body: JSON.stringify({
          invoice: order.orderNumber,
          recipient_name: order.customer.name,
          recipient_phone: order.customer.phone,
          recipient_address: order.customer.address,
          cod_amount: codAmount,
          note: order.customer.note || `Order ${order.orderNumber}`,
        }),
      });

      const resData = await response.json();

      if (response.ok && resData.status === 200 && resData.consignment) {
        const consignmentId = String(resData.consignment.consignment_id);
        const trackingCode = resData.consignment.tracking_code || `SF-${consignmentId}`;

        order.courier = {
          provider: 'STEADFAST',
          consignmentId,
          trackingCode,
          status: 'in_review',
          bookedAt: new Date(),
        };
        order.orderStatus = 'SHIPPED';
        order.status = 'SHIPPED';
        order.updatedBy = operator;
        await order.save();

        sendCourierHandoverSms(
          order.customer.phone,
          order.orderNumber,
          trackingCode
        ).catch((err) => console.warn('Courier handover SMS error:', err));

        try {
          revalidatePath('/admin/orders', 'page');
          revalidatePath('/admin', 'page');
        } catch {}

        return {
          success: true,
          consignmentId,
          trackingCode,
          provider: 'STEADFAST',
          status: 'in_review',
        };
      } else {
        const errorMsg = resData.message || resData.errors || 'Steadfast API error';
        order.courier = {
          provider: 'STEADFAST',
          bookingError: typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg),
        };
        await order.save();
        return {
          success: false,
          error: typeof errorMsg === 'string' ? errorMsg : 'Steadfast booking failed',
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error connecting to Steadfast';
      return { success: false, error: msg };
    }
  }

  // Development / Sandbox Fallback Mode
  const mockConsignmentId = `SF-${Math.floor(100000 + Math.random() * 900000)}`;
  const mockTrackingCode = `TRK-${Date.now().toString().slice(-8)}`;

  order.courier = {
    provider: 'STEADFAST',
    consignmentId: mockConsignmentId,
    trackingCode: mockTrackingCode,
    status: 'in_review',
    bookedAt: new Date(),
  };
  order.orderStatus = 'SHIPPED';
  order.status = 'SHIPPED';
  order.updatedBy = operator;
  await order.save();

  sendCourierHandoverSms(
    order.customer.phone,
    order.orderNumber,
    mockTrackingCode
  ).catch((err) => console.warn('Courier handover SMS error:', err));

  try {
    revalidatePath('/admin/orders', 'page');
    revalidatePath('/admin', 'page');
  } catch {}

  return {
    success: true,
    consignmentId: mockConsignmentId,
    trackingCode: mockTrackingCode,
    provider: 'STEADFAST (Sandbox)',
    status: 'in_review',
  };
}

export interface SteadfastWebhookPayload {
  consignment_id?: string | number;
  invoice?: string;
  status?: string;
  tracking_message?: string;
  updated_at?: string;
}

/**
 * Processes real-time Steadfast delivery callbacks and updates Order & Customer metrics.
 */
export async function processSteadfastWebhook(payload: SteadfastWebhookPayload): Promise<{
  success: boolean;
  matched: boolean;
  orderNumber?: string;
  newStatus?: string;
}> {
  await connectDB();

  const consignmentId = payload.consignment_id ? String(payload.consignment_id).trim() : '';
  const invoice = payload.invoice ? String(payload.invoice).trim() : '';

  if (!consignmentId && !invoice) {
    return { success: false, matched: false };
  }

  const orConditions: Record<string, string>[] = [];
  if (consignmentId) orConditions.push({ 'courier.consignmentId': consignmentId });
  if (invoice) orConditions.push({ orderNumber: invoice });

  const order = await Order.findOne({ $or: orConditions });
  if (!order) {
    return { success: true, matched: false };
  }

  const sfStatus = String(payload.status || '').toLowerCase().trim();
  let mappedStatus = order.orderStatus;

  if (sfStatus === 'delivered' || sfStatus === 'partial_delivered') {
    mappedStatus = 'DELIVERED';
  } else if (sfStatus === 'cancelled' || sfStatus === 'returned') {
    mappedStatus = 'RETURNED';
  } else if (sfStatus === 'in_review' || sfStatus === 'pending' || sfStatus === 'hold') {
    mappedStatus = 'SHIPPED';
  }

  const prevStatus = order.orderStatus;
  if (order.courier) {
    order.courier.status = sfStatus || order.courier.status;
  } else {
    order.courier = { provider: 'STEADFAST', consignmentId, status: sfStatus };
  }

  if (mappedStatus === 'DELIVERED') {
    order.courier.deliveredAt = new Date();
  } else if (mappedStatus === 'RETURNED') {
    order.courier.returnedAt = new Date();
  }

  order.orderStatus = mappedStatus;
  order.status = mappedStatus;
  order.updatedBy = 'STEADFAST_WEBHOOK';
  await order.save();

  if (prevStatus !== mappedStatus && (mappedStatus === 'DELIVERED' || mappedStatus === 'RETURNED')) {
    await updateCustomerDeliveryMetrics(order.customer.phone, mappedStatus).catch(() => {});
  }

  try {
    revalidatePath('/admin/orders', 'page');
    revalidatePath('/admin', 'page');
  } catch {}

  return {
    success: true,
    matched: true,
    orderNumber: order.orderNumber,
    newStatus: mappedStatus,
  };
}
