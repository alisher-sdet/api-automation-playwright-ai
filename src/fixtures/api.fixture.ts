import { test as base, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { P2PApiClient } from "../clients/p2p.client.js";
import { sanitizeString } from "../utils/sanitizer.js";

interface ApiFixtures {
	p2pClient: P2PApiClient;
}

export const test = base.extend<ApiFixtures>({
	p2pClient: async ({ request }, use, testInfo) => {
		const client = new P2PApiClient(request);

		// Изоляция состояния перед каждым тестом
		await client.resetMockState();

		await use(client);

		// Если тест упал — формируем DLP-очищенный дамп для локального AI-анализа и Allure
		if (testInfo.status !== testInfo.expectedStatus) {
			const sanitizedExchanges = client.getExchanges();
			const rawError =
				testInfo.error?.message ?? "Unknown assertion or runtime error";
			const rawStack = testInfo.error?.stack ?? "";

			const failureArtifact = {
				meta: {
					framework: "api-automation-playwright-ai",
					testTitle: testInfo.title,
					testFile: path.relative(process.cwd(), testInfo.file),
					tags: testInfo.tags,
					status: testInfo.status,
					durationMs: testInfo.duration,
					timestamp: new Date().toISOString(),
					dlpSanitized: true,
				},
				failure: {
					message: sanitizeString(rawError),
					stack: sanitizeString(rawStack),
				},
				httpExchanges: sanitizedExchanges,
			};

			const serialized = JSON.stringify(failureArtifact, null, 2);

			// 1. Сохранение на диск для локального CLI-анализатора (ai-test-failure-analyzer)
			const failuresDir = path.resolve(process.cwd(), "artifacts", "failures");
			await mkdir(failuresDir, { recursive: true });

			const safeSlug = testInfo.title
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-|-$/g, "")
				.slice(0, 60);

			const fileName = `${safeSlug}-${Date.now()}.log`;
			await writeFile(path.join(failuresDir, fileName), serialized, "utf-8");

			// 2. Прикрепление очищенного лога в Allure Report
			await testInfo.attach("DLP-Sanitized HTTP Exchange & Failure Context", {
				body: serialized,
				contentType: "application/json",
			});
		}
	},
});

export { expect };
