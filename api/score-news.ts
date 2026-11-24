import { handleScoreNewsRequest } from "../server/news.js";
import { vercelPost } from "../server/vercelRoute.js";

export const POST = vercelPost(handleScoreNewsRequest);
