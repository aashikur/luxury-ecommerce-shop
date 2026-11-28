import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { apiError } from '@/lib/api-response';

export type StaffRole = 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR';

export interface AuthGuardSuccess {
  authorized: true;
  userId: string;
  role: string;
  email: string;
}

export interface AuthGuardFailure {
  authorized: false;
  response: NextResponse;
}

export type AuthGuardResult = AuthGuardSuccess | AuthGuardFailure;

/**
 * Enforces Better Auth session and RBAC role check on API routes.
 * Always enforced in production; in development, enforced when ENABLE_AUTH_GUARD='true' or strict=true.
 */
export async function requireAdminSession(
  request: NextRequest,
  allowedRoles: StaffRole[] = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'],
  options: { strict?: boolean } = {}
): Promise<AuthGuardResult> {
  const isEnforced =
    process.env.NODE_ENV === 'production' ||
    process.env.ENABLE_AUTH_GUARD === 'true' ||
    options.strict === true;

  if (!isEnforced) {
    return {
      authorized: true,
      userId: 'DEV_ADMIN',
      role: 'SUPER_ADMIN',
      email: 'dev@localhost',
    };
  }

  try {
    const session = await auth.api.getSession({
      headers: request.headers,
    });

    if (!session?.user) {
      return {
        authorized: false,
        response: apiError('Authentication required', 'UNAUTHORIZED', 401),
      };
    }

    const userRole = String((session.user as { role?: string }).role || 'USER').toUpperCase();
    if (!allowedRoles.includes(userRole as StaffRole)) {
      return {
        authorized: false,
        response: apiError('Insufficient permissions for this action', 'FORBIDDEN', 403),
      };
    }

    return {
      authorized: true,
      userId: session.user.id,
      role: userRole,
      email: session.user.email,
    };
  } catch (err) {
    console.error('Auth guard verification error:', err);
    return {
      authorized: false,
      response: apiError('Authentication verification failed', 'UNAUTHORIZED', 401),
    };
  }
}
