import { handleOptionsRequest } from "../server/options";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet(handleOptionsRequest);
