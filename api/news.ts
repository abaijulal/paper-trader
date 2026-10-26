import { handleNewsRequest } from "../server/news";
import { vercelGet } from "../server/vercelRoute";

export const GET = vercelGet(handleNewsRequest);
