import { test, expect } from "../../src/fixtures/api.fixture.js";
import {
	HealthResponseSchema,
	TransferSuccessSchema,
} from "../../src/schemas/transfer.schema.js";

test.describe("P2P Gateway Smoke & Contract Suite", () => {
	test("Healthcheck endpoint returns UP status @smoke", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.healthCheck();

		expect(status).toBe(200);
		const parsed = HealthResponseSchema.safeParse(body);
		expect(
			parsed.success,
			`Schema mismatch: ${JSON.stringify(parsed.error?.issues)}`,
		).toBe(true);
	});

	test("Successful cross-system P2P transfer Uzcard -> Humo with 0.5% fee @smoke", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.createTransfer({
			senderPan: "8600123456789012",
			receiverPan: "9860123456789012",
			senderPinfl: "31508901234567",
			amountTiyin: 10_000_000, // 100 000 UZS
			currency: "UZS",
			purpose: "P2P transfer test",
		});

		expect(status).toBe(201);

		const parsed = TransferSuccessSchema.safeParse(body);
		expect(
			parsed.success,
			`Contract violation: ${JSON.stringify(parsed.error?.issues)}`,
		).toBe(true);

		if (parsed.success) {
			expect(parsed.data.amountTiyin).toBe(10_000_000);
			expect(parsed.data.feeTiyin).toBe(50_000); // 0.5% от 10 000 000
			expect(parsed.data.totalDebitTiyin).toBe(10_050_000);
			expect(parsed.data.senderMaskedPan).toBe("860012******9012");
			expect(parsed.data.receiverMaskedPan).toBe("986012******9012");
		}
	});
});
