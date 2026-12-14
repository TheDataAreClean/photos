// Security headers on every response (middleware.ts). The CSP limits framing, <base>, plugins and form targets
// but not scripts or styles: EmDash's admin and the gallery's inline data use inline ones, so a script policy
// needs its own testing. Site standard S1.
export const SECURITY_HEADERS: Record<string, string> = {
	"Content-Security-Policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
	"Strict-Transport-Security": "max-age=31536000", // https only; no includeSubDomains or preload
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
};

/** The response with the security headers added (it's copied when its headers can't be changed). */
export function secure(res: Response): Response {
	try {
		for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
		return res;
	} catch {
		const copy = new Response(res.body, res);
		for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!copy.headers.has(k)) copy.headers.set(k, v);
		return copy;
	}
}
