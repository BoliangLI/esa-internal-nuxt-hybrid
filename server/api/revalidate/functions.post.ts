import { revalidateByPath, revalidateByTag } from "@alicloud-esa/functions";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store, max-age=0");

  const body = await readBody<{ mode?: string }>(event);
  if (body?.mode !== "path" && body?.mode !== "tag") {
    throw createError({ statusCode: 400, statusMessage: "Expected path or tag" });
  }
  const result = body.mode === "path"
    ? await revalidateByPath("/revalidate")
    : await revalidateByTag("revalidate-demo");
  return { ok: true, result };
});
