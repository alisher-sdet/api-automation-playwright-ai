import { type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { sanitizePayload, sanitizeString } from "../utils/sanitizer.js";

export interface TransferPayload {
	senderPan: string;
	receiverPan: string;
	senderPinfl: string;
	amountTiyin: number;
	currency: "UZS";
	purpose?: string;
}

export interface TransferOptions {
	token?: string;
	idempotencyKey?: string;
	mockScenario?: "timeout" | "contract_drift" | "upstream_502";
	timeoutMs?: number;
}

export interface SanitizedExchange {
	timestamp: string;
	method: string;
	endpoint: string;
	durationMs: number;
	requestHeaders: Record<string, string>;
	requestBody?: unknown;
	responseStatus?: number;
	responseHeaders?: Record<string, string>;
	responseBody?: unknown;
	networkError?: string;
}

export class P2PApiClient {
	private readonly exchanges: SanitizedExchange[] = [];

	constructor(private readonly request: APIRequestContext) {}

	public getExchanges(): SanitizedExchange[] {
		return [...this.exchanges];
	}

	public async healthCheck(): Promise<{ status: number; body: unknown }> {
		const start = Date.now();
		const res = await this.request.get("/health");
		const body = await res.json();

		this.exchanges.push({
			timestamp: new Date().toISOString(),
			method: "GET",
			endpoint: "/health",
			durationMs: Date.now() - start,
			requestHeaders: {},
			responseStatus: res.status(),
			responseBody: sanitizePayload(body),
		});

		return { status: res.status(), body };
	}

	public async resetMockState(): Promise<void> {
		await this.request.post("/api/v1/admin/reset");
	}

	public async createTransfer(
		payload: TransferPayload,
		options: TransferOptions = {},
	): Promise<{
		status: number;
		headers: Record<string, string>;
		body: unknown;
	}> {
		const endpoint = "/api/v1/transfers/p2p";
		const token = options.token ?? "Bearer demo-fintech-jwt-token-2026";
		const idempotencyKey = options.idempotencyKey ?? randomUUID();

		const headers: Record<string, string> = {
			"Content-Type": "application/json",
			"Idempotency-Key": idempotencyKey,
		};

		if (token) {
			headers["Authorization"] = token;
		}

		if (options.mockScenario) {
			headers["x-mock-scenario"] = options.mockScenario;
		}

		const start = Date.now();

		try {
			const response = await this.request.post(endpoint, {
				headers,
				data: payload,
				timeout: options.timeoutMs ?? 3000,
			});

			const durationMs = Date.now() - start;
			const responseHeaders = response.headers();
			let responseBody: unknown;

			try {
				responseBody = await response.json();
			} catch {
				responseBody = await response.text();
			}

			this.exchanges.push({
				timestamp: new Date().toISOString(),
				method: "POST",
				endpoint,
				durationMs,
				requestHeaders: sanitizePayload(headers),
				requestBody: sanitizePayload(payload),
				responseStatus: response.status(),
				responseHeaders: sanitizePayload(responseHeaders),
				responseBody: sanitizePayload(responseBody),
			});

			return {
				status: response.status(),
				headers: responseHeaders,
				body: responseBody,
			};
		} catch (error) {
			const durationMs = Date.now() - start;
			const rawMessage = error instanceof Error ? error.message : String(error);
			const safeErrorMessage = sanitizeString(rawMessage);

			this.exchanges.push({
				timestamp: new Date().toISOString(),
				method: "POST",
				endpoint,
				durationMs,
				requestHeaders: sanitizePayload(headers),
				requestBody: sanitizePayload(payload),
				networkError: safeErrorMessage,
			});

			throw new Error(safeErrorMessage);
		}
	}
}
