import { revalidateByPath, revalidateByTag } from "@alicloud-esa/functions";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store, max-age=0");

  const rawBody = await readBody<{
    mode?: "tag" | "path";
    tag?: string;
    path?: string;
  }>(event).catch(() => undefined);
  const body = rawBody ?? {};

  const mode = body.mode ?? "tag";
  const tag = (body.tag || "revalidate-demo").trim();
  const targetPath = (body.path || "/revalidate").trim();

  const result =
    mode === "path"
      ? await revalidateByPath(targetPath)
      : await revalidateByTag(tag);

  return {
    ok: true,
    method: "@alicloud-esa/functions",
    mode,
    target: mode === "path" ? targetPath : tag,
    result,
    timestamp: new Date().toISOString(),
  };
});
