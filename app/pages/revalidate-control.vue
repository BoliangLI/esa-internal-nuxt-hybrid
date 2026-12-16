<script setup lang="ts">
const { data } = await useAsyncData('revalidate-control', async () => ({
  generationId: crypto.randomUUID().slice(0, 8),
}));
</script>

<template>
  <section class="space-y-4 border-t-2 pt-5" v-if="data" :data-isr-generation-id="data.generationId">
    <a class="underline" href="/revalidate">← Revalidate</a>
    <h1 class="text-xl font-semibold">Cache-Tag · revalidate-control</h1>
    <p>Generation ID · <code>{{ data.generationId }}</code></p>
  </section>
</template>
