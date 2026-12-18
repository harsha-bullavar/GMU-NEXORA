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
  // Bound institutional reads, including the response body, while retaining navigation cancellation.
  const bounded = (!options.method || options.method === "GET") &&
    (path === "/institution" || path.startsWith("/admin/"));
  const signal = bounded
    ? AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(10000)])
    : options.signal;
  const response = await fetch(requestUrl, {
    ...options,
    signal,
    headers,
  });

  const responseBody = await response.json().catch(() => null);

  if (!response.ok) {
    throw Object.assign(new Error(responseBody?.message || response.statusText || "Request failed"), { status: response.status });
  }

  if (bounded && (!responseBody ||
      (path === "/admin/overview" && (!Array.isArray(responseBody.departments) || !responseBody.counts)) ||
      (path.startsWith("/admin/") && path !== "/admin/overview" && !Array.isArray(responseBody.items)))) {
    throw new Error("Invalid institutional response");
  }
  return responseBody;
}

export async function fetchUpload(path: string, kind: "profile-images" | "private-files", signal?: AbortSignal) {
  const token = localStorage.getItem("nexora_token");
  const match = /^\/uploads\/([^/\\]+)$/.exec(path);
  if (!token || !match) throw new Error("File unavailable.");
  const response = await fetch(`${apiBaseUrl}/api/${kind}/${encodeURIComponent(match[1])}`, {
    headers: { Authorization: `Bearer ${token}` }, signal, redirect: "error",
  });
  if (!response.ok) throw new Error("File unavailable.");
  const blob = await response.blob();
  if (kind === "profile-images" && !/^image\/(jpeg|png)$/i.test(blob.type)) {
    throw new Error("Image unavailable.");
  }
  return blob;
}

export async function openPrivateFile(path: string) {
  try {
    const blob = await fetchUpload(path, "private-files");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = path.split("/").pop() || "download";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    alert("File unavailable. Please check your access.");
  }
}

export async function openOwnedDocument(id: number | string) {
  // Recheck ownership at click time, even for a result from an older search.
  const { document: doc } = await backendFetch("/documents/" + encodeURIComponent(id));
  if (doc.is_link) {
    const url = new URL(doc.external_link);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
    window.open(url.href, "_blank", "noopener,noreferrer");
  } else if (doc.file_path) {
    await openPrivateFile(doc.file_path);
  } else throw new Error("File unavailable");
}
