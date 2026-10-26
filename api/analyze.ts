import { handleAnalyzeRequest } from "../server/analysis";
import { vercelPost } from "../server/vercelRoute";

export const POST = vercelPost(handleAnalyzeRequest);
