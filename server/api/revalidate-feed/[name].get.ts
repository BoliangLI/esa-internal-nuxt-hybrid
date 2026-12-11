const FEED_TAGS: Record<string, string[]> = {
  catalog: ["rev-shared", "rev-group-a", "rev-data"],
  pricing: ["rev-shared", "rev-group-b", "rev-data"],
  query: ["rev-shared", "rev-qs", "rev-data"],
  control: ["rev-control"],
};

export default defineEventHandler((event) => {
  const name = getRouterParam(event, "name") || "";
  const tags = FEED_TAGS[name];
  if (!tags) {
    setResponseStatus(event, 404);
    setResponseHeader(event, "Cache-Control", "private, no-store");
    return { error: `Unknown feed: ${name}` };
  }

  setResponseHeader(event, "Cache-Tag", tags.join(", "));
  const query = getQuery(event);
  return {
    feed: name,
    generationId: crypto.randomUUID().slice(0, 8),
    generatedAt: new Date().toISOString(),
    query,
    tags,
  };
});
