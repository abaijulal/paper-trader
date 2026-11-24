import { handleMarketCapsRequest } from "../server/marketCaps.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet((params) => handleMarketCapsRequest(params));
