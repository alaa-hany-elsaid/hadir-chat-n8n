import { UserError } from 'n8n-workflow';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * The Hadir API v1 request signature:
 *   X-Hadir-Signature: sha256=hex(HMAC-SHA256(secret, "{timestamp}.{METHOD}.{path?query}.{body}"))
 * `path` is the request path from /api/v1/hadir/... with its query string; `body` is the raw body sent.
 */
export function signRequest(secret: string, timestamp: string, method: string, pathWithQuery: string, body: string): string {
	const mac = createHmac('sha256', secret).update(`${timestamp}.${method.toUpperCase()}.${pathWithQuery}.${body}`).digest('hex');
	return `sha256=${mac}`;
}

/** A webhook from Hadir: sha256=hex(HMAC-SHA256(webhook_secret, "{timestamp}.{body}")), within 5 minutes. */
export function verifyWebhook(secret: string, timestamp: string, signature: string, rawBody: string, now = Math.floor(Date.now() / 1000)): boolean {
	if (!secret || !timestamp || !signature || !/^\d{9,11}$/.test(timestamp)) return false;
	if (Math.abs(now - Number(timestamp)) > 300) return false;
	const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`);
	const given = Buffer.from(signature);
	return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The path the server signs: everything after the host, with the query string. */
export function signedPath(baseUrl: string, url: string, qs?: Record<string, unknown>): string {
	const full = new URL(url.replace(/^\//, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
	for (const [key, value] of Object.entries(qs ?? {})) {
		if (value !== undefined && value !== null && value !== '') full.searchParams.set(key, String(value));
	}
	return `${full.pathname}${full.search}`;
}

/** Hadir Chat's own API, the only place the key may go. */
export const HADIR_BASE = 'https://app.hadir.chat/api/v1/hadir';

/**
 * The full address a request will reach, refused unless it is https on Hadir Chat's own host and
 * under its API path: a shared credential used in another node can never send the key elsewhere.
 */
export function assertHadirTarget(baseURL: string | undefined, url: string): URL {
	const allowed = new URL(HADIR_BASE);
	let target: URL | undefined;
	try {
		target = /^https?:\/\//i.test(url) ? new URL(url) : new URL(url.replace(/^\//, ''), `${(baseURL || HADIR_BASE).replace(/\/+$/, '')}/`);
	} catch {
		target = undefined;
	}
	if (!target) throw new UserError('Hadir Chat: this request has no valid address.');
	if (target.protocol !== 'https:' || target.host !== allowed.host || !target.pathname.startsWith(`${allowed.pathname}/`) || target.username || target.password) {
		throw new UserError('Hadir Chat: the key is sent only to https://app.hadir.chat/api/v1/hadir.');
	}
	return target;
}
