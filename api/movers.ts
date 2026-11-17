import { handleMoversRequest } from "../server/movers";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet(() => handleMoversRequest());
