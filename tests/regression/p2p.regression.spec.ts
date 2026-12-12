import { randomUUID } from "node:crypto";
import { test, expect } from "../../src/fixtures/api.fixture.js";
import {
	ApiErrorSchema,
	TransferSuccessSchema,
} from "../../src/schemas/transfer.schema.js";

test.describe("P2P Business Logic, Idempotency & Security Suite", () => {
	test("Idempotency-Key prevents duplicate debit on retry @regression", async ({
		p2pClient,
	}) => {
		const sharedKey = randomUUID();
		const payload = {
			senderPan: "8600123456789012",
			receiverPan: "9860123456789012",
			senderPinfl: "31508901234567",
			amountTiyin: 20_000_000, // 200 000 UZS
			currency: "UZS" as const,
		};

		const first = await p2pClient.createTransfer(payload, {
			idempotencyKey: sharedKey,
		});
		expect(first.status).toBe(201);
		const firstData = TransferSuccessSchema.parse(first.body);

		// Повторный запрос с тем же Idempotency-Key
		const replay = await p2pClient.createTransfer(payload, {
			idempotencyKey: sharedKey,
		});
		expect(replay.status).toBe(201);
		expect(replay.headers["x-idempotent-replay"]).toBe("true");

		const replayData = TransferSuccessSchema.parse(replay.body);
		expect(replayData.transactionId).toBe(firstData.transactionId);
	});

	test("Rejects transfer when sender PINFL does not match KYC profile @regression", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.createTransfer({
			senderPan: "8600123456789012",
			receiverPan: "9860123456789012",
			senderPinfl: "39999999999999", // Неверный ПИНФЛ
			amountTiyin: 5_000_000,
			currency: "UZS",
		});

		expect(status).toBe(403);
		const error = ApiErrorSchema.parse(body);
		expect(error.errorCode).toBe("KYC_PINFL_MISMATCH");
	});

	test("Rejects transfer when account has insufficient balance @regression", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.createTransfer({
			senderPan: "8600000000000001", // Карта с балансом 100 UZS
			receiverPan: "9860123456789012",
			senderPinfl: "30101851234569",
			amountTiyin: 500_000, // 5 000 UZS
			currency: "UZS",
		});

		expect(status).toBe(422);
		const error = ApiErrorSchema.parse(body);
		expect(error.errorCode).toBe("INSUFFICIENT_FUNDS");
	});

	test("Rejects request without valid Bearer token @regression", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.createTransfer(
			{
				senderPan: "8600123456789012",
				receiverPan: "9860123456789012",
				senderPinfl: "31508901234567",
				amountTiyin: 5_000_000,
				currency: "UZS",
			},
			{ token: "" },
		);

		expect(status).toBe(401);
		const error = ApiErrorSchema.parse(body);
		expect(error.errorCode).toBe("UNAUTHORIZED");
	});
});
