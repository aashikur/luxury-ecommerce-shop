import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import RateLimit from '@/models/RateLimit';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Extracts client IP safely behind Cloudflare / Vercel / Nginx proxies.
 */
export function getClientIp(request: NextRequest): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();

  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();

  return '127.0.0.1';
}

/**
 * Serverless-safe sliding/fixed window rate limiter backed by MongoDB TTL collection.
 * Fails open if DB is temporarily unreachable so legitimate checkout is never blocked.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  try {
    await connectDB();
    const now = new Date();
    const windowExpiresAt = new Date(now.getTime() + windowSeconds * 1000);

    // Clean expired entry if TTL background thread hasn't swept it yet
    await RateLimit.deleteOne({ key, expiresAt: { $lte: now } }).catch(() => {});

    const record = await RateLimit.findOneAndUpdate(
      { key },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: windowExpiresAt },
      },
      { upsert: true, new: true }
    ).lean();

    const count = record?.count ?? 1;
    const expiresAt = record?.expiresAt ? new Date(record.expiresAt) : windowExpiresAt;
    const retryAfterSeconds = Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000));

    return {
      allowed: count <= maxRequests,
      remaining: Math.max(0, maxRequests - count),
      retryAfterSeconds,
    };
  } catch (err) {
    console.warn('Rate limiter fallback (fail-open):', err instanceof Error ? err.message : err);
    return { allowed: true, remaining: maxRequests, retryAfterSeconds: 0 };
  }
}
