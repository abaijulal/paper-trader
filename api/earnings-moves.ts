import { handleEarningsMovesRequest } from "../server/earningsMoves.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet((params) => handleEarningsMovesRequest(params));
