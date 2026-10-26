import { handleScoreNewsRequest } from "../server/news";
import { vercelPost } from "../server/vercelRoute";

export const POST = vercelPost(handleScoreNewsRequest);
