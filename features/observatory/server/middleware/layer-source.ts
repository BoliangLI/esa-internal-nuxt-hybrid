export default defineEventHandler((event) => {
  if (getRequestURL(event).pathname !== "/api/layer-snapshot") return;
  event.context.layerSource = "observatory";
  setResponseHeader(event, "x-nuxt-layer", "observatory");
});
