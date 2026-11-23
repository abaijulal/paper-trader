import { handleMarketCapsRequest } from "../server/marketCaps";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet((params) => handleMarketCapsRequest(params));
