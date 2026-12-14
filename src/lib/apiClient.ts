const apiBaseUrl = import.meta.env.VITE_API_URL || "";

export async function backendFetch(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("nexora_token");
  const headers: Record<string, string> = {};

  // Only set Content-Type if not FormData
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (options.headers) {
    Object.assign(headers, options.headers as Record<string, string>);
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const requestUrl = apiBaseUrl ? `${apiBaseUrl}/api${path}` : `/api${path}`;
  const response = await fetch(requestUrl, {
    ...options,
    headers,
  });

  const responseBody = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(responseBody?.message || response.statusText || "Request failed");
  }

  return responseBody;
}
