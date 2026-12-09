export default defineEventHandler((event) => ({
  generatedAt: new Date().toISOString(),
  source: event.context.layerSource as string,
}));
