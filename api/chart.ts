import { handleChartRequest } from "../server/marketData";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet(handleChartRequest);
