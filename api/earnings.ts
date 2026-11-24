import { handleEarningsRequest } from "../server/earnings.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet((params) => handleEarningsRequest(params));
