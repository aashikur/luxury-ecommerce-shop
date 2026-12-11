import { NextRequest } from 'next/server';
import { apiSuccess, apiError } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createOrderLead, normalizeBDPhone } from '@/services/order.service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/orders/lead: Silent abandoned cart lead capture on phone blur
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`lead:ip:${ip}`, 15, 900);
    if (!rl.allowed) {
      const res = apiError('Too many requests', 'RATE_LIMITED', 429);
      res.headers.set('Retry-After', String(rl.retryAfterSeconds));
      return res;
    }

    const body = await request.json();

    if (!body.phone) {
      return apiError('Phone number is required for lead capture', 'VALIDATION_ERROR', 400);
    }

    // Phone-based rate limiting to prevent lead spamming
    const normalizedPhone = normalizeBDPhone(String(body.phone));
    if (normalizedPhone) {
      const phoneRl = await checkRateLimit(`lead:phone:${normalizedPhone}`, 5, 3600);
      if (!phoneRl.allowed) {
        return apiError('Too many attempts for this number.', 'RATE_LIMITED', 429);
      }
    }

    const result = await createOrderLead({
      name: body.name,
      phone: body.phone,
      address: body.address,
      deliveryZone: body.deliveryZone,
      cartItems: body.cartItems,
    });

    if (!result.success) {
      return apiError('Invalid phone number format', 'VALIDATION_ERROR', 400);
    }

    return apiSuccess({ leadId: result.leadId }, { message: 'Lead captured successfully' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to capture lead';
    return apiError(message, 'INTERNAL_ERROR', 500);
  }
}
