import { handleOptionsRequest } from "../server/options.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet(handleOptionsRequest);
