import { handleChartRequest } from "../server/marketData";

export async function GET(request: Request): Promise<Response> {
  const result = await handleChartRequest(new URL(request.url).searchParams);
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      "Content-Type": "application/json",
      // Lets everyone watching the same chart share one fetch per second.
      "Cache-Control": "s-maxage=1",
    },
  });
}
