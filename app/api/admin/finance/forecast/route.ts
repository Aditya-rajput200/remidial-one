import { financeRoute, readJson } from "@/lib/finance/route";
import { forecastDefaults } from "@/lib/finance/budgets";
import { forecastInputSchema, runForecast } from "@/lib/finance/forecast";

/** GET: assumptions pre-filled from actuals. POST: run the forecast on edited assumptions (nothing is stored). */
export const GET = financeRoute("finance.read", async () => {
  const d = await forecastDefaults();
  return { ...d, result: runForecast(d.input) };
});

export const POST = financeRoute("finance.read", async ({ request }) => ({ result: runForecast(forecastInputSchema.parse(await readJson(request))) }));
