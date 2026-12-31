// Set both Worker secrets to relay all outbound Resend mail through one verified domain.
// Omit both to use the existing per-domain keys. Never mix a relay address with a local key.
export function resolveResendRoute(env, accountEmail, name, domainToken) {
	const domain = env.RESEND_RELAY_DOMAIN?.trim().toLowerCase();
	const token = env.RESEND_RELAY_KEY?.trim();
	if (!domain && !token) {
		return { token: domainToken, sender: { from: name + ' <' + accountEmail + '>' } };
	}

	if (!token || !domain || domain.length > 253 || !domain.includes('.') ||
		!domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
		return null;
	}

	// Only derive addresses from the authenticated mailbox, never the compose form.
	const parts = accountEmail.split('@');
	if (parts.length !== 2 || !parts[0] || !parts[1] || /[\s<>,;"]/.test(accountEmail)) return null;
	const address = parts[0] + '@' + domain;
	const display = name.replace(/[\r\n<>"]/g, '').trim();
	return {
		token,
		sender: {
			from: display ? '"' + display.replace(/\\/g, '\\\\') + '" <' + address + '>' : address,
			replyTo: accountEmail
		}
	};
}
