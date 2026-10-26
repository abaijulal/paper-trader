import { get } from "node:https";

export interface TextResponse {
  status: number;
  /** Each Set-Cookie header, if any. */
  cookies: string[];
  text: string;
}

/** Node 16 has no fetch, so this uses https directly; it also works on Vercel. */
export function fetchText(
  url: string,
  headers: Record<string, string> = {},
): Promise<TextResponse> {
  return new Promise((resolve, reject) => {
    const request = get(
      url,
      { headers: { "User-Agent": "Mozilla/5.0", ...headers } },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => (text += chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            cookies: response.headers["set-cookie"] ?? [],
            text,
          }),
        );
      },
    );
    request.setTimeout(8000, () => request.destroy(new Error("Timed out")));
    request.on("error", reject);
  });
}

export async function fetchJson(
  url: string,
  headers: Record<string, string> = {},
): Promise<unknown> {
  const response = await fetchText(url, {
    Accept: "application/json",
    ...headers,
  });
  try {
    return JSON.parse(response.text);
  } catch {
    throw new Error(`Market data was not JSON (${response.status})`);
  }
}
