<script setup lang="ts">
definePageMeta({ middleware: "layer-preview" });
const route = useRoute();
const { t } = useLocale();
const { data, status, error, refresh } = await useFetch("/api/layer-snapshot", { cache: "no-store" });
useHead({ title: computed(() => t("layers.title")) });
</script>

<template>
  <article class="space-y-6 border-t-2 border-[var(--ink)] pt-5">
    <header>
      <h1 class="text-2xl font-semibold">{{ t("layers.title") }}</h1>
      <p class="mt-2 max-w-2xl text-sm text-[var(--ink-secondary)]">{{ t("layers.intro") }}</p>
    </header>
    <NuxtLink to="/layers?enter=1" class="underline">{{ t("layers.guard") }}</NuxtLink>
    <p v-if="route.query.via === 'middleware'" role="status">{{ t("layers.redirected") }}</p>
    <div class="space-y-3 rounded-sm border border-[var(--border)] p-5">
      <dl v-if="data" class="space-y-2">
        <dt>{{ t("layers.source") }}</dt><dd class="font-mono">{{ data.source }}</dd>
        <dt>{{ t("layers.generated") }}</dt><dd class="font-mono">{{ data.generatedAt }}</dd>
      </dl>
      <p v-if="error" role="alert">{{ t("layers.error") }}</p>
      <button type="button" class="rounded-sm border px-3 py-2" :disabled="status === 'pending'" @click="refresh()">{{ t("layers.refresh") }}</button>
    </div>
  </article>
</template>
