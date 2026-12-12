import express, { type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const app = express();
app.use(express.json());

const PORT = Number(process.env.MOCK_PORT) || 3001;

// Тестовое хранилище карт (балансы в тийинах: 1 UZS = 100 тийинов)
interface CardAccount {
	pan: string;
	system: "UZCARD" | "HUMO";
	holder: string;
	pinfl: string;
	balanceTiyin: number;
	dailySpentTiyin: number;
}

const DAILY_LIMIT_TIYIN = 10_000_000_000; // 100 000 000 UZS

const accounts = new Map<string, CardAccount>([
	[
		"8600123456789012",
		{
			pan: "8600123456789012",
			system: "UZCARD",
			holder: "ALISHER KARIMOV",
			pinfl: "31508901234567",
			balanceTiyin: 500_000_000, // 5 000 000 UZS
			dailySpentTiyin: 0,
		},
	],
	[
		"9860123456789012",
		{
			pan: "9860123456789012",
			system: "HUMO",
			holder: "DILNOZA RAHIMOVA",
			pinfl: "42204951234568",
			balanceTiyin: 150_000_000, // 1 500 000 UZS
			dailySpentTiyin: 0,
		},
	],
	[
		"8600000000000001",
		{
			pan: "8600000000000001",
			system: "UZCARD",
			holder: "LOW BALANCE USER",
			pinfl: "30101851234569",
			balanceTiyin: 10_000, // 100 UZS
			dailySpentTiyin: 0,
		},
	],
]);

// Кэш идемпотентности: Idempotency-Key -> HTTP статус и тело ответа
const idempotencyStore = new Map<
	string,
	{ status: number; body: Record<string, unknown> }
>();

// Zod-схема входящего P2P-запроса
const TransferRequestSchema = z.object({
	senderPan: z.string().regex(/^(8600|9860)\d{12}$/, "Invalid Uzcard/Humo PAN"),
	receiverPan: z.string().regex(/^(8600|9860)\d{12}$/, "Invalid receiver PAN"),
	senderPinfl: z
		.string()
		.regex(/^\d{14}$/, "PINFL must contain exactly 14 digits"),
	amountTiyin: z
		.number()
		.int()
		.positive()
		.min(100_000, "Minimum transfer is 1000 UZS"),
	currency: z.literal("UZS"),
	purpose: z.string().max(140).optional(),
});

function maskPan(pan: string): string {
	return `${pan.slice(0, 6)}******${pan.slice(-4)}`;
}

// Healthcheck эндпоинт для Playwright webServer
app.get("/health", (_req: Request, res: Response) => {
	res
		.status(200)
		.json({
			status: "UP",
			service: "fintech-p2p-mock",
			timestamp: new Date().toISOString(),
		});
});

// Сброс состояния счетов перед прогоном тестов
app.post("/api/v1/admin/reset", (_req: Request, res: Response) => {
	idempotencyStore.clear();
	const primary = accounts.get("8600123456789012");
	const secondary = accounts.get("9860123456789012");
	if (primary) {
		primary.balanceTiyin = 500_000_000;
		primary.dailySpentTiyin = 0;
	}
	if (secondary) {
		secondary.balanceTiyin = 150_000_000;
		secondary.dailySpentTiyin = 0;
	}
	res.status(200).json({ status: "RESET_OK" });
});

// Основной эндпоинт P2P-перевода
app.post("/api/v1/transfers/p2p", async (req: Request, res: Response) => {
	const authHeader = req.header("Authorization");
	if (!authHeader || !authHeader.startsWith("Bearer ")) {
		res
			.status(401)
			.json({
				errorCode: "UNAUTHORIZED",
				message: "Missing or invalid Bearer token",
			});
		return;
	}

	const idempotencyKey = req.header("Idempotency-Key");
	if (!idempotencyKey) {
		res
			.status(400)
			.json({
				errorCode: "MISSING_IDEMPOTENCY_KEY",
				message: "Idempotency-Key header is required",
			});
		return;
	}

	// Эмуляция сбоев для AI-демо сценариев
	const mockScenario = req.header("x-mock-scenario");
	if (mockScenario === "timeout") {
		await new Promise((resolve) => setTimeout(resolve, 6000));
		res
			.status(504)
			.json({
				errorCode: "GATEWAY_TIMEOUT",
				message: "Processing center did not respond in time",
			});
		return;
	}
	if (mockScenario === "upstream_502") {
		res.status(502).json({
			errorCode: "PC_UNAVAILABLE",
			message: "Uzcard SVGate connection refused on node-02",
			traceId: randomUUID(),
		});
		return;
	}

	// Проверка кэша идемпотентности
	const cached = idempotencyStore.get(idempotencyKey);
	if (cached) {
		res.setHeader("X-Idempotent-Replay", "true");
		res.status(cached.status).json(cached.body);
		return;
	}

	// Валидация тела запроса
	const parsed = TransferRequestSchema.safeParse(req.body);
	if (!parsed.success) {
		res.status(422).json({
			errorCode: "VALIDATION_ERROR",
			message: "Request payload validation failed",
			details: parsed.error.issues.map((i) => ({
				path: i.path.join("."),
				message: i.message,
			})),
		});
		return;
	}

	const { senderPan, receiverPan, senderPinfl, amountTiyin, currency } =
		parsed.data;

	if (senderPan === receiverPan) {
		res
			.status(400)
			.json({
				errorCode: "SAME_CARD_TRANSFER",
				message: "Sender and receiver cards must differ",
			});
		return;
	}

	const sender = accounts.get(senderPan);
	const receiver = accounts.get(receiverPan);

	if (!sender || !receiver) {
		res
			.status(404)
			.json({
				errorCode: "CARD_NOT_FOUND",
				message: "Sender or receiver card is not registered",
			});
		return;
	}

	// KYC / ПИНФЛ проверка владельца карты
	if (sender.pinfl !== senderPinfl) {
		res
			.status(403)
			.json({
				errorCode: "KYC_PINFL_MISMATCH",
				message: "Sender PINFL does not match card owner",
			});
		return;
	}

	// Расчёт комиссии: 0% внутри одной системы, 0.5% между разными системами
	const feeTiyin =
		sender.system === receiver.system ? 0 : Math.round(amountTiyin * 0.005);
	const totalDebitTiyin = amountTiyin + feeTiyin;

	if (sender.dailySpentTiyin + amountTiyin > DAILY_LIMIT_TIYIN) {
		res
			.status(422)
			.json({
				errorCode: "DAILY_LIMIT_EXCEEDED",
				message: "Daily P2P limit exceeded",
			});
		return;
	}

	if (sender.balanceTiyin < totalDebitTiyin) {
		res
			.status(422)
			.json({
				errorCode: "INSUFFICIENT_FUNDS",
				message: "Insufficient balance including commission",
			});
		return;
	}

	// Проведение транзакции
	sender.balanceTiyin -= totalDebitTiyin;
	sender.dailySpentTiyin += amountTiyin;
	receiver.balanceTiyin += amountTiyin;

	// Эмуляция дрейфа контракта (Contract Drift) для AI-диагностики
	if (mockScenario === "contract_drift") {
		res.status(201).json({
			status: "COMPLETED",
			amountTiyin: String(amountTiyin), // Ошибка: строка вместо числа
			feeTiyin,
			currency,
			senderMaskedPan: maskPan(senderPan),
			receiverMaskedPan: maskPan(receiverPan),
			processedAt: new Date().toISOString(),
			// Поле transactionId намеренно пропущено
		});
		return;
	}

	const responseBody = {
		transactionId: `TXN-${randomUUID()}`,
		status: "COMPLETED",
		amountTiyin,
		feeTiyin,
		totalDebitTiyin,
		currency,
		senderMaskedPan: maskPan(senderPan),
		receiverMaskedPan: maskPan(receiverPan),
		processedAt: new Date().toISOString(),
	};

	idempotencyStore.set(idempotencyKey, { status: 201, body: responseBody });
	res.status(201).json(responseBody);
});

app.listen(PORT, () => {
	console.log(`[Mock P2P Service] Listening on http://localhost:${PORT}`);
});
