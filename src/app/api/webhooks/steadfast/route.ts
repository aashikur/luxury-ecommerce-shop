import { NextRequest } from 'next/server';
import { apiSuccess, apiError } from '@/lib/api-response';
import { processSteadfastWebhook } from '@/services/courier.service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/webhooks/steadfast
 * Real-time courier delivery/return callback receiver
 */
export async function POST(request: NextRequest) {
  try {
    const expectedSecret = process.env.STEADFAST_WEBHOOK_SECRET;
    if (expectedSecret) {
      const authHeader = request.headers.get('authorization') || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (token !== expectedSecret) {
        return apiError('Invalid webhook authorization', 'UNAUTHORIZED', 401);
      }
    }

    const body = await request.json();
    const result = await processSteadfastWebhook({
      consignment_id: body.consignment_id,
      invoice: body.invoice,
      status: body.status,
      tracking_message: body.tracking_message,
      updated_at: body.updated_at,
    });

    if (!result.success) {
      return apiError('consignment_id or invoice is required', 'VALIDATION_ERROR', 400);
    }

    return apiSuccess(result, {
      message: result.matched
        ? `Order ${result.orderNumber} updated to ${result.newStatus}`
        : 'Webhook received; no matching order found',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Steadfast webhook processing failed';
    return apiError(message, 'INTERNAL_ERROR', 500);
  }
}
