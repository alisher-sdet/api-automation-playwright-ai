const SENSITIVE_KEYS = new Set([
	"authorization",
	"token",
	"access_token",
	"refresh_token",
	"secret",
	"password",
	"cvv",
	"cvc",
	"pinfl",
	"senderpinfl",
	"receiverpinfl",
]);

const PAN_KEYS = new Set([
	"pan",
	"senderpan",
	"receiverpan",
	"cardnumber",
	"card_number",
]);

// Маскировка PAN по стандарту PCI DSS: первые 6 и последние 4 цифры
export function maskPanValue(pan: string): string {
	const digits = pan.replace(/\D/g, "");
	if (digits.length === 16) {
		return `${digits.slice(0, 6)}******${digits.slice(-4)}`;
	}
	return "[REDACTED_PAN]";
}

// Санитизация произвольной строки от утечек PII/PCI
export function sanitizeString(input: string): string {
	return (
		input
			// Удаление ANSI escape-кодов цветов терминала Playwright
			.replace(/\u001b\[[0-9;]*m/g, "")
			// Bearer токены
			.replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED_TOKEN]")
			// 16-значные номера карт (с пробелами/дефисами или слитно)
			.replace(
				/\b(\d{6})[\s-]?(\d{2})[\s-]?(\d{4})[\s-]?(\d{4})\b/g,
				"$1******$4",
			)
			// 14-значный ПИНФЛ (Узбекистан: начинается с 3, 4, 5 или 6)
			.replace(/\b[3-6]\d{13}\b/g, "[REDACTED_PINFL]")
	);
}

// Рекурсивная глубокая очистка объектов, массивов и заголовков
export function sanitizePayload<T>(data: T): T {
	if (data === null || data === undefined) {
		return data;
	}

	if (typeof data === "string") {
		return sanitizeString(data) as unknown as T;
	}

	if (Array.isArray(data)) {
		return data.map((item) => sanitizePayload(item)) as unknown as T;
	}

	if (typeof data === "object") {
		const sanitized: Record<string, unknown> = {};

		for (const [key, value] of Object.entries(
			data as Record<string, unknown>,
		)) {
			const normalizedKey = key.toLowerCase();

			if (SENSITIVE_KEYS.has(normalizedKey)) {
				sanitized[key] = "[REDACTED]";
				continue;
			}

			if (PAN_KEYS.has(normalizedKey) && typeof value === "string") {
				sanitized[key] = maskPanValue(value);
				continue;
			}

			sanitized[key] = sanitizePayload(value);
		}

		return sanitized as T;
	}

	return data;
}
