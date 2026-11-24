import { handleMoversRequest } from "../server/movers.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet(() => handleMoversRequest());
