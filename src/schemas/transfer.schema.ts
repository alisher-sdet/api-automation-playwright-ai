import { z } from "zod";

// Контракт успешного P2P-перевода (HTTP 201)
export const TransferSuccessSchema = z.object({
	transactionId: z
		.string()
		.regex(/^TXN-[0-9a-fA-F-]{36}$/, "Invalid transactionId UUID format"),
	status: z.literal("COMPLETED"),
	amountTiyin: z.number().int().positive(),
	feeTiyin: z.number().int().nonnegative(),
	totalDebitTiyin: z.number().int().positive(),
	currency: z.literal("UZS"),
	senderMaskedPan: z
		.string()
		.regex(/^\d{6}\*{6}\d{4}$/, "Sender PAN must be PCI-DSS masked"),
	receiverMaskedPan: z
		.string()
		.regex(/^\d{6}\*{6}\d{4}$/, "Receiver PAN must be PCI-DSS masked"),
	processedAt: z.string().datetime(),
});

export type TransferSuccessResponse = z.infer<typeof TransferSuccessSchema>;

// Контракт бизнес- или технической ошибки (HTTP 4xx / 5xx)
export const ApiErrorSchema = z.object({
	errorCode: z.string().min(1),
	message: z.string().min(1),
	traceId: z.string().optional(),
	details: z
		.array(
			z.object({
				path: z.string(),
				message: z.string(),
			}),
		)
		.optional(),
});

export type ApiErrorResponse = z.infer<typeof ApiErrorSchema>;

// Контракт Healthcheck
export const HealthResponseSchema = z.object({
	status: z.literal("UP"),
	service: z.string(),
	timestamp: z.string().datetime(),
});
