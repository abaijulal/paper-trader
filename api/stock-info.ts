import { handleStockInfoRequest } from "../server/stockInfo";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet((params) => handleStockInfoRequest(params));
