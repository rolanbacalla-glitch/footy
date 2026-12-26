import PocketBase, { BaseAuthStore } from 'pocketbase';

const DEFAULT_POCKETBASE_URL = 'https://pb.rolanbacalla.online';
const DEFAULT_HEALTH_TIMEOUT_MS = 2500;

let browserClient = null;

/**
 * Resolve the PocketBase base URL from environment variables or fallback.
 * @param {string} [overrideUrl]
 * @returns {string}
 */
export function getPocketBaseUrl(overrideUrl) {
  if (overrideUrl) return overrideUrl;
  return (
    process.env.NEXT_PUBLIC_POCKETBASE_URL ||
    process.env.POCKETBASE_URL ||
    DEFAULT_POCKETBASE_URL
  );
}

/**
 * Create a new PocketBase client instance with auto-cancellation disabled
 * and an in-memory authStore so tokens never persist to localStorage.
 * @param {string} [url]
 * @returns {PocketBase}
 */
export function createPocketBase(url) {
  const pb = new PocketBase(getPocketBaseUrl(url), new BaseAuthStore());
  pb.autoCancellation(false);
  return pb;
}

/**
 * Return a singleton PocketBase client for browser usage (in-memory AuthStore only).
 * On the server, returns a fresh instance to avoid cross-request state leaks.
 * @param {string} [url]
 * @returns {PocketBase}
 */
export function getBrowserPocketBase(url) {
  if (typeof window === 'undefined') {
    return createPocketBase(url);
  }
  if (!browserClient || (url && browserClient.baseURL !== url)) {
    browserClient = createPocketBase(url);
  }
  return browserClient;
}

/**
 * Create a request-scoped PocketBase instance hydrated from a Cookie header.
 * @param {string} [cookieHeader]
 * @param {string} [url]
 * @returns {PocketBase}
 */
export function createServerPocketBase(cookieHeader = '', url) {
  const pb = createPocketBase(url);
  if (cookieHeader) {
    pb.authStore.loadFromCookie(cookieHeader);
  }
  return pb;
}

/**
 * Detect whether the incoming request arrived over HTTPS.
 * @param {Request | null} [request]
 * @returns {boolean}
 */
export function isHttpsRequest(request = null) {
  if (!request) {
    return process.env.NODE_ENV === 'production';
  }
  const forwardedProto = (request.headers?.get('x-forwarded-proto') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto) return forwardedProto === 'https';

  const origin = request.headers?.get('origin') || '';
  if (origin.startsWith('https://')) return true;
  if (origin.startsWith('http://')) return false;

  if (request.url?.startsWith('https://')) return true;
  if (request.url?.startsWith('http://')) return false;

  return process.env.NODE_ENV === 'production';
}

/**
 * Export the current authStore state as a Set-Cookie header string.
 * Emits HttpOnly; Secure; SameSite=None; Partitioned when served over HTTPS.
 * @param {PocketBase} pb
 * @param {Request | null} [request]
 * @param {object} [options]
 * @returns {string}
 */
export function exportAuthCookie(pb, request = null, options = {}) {
  const isHttps = isHttpsRequest(request);

  const rawCookie = pb.authStore.exportToCookie({
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'None' : 'Lax',
    path: '/',
    ...options,
  });

  if (isHttps && !/;\s*Partitioned\b/i.test(rawCookie)) {
    return `${rawCookie}; Partitioned`;
  }
  return rawCookie;
}

/**
 * Verify Origin matches Host / X-Forwarded-Host on cookie-authenticated mutations.
 * Allows requests with no Origin header (e.g. same-origin curl / server checks).
 * @param {Request} request
 * @returns {boolean}
 */
export function verifySameOrigin(request) {
  const origin = request?.headers?.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const hostHeader = (
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (!hostHeader) return true;
    return originHost === hostHeader;
  } catch {
    return false;
  }
}

/**
 * Extract a clear, user-facing message from PocketBase ClientResponseError.
 * @param {any} err
 * @param {string} fallback
 * @returns {{ status: number, message: string, code: string }}
 */
export function extractPocketBaseError(err, fallback = 'Authentication request failed.') {
  const rawStatus = Number(err?.status ?? err?.response?.status ?? 0);
  const rawMessage = String(err?.response?.message || err?.message || '').trim();
  const data = err?.response?.data || err?.data || {};

  // Network / timeout / upstream unavailable
  if (rawStatus === 0 || rawStatus >= 500 || err?.isAbort) {
    return {
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Authentication service is temporarily unreachable. Please try again shortly.',
    };
  }

  // Field-level validation messages (e.g. registration errors)
  if (data && typeof data === 'object' && Object.keys(data).length > 0) {
    if (data.email?.code === 'validation_not_unique') {
      return {
        status: 409,
        code: 'EMAIL_EXISTS',
        message:
          'An account with this email already exists. Try signing in, Continue with Google, or Reset password.',
      };
    }
    const fieldMessages = Object.entries(data)
      .map(([field, detail]) => {
        const msg = detail?.message;
        if (!msg) return null;
        const label =
          field === 'passwordConfirm'
            ? 'Password confirmation'
            : field.charAt(0).toUpperCase() + field.slice(1).replace(/_/g, ' ');
        return `${label}: ${msg}`;
      })
      .filter(Boolean);
    if (fieldMessages.length > 0) {
      return {
        status: rawStatus || 400,
        code: 'VALIDATION_ERROR',
        message: fieldMessages[0],
      };
    }
  }

  if (
    rawStatus === 400 &&
    /failed to authenticate/i.test(rawMessage)
  ) {
    return {
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message:
        'Invalid email or password. If you signed in with Google before or have not registered a Footy account yet, use Continue with Google or Create account below.',
    };
  }

  return {
    status: rawStatus >= 400 ? rawStatus : 400,
    code: 'AUTH_ERROR',
    message: rawMessage || fallback,
  };
}

/**
 * Check PocketBase server health with an AbortController timeout.
 * @param {PocketBase} [pb]
 * @param {number} [timeoutMs]
 * @returns {Promise<{ ok: boolean, code?: number, message?: string }>}
 */
export async function checkPocketBaseHealth(
  pb = getBrowserPocketBase(),
  timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await pb.health.check({ signal: controller.signal });
    return { ok: true, code: res?.code ?? 200, message: res?.message ?? 'API is healthy.' };
  } catch (err) {
    return {
      ok: false,
      message:
        err?.name === 'AbortError'
          ? 'PocketBase health check timed out'
          : err?.message || 'PocketBase unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Authenticate a user with email/username and password.
 * Retries with lowercased email if mixed-case email differs.
 * @param {PocketBase} pb
 * @param {string} identity
 * @param {string} password
 * @param {string} [collection='users']
 */
export async function loginWithPassword(pb, identity, password, collection = 'users') {
  const trimmed = String(identity || '').trim();
  try {
    return await pb.collection(collection).authWithPassword(trimmed, password);
  } catch (err) {
    const lower = trimmed.toLowerCase();
    if (trimmed.includes('@') && lower !== trimmed && err?.status === 400) {
      return pb.collection(collection).authWithPassword(lower, password);
    }
    throw err;
  }
}

/**
 * Register a new user and authenticate them.
 * Handles PocketBase setups requiring email verification gracefully.
 * @param {PocketBase} pb
 * @param {{ email: string, password: string, passwordConfirm: string, name?: string, favouriteClub?: string }} payload
 * @param {string} [collection='users']
 */
export async function registerUser(
  pb,
  { email, password, passwordConfirm, name, favouriteClub },
  collection = 'users'
) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const record = await pb.collection(collection).create({
    email: normalizedEmail,
    password,
    passwordConfirm: passwordConfirm ?? password,
    ...(name ? { name } : {}),
    ...(favouriteClub ? { favourite_club: favouriteClub } : {}),
  });

  try {
    const authData = await pb.collection(collection).authWithPassword(normalizedEmail, password);
    return { record, authData, verificationRequired: false };
  } catch (authErr) {
    // If record was created successfully (e.g. PocketBase onlyVerified=true),
    // trigger verification email and report cleanly instead of failing with "Failed to authenticate."
    if (record?.id && (authErr?.status === 400 || authErr?.status === 403)) {
      try {
        await pb.collection(collection).requestVerification(normalizedEmail);
      } catch {
        // Ignore if verification mailer is disabled or already sent
      }
      return { record, authData: null, verificationRequired: true };
    }
    throw authErr;
  }
}

/**
 * Refresh the current auth token if valid.
 * @param {PocketBase} pb
 * @param {string} [collection='users']
 */
export async function refreshAuth(pb, collection = 'users') {
  if (!pb.authStore.isValid) return null;
  return pb.collection(collection).authRefresh();
}

/**
 * Clear the current authStore session.
 * @param {PocketBase} pb
 */
export function logout(pb) {
  pb.authStore.clear();
}

/**
 * Update the authenticated user's favourite_club field in PocketBase.
 * @param {string} clubId
 * @param {PocketBase} [pb]
 * @param {string} [collection='users']
 */
export async function updateFavouriteClub(
  clubId,
  pb = getBrowserPocketBase(),
  collection = 'users'
) {
  const userId = pb.authStore.record?.id;
  if (!userId) {
    throw new Error('User must be authenticated to update favourite club.');
  }
  return pb.collection(collection).update(userId, { favourite_club: clubId });
}

/**
 * Read the current auth state from a PocketBase instance.
 * @param {PocketBase} pb
 * @returns {{ isValid: boolean, token: string, user: object | null }}
 */
export function getCurrentUser(pb) {
  return {
    isValid: Boolean(pb.authStore.isValid),
    token: pb.authStore.token || '',
    user: pb.authStore.record ?? null,
  };
}
