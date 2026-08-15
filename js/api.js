// Thin wrapper around fetch: adds the JSON content type, attaches the
// stored JWT if present, and throws a readable error on failure.
const api = {
  async request(path, { method = "GET", body, auth = true } = {}) {
    const headers = { "Content-Type": "application/json" };

    if (auth) {
      const token = localStorage.getItem("ambutrack_token");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }

    const res = await fetch(`${window.APP_CONFIG.API_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      // no JSON body
    }

    if (!res.ok) {
      throw new Error((data && data.message) || `Request failed (${res.status})`);
    }

    return data;
  },

  get(path) {
    return this.request(path, { method: "GET" });
  },
  post(path, body, opts = {}) {
    return this.request(path, { method: "POST", body, ...opts });
  },
  patch(path, body) {
    return this.request(path, { method: "PATCH", body });
  },
};
