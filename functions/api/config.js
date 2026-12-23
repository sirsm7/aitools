const RESPONSE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "X-Content-Type-Options": "nosniff"
};

export async function onRequestGet(context) {
  const env = context && context.env ? context.env : {};
  const gasEndpointUrl = typeof env.GAS_ENDPOINT_URL === "string"
    ? env.GAS_ENDPOINT_URL.trim()
    : "";

  if (!gasEndpointUrl) {
    return new Response(
      JSON.stringify({
        status: "error",
        error: "GAS_ENDPOINT_URL is not configured."
      }),
      {
        status: 500,
        headers: RESPONSE_HEADERS
      }
    );
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(gasEndpointUrl);
  } catch {
    return new Response(
      JSON.stringify({
        status: "error",
        error: "GAS_ENDPOINT_URL is not a valid URL."
      }),
      {
        status: 500,
        headers: RESPONSE_HEADERS
      }
    );
  }

  if (parsedUrl.protocol !== "https:") {
    return new Response(
      JSON.stringify({
        status: "error",
        error: "GAS_ENDPOINT_URL must use HTTPS."
      }),
      {
        status: 500,
        headers: RESPONSE_HEADERS
      }
    );
  }

  const payload = {
    GAS_ENDPOINT_URL: gasEndpointUrl,
    CACHE_TTL_MS: 300000,
    DB_NAME: "SchoolDashboardDB",
    DB_VERSION: 1,
    STORE_NAME: "teachers_data"
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: RESPONSE_HEADERS
  });
}