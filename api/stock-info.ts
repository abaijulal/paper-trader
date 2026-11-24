import { handleStockInfoRequest } from "../server/stockInfo.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet((params) => handleStockInfoRequest(params));
