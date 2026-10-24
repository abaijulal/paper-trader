import { handleReflectRequest } from "../server/reflect";
import { vercelRoute } from "../server/webHandler";

export const POST = vercelRoute(handleReflectRequest);
