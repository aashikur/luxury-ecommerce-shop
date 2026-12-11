import StoreConfig from '@/models/StoreConfig';

export interface SmsResponse {
  success: boolean;
  provider?: string;
  messageId?: string;
  error?: string;
}

/**
 * Domain Service: Handles transactional SMS notifications (Order Confirmed, Shipped, etc.)
 * Supports Greenweb BD and generic sandbox fallback.
 */
export async function sendTransactionalSms(
  phone: string,
  message: string
): Promise<SmsResponse> {
  const config = await StoreConfig.findOne({ isActive: true }).lean();
  const smsCfg = (
    config as { notifications?: { sms?: { greenwebToken?: string } } } | null
  )?.notifications?.sms;

  // 1. Normalize Phone (Ensure it starts with 880 for BD providers)
  const digits = phone.replace(/\D/g, '');
  const normalizedPhone = digits.startsWith('01') ? `88${digits}` : digits;

  // 2. Check for Live Credentials (Greenweb Example)
  const token = (smsCfg?.greenwebToken || process.env.GREENWEB_SMS_TOKEN || '').trim();
  const isLive = token && !token.toLowerCase().includes('mock') && token.length > 10;

  if (isLive) {
    try {
      // Greenweb BD API Integration
      const url = `https://api.greenweb.com.bd/api.php?token=${encodeURIComponent(
        token
      )}&to=${normalizedPhone}&message=${encodeURIComponent(message)}`;

      const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(5000) });
      const result = await response.text();

      if (response.ok && (result.includes('Ok') || result.includes('Success'))) {
        return { success: true, provider: 'GREENWEB', messageId: result };
      }

      return { success: false, provider: 'GREENWEB', error: result || 'SMS Provider Error' };
    } catch (err) {
      console.error('SMS Dispatch Error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Network Error' };
    }
  }

  // 3. Development / Sandbox Fallback
  console.log('--- SMS SANDBOX SIMULATION ---');
  console.log(`TO: ${normalizedPhone}`);
  console.log(`MSG: ${message}`);
  console.log('------------------------------');

  return { success: true, provider: 'SANDBOX' };
}

/**
 * Triggers Order Confirmation SMS
 */
export async function sendOrderConfirmationSms(
  name: string,
  phone: string,
  orderNumber: string,
  total: number
) {
  const message = `Dear ${name}, your order ${orderNumber} for BDT ${total} is confirmed! Thank you for shopping with Aurem.`;
  return sendTransactionalSms(phone, message);
}

/**
 * Triggers Courier Handover SMS with Tracking
 */
export async function sendCourierHandoverSms(
  phone: string,
  orderNumber: string,
  trackingCode: string
) {
  const message = `Great news! Your order ${orderNumber} has been handed over to courier. Track here: https://steadfast.com.bd/t/${trackingCode}`;
  return sendTransactionalSms(phone, message);
}
