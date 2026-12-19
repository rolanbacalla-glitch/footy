import PocketBase from 'pocketbase';

const DEFAULT_POCKETBASE_URL = 'https://pb.rolanbacalla.online';
const DEFAULT_HEALTH_TIMEOUT_MS = 1600;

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
 * Create a new PocketBase client instance with auto-cancellation disabled.
 * @param {string} [url]
 * @returns {PocketBase}
 */
export function createPocketBase(url) {
  const pb = new PocketBase(getPocketBaseUrl(url));
  pb.autoCancellation(false);
  return pb;
}

/**
 * Return a singleton PocketBase client for browser usage.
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
 * Export the current authStore state as a Set-Cookie header string.
 * @param {PocketBase} pb
 * @param {object} [options]
 * @returns {string}
 */
export function exportAuthCookie(pb, request = null, options = {}) {
  const forwardedProto = request?.headers?.get('x-forwarded-proto') || '';
  const urlProto = request?.url?.startsWith('https://') ? 'https' : '';
  const isHttps =
    process.env.NODE_ENV === 'production' ||
    forwardedProto.split(',')[0].trim() === 'https' ||
    urlProto === 'https';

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
 * Check PocketBase server health with an AbortController timeout.
 * @param {PocketBase} [pb]
 * @param {number} [timeoutMs]
 * @returns {Promise<{ ok: boolean, code?: number, message?: string }>}
 */
export async function checkPocketBaseHealth(pb = getBrowserPocketBase(), timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await pb.health.check({ signal: controller.signal });
    return { ok: true, code: res?.code ?? 200, message: res?.message ?? 'API is healthy.' };
  } catch (err) {
    return {
      ok: false,
      message: err?.name === 'AbortError' ? 'PocketBase health check timed out' : err?.message || 'PocketBase unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Authenticate a user with email/username and password.
 * @param {PocketBase} pb
 * @param {string} identity
 * @param {string} password
 * @param {string} [collection='users']
 */
export async function loginWithPassword(pb, identity, password, collection = 'users') {
  return pb.collection(collection).authWithPassword(identity, password);
}

/**
 * Register a new user and authenticate them.
 * @param {PocketBase} pb
 * @param {{ email: string, password: string, passwordConfirm: string, name?: string, favouriteClub?: string }} payload
 * @param {string} [collection='users']
 */
export async function registerUser(
  pb,
  { email, password, passwordConfirm, name, favouriteClub },
  collection = 'users'
) {
  const record = await pb.collection(collection).create({
    email,
    password,
    passwordConfirm: passwordConfirm ?? password,
    ...(name ? { name } : {}),
    ...(favouriteClub ? { favourite_club: favouriteClub } : {}),
  });
  const authData = await pb.collection(collection).authWithPassword(email, password);
  return { record, authData };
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
 * Alias for loginWithPassword using the default browser client when pb is omitted.
 * @param {string} identity
 * @param {string} password
 * @param {PocketBase} [pb]
 */
export async function signIn(identity, password, pb = getBrowserPocketBase()) {
  return loginWithPassword(pb, identity, password);
}

/**
 * Alias for registerUser using the default browser client when pb is omitted.
 * @param {{ email: string, password: string, passwordConfirm?: string, name?: string, favouriteClub?: string }} payload
 * @param {PocketBase} [pb]
 */
export async function signUp(payload, pb = getBrowserPocketBase()) {
  return registerUser(pb, payload);
}

/**
 * Alias for logout using the default browser client when pb is omitted.
 * @param {PocketBase} [pb]
 */
export function signOut(pb = getBrowserPocketBase()) {
  logout(pb);
}

/**
 * Update the authenticated user's favourite_club field in PocketBase.
 * @param {string} clubId
 * @param {PocketBase} [pb]
 * @param {string} [collection='users']
 */
export async function updateFavouriteClub(clubId, pb = getBrowserPocketBase(), collection = 'users') {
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
