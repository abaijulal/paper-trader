import { handleAnalyzeRequest } from "../server/analysis.js";
import { vercelPost } from "../server/vercelRoute.js";

export const POST = vercelPost(handleAnalyzeRequest);
