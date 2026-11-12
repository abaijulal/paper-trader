import { handleEarningsRequest } from "../server/earnings";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet((params) => handleEarningsRequest(params));
