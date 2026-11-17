import { handleEarningsMovesRequest } from "../server/earningsMoves";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet((params) => handleEarningsMovesRequest(params));
