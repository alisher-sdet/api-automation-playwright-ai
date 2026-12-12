import { test, expect } from "../../src/fixtures/api.fixture.js";
import { TransferSuccessSchema } from "../../src/schemas/transfer.schema.js";

test.describe("AI Failure Triage & Zero-Leak DLP Demo Suite", () => {
	test("Detects backend contract drift (missing transactionId & string amount) @ai-demo", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.createTransfer(
			{
				senderPan: "8600123456789012",
				receiverPan: "9860123456789012",
				senderPinfl: "31508901234567",
				amountTiyin: 15_000_000,
				currency: "UZS",
			},
			{ mockScenario: "contract_drift" },
		);

		expect(status).toBe(201);

		const parsed = TransferSuccessSchema.safeParse(body);
		expect(
			parsed.success,
			`API Contract Drift detected by Zod: ${JSON.stringify(parsed.error?.issues)}`,
		).toBe(true);
	});

	test("Captures upstream SVGate 502 outage with DLP-masked context @ai-demo", async ({
		p2pClient,
	}) => {
		const { status, body } = await p2pClient.createTransfer(
			{
				senderPan: "8600123456789012",
				receiverPan: "9860123456789012",
				senderPinfl: "31508901234567",
				amountTiyin: 25_000_000,
				currency: "UZS",
			},
			{ mockScenario: "upstream_502" },
		);

		expect(
			status,
			`Expected 201 Created, but upstream returned ${JSON.stringify(body)}`,
		).toBe(201);
	});
});
