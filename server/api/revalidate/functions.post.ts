import { revalidateByPath, revalidateByTag } from "@alicloud-esa/functions";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store, max-age=0");

  const rawBody = await readBody<{
    mode?: "tag" | "path";
    tag?: string;
    tags?: string[];
    path?: string;
    paths?: string[];
  }>(event).catch(() => undefined);
  const body = rawBody ?? {};

  const mode = body.mode ?? "tag";
  const tagInput =
    Array.isArray(body.tags) && body.tags.length > 0
      ? body.tags.map((item) => String(item).trim()).filter(Boolean)
      : (body.tag || "revalidate-demo").trim();
  const pathInput =
    Array.isArray(body.paths) && body.paths.length > 0
      ? body.paths.map((item) => String(item).trim()).filter(Boolean)
      : (body.path || "/revalidate").trim();

  const result =
    mode === "path"
      ? await revalidateByPath(pathInput)
      : await revalidateByTag(tagInput);

  return {
    ok: true,
    method: "@alicloud-esa/functions",
    mode,
    target: mode === "path" ? pathInput : tagInput,
    result,
    timestamp: new Date().toISOString(),
  };
});
