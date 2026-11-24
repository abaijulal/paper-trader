import { handleChartRequest } from "../server/marketData.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet(handleChartRequest);
