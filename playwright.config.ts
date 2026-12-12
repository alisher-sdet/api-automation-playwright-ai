import { defineConfig } from "@playwright/test";

const MOCK_PORT = Number(process.env.MOCK_PORT) || 3001;
const BASE_URL = process.env.API_BASE_URL || `http://127.0.0.1:${MOCK_PORT}`;

export default defineConfig({
	testDir: "./tests",
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: 0,
	timeout: 15_000,
	expect: {
		timeout: 5_000,
	},
	reporter: [
		["list"],
		["html", { open: "never" }],
		["allure-playwright", { resultsDir: "allure-results" }],
	],
	use: {
		baseURL: BASE_URL,
		extraHTTPHeaders: {
			Accept: "application/json",
		},
	},
	webServer: {
		command: "npm run mock:start",
		url: `${BASE_URL}/health`,
		reuseExistingServer: !process.env.CI,
		timeout: 15_000,
	},
});
