import { handleQuotesRequest } from "../server/marketData";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet(handleQuotesRequest);
