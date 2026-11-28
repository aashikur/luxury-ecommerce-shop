import crypto from 'crypto';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

/**
 * Normalizes Bangladeshi mobile numbers to E.164 digits (8801XXXXXXXXX) for Meta/TikTok hashing.
 */
function normalizeBDPhoneForCapi(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
}

export interface CapiOrderPayload {
  orderNumber: string;
  totalAmount: number;
  customer: {
    name: string;
    phone: string;
    email?: string;
    district?: string;
  };
  items: {
    productId?: unknown;
    sku?: string;
    quantity: number;
    unitPrice: number;
  }[];
  attribution?: {
    eventId?: string;
    fbp?: string;
    fbc?: string;
    ttclid?: string;
    clientIp?: string;
    userAgent?: string;
  };
}

export interface TrackingCredentials {
  metaPixelId?: string;
  metaCapiToken?: string;
  metaTestEventCode?: string;
  tiktokPixelId?: string;
  tiktokEventsApiToken?: string;
}

/**
 * Dispatches server-side Purchase event to Meta Conversions API (Graph API v20.0).
 * Uses event_id = orderNumber for deterministic deduplication with browser Meta Pixel.
 */
export async function dispatchMetaPurchaseEvent(
  order: CapiOrderPayload,
  tracking: TrackingCredentials
): Promise<boolean> {
  const pixelId = tracking.metaPixelId?.trim();
  const accessToken = tracking.metaCapiToken?.trim();
  if (!pixelId || !accessToken) return false;

  const eventId = order.attribution?.eventId || order.orderNumber;
  const normalizedPhone = normalizeBDPhoneForCapi(order.customer.phone);
  const nameParts = order.customer.name.trim().split(/\s+/);
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ');

  const userData: Record<string, unknown> = {
    ph: [sha256(normalizedPhone)],
    country: [sha256('bd')],
  };

  if (firstName) userData.fn = [sha256(firstName)];
  if (lastName) userData.ln = [sha256(lastName)];
  if (order.customer.email?.trim()) userData.em = [sha256(order.customer.email)];
  if (order.customer.district?.trim()) userData.ct = [sha256(order.customer.district)];
  if (order.attribution?.fbp) userData.fbp = order.attribution.fbp;
  if (order.attribution?.fbc) userData.fbc = order.attribution.fbc;
  if (order.attribution?.clientIp) userData.client_ip_address = order.attribution.clientIp;
  if (order.attribution?.userAgent) userData.client_user_agent = order.attribution.userAgent;

  const contents = order.items.map((item) => ({
    id: String(item.sku || item.productId || ''),
    quantity: item.quantity,
    item_price: item.unitPrice,
  }));

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: 'website',
        user_data: userData,
        custom_data: {
          currency: 'BDT',
          value: order.totalAmount,
          order_id: order.orderNumber,
          content_type: 'product',
          contents,
          content_ids: contents.map((c) => c.id).filter(Boolean),
          num_items: order.items.reduce((sum, i) => sum + (Number(i.quantity) || 1), 0),
        },
      },
    ],
  };

  if (tracking.metaTestEventCode?.trim()) {
    body.test_event_code = tracking.metaTestEventCode.trim();
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(3000),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn(`Meta CAPI returned ${res.status}:`, errText);
      return false;
    }

    return true;
  } catch (err) {
    console.warn('Meta CAPI dispatch failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Dispatches server-side CompletePayment event to TikTok Events API v1.3.
 */
export async function dispatchTikTokPurchaseEvent(
  order: CapiOrderPayload,
  tracking: TrackingCredentials
): Promise<boolean> {
  const pixelCode = tracking.tiktokPixelId?.trim();
  const accessToken = tracking.tiktokEventsApiToken?.trim();
  if (!pixelCode || !accessToken) return false;

  const eventId = order.attribution?.eventId || order.orderNumber;
  const normalizedPhone = normalizeBDPhoneForCapi(order.customer.phone);

  const payload = {
    pixel_code: pixelCode,
    event: 'CompletePayment',
    event_id: eventId,
    timestamp: new Date().toISOString(),
    context: {
      ip: order.attribution?.clientIp || undefined,
      user_agent: order.attribution?.userAgent || undefined,
      ad: order.attribution?.ttclid ? { callback: order.attribution.ttclid } : undefined,
      user: {
        phone_number: sha256(`+${normalizedPhone}`),
        ...(order.customer.email?.trim() ? { email: sha256(order.customer.email) } : {}),
      },
    },
    properties: {
      currency: 'BDT',
      value: order.totalAmount,
      order_id: order.orderNumber,
      contents: order.items.map((item) => ({
        content_id: String(item.sku || item.productId || ''),
        content_type: 'product',
        quantity: item.quantity,
        price: item.unitPrice,
      })),
    },
  };

  try {
    const res = await fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Access-Token': accessToken,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn(`TikTok Events API returned ${res.status}:`, errText);
      return false;
    }

    return true;
  } catch (err) {
    console.warn('TikTok Events API dispatch failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
