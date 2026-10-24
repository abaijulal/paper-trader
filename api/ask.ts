import { handleAskRequest } from "../server/ask";
import { vercelRoute } from "../server/webHandler";

export const POST = vercelRoute(handleAskRequest);
