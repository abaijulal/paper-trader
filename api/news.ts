import { handleNewsRequest } from "../server/news.js";
import { vercelGet } from "../server/vercelRoute.js";

export const GET = vercelGet(handleNewsRequest);
