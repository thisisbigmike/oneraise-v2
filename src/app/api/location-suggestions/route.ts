type PhotonFeature = {
  properties?: {
    name?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country?: string;
  };
};

function placeLabel(properties: NonNullable<PhotonFeature["properties"]>): string | null {
  const city = properties.city || properties.town || properties.village || properties.name;
  const country = properties.country;
  const parts = [city, country].filter((part): part is string => Boolean(part?.trim()));
  const unique = parts.filter((part, index) => parts.findIndex((value) => value.toLowerCase() === part.toLowerCase()) === index);
  return unique.length ? unique.join(", ") : null;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 3 || query.length > 100) return Response.json({ suggestions: [] });

  try {
    const endpoint = new URL("https://photon.komoot.io/api/");
    endpoint.searchParams.set("q", query);
    endpoint.searchParams.set("limit", "6");
    endpoint.searchParams.set("lang", "en");
    const response = await fetch(endpoint, {
      headers: { "User-Agent": "OneRaise/1.0 (creator campaign location suggestions)" },
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return Response.json({ suggestions: [] });
    const result = await response.json() as { features?: PhotonFeature[] };
    const suggestions = [...new Set((result.features ?? [])
      .map((feature) => feature.properties ? placeLabel(feature.properties) : null)
      .filter((label): label is string => Boolean(label)))].slice(0, 5);
    return Response.json({ suggestions }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return Response.json({ suggestions: [] });
  }
}
