<script setup lang="ts">
const route = useRoute();
const slug = computed(() => String(route.params.slug || "alpha"));

const SLUG_TAGS: Record<string, string[]> = {
  alpha: ["rev-shared", "rev-group-a", "rev-item-alpha", "rev-qs"],
  beta: ["rev-shared", "rev-group-b", "rev-item-beta"],
  control: ["rev-control"],
};

const tags = computed(() => SLUG_TAGS[slug.value] ?? ["rev-control"]);

const cacheTagHeader = useResponseHeader("Cache-Tag");
if (import.meta.server) {
  cacheTagHeader.value = tags.value.join(", ");
}

useHead({
  title: () => `Revalidate · /revalidate/${slug.value}`,
});

const queryString = computed(() => {
  const entries = Object.entries(route.query)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(",") : String(v ?? "")}`)
    .sort();
  return entries.join("&");
});

const { data } = await useAsyncData(
  `revalidate-detail-${slug.value}-${queryString.value}`,
  async () => ({
    slug: slug.value,
    generatedAt: new Date().toISOString(),
    generationId: crypto.randomUUID().slice(0, 8),
    query: { ...route.query },
    queryString: queryString.value,
    tags: tags.value,
  })
);
</script>

<template>
  <div class="space-y-6">
    <nav class="flex flex-wrap items-center gap-2 rounded-sm border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-mono text-xs">
      <NuxtLink no-prefetch to="/revalidate" class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
        /revalidate (Hub)
      </NuxtLink>
      <NuxtLink no-prefetch to="/revalidate/alpha" class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
        /revalidate/alpha
      </NuxtLink>
      <NuxtLink no-prefetch to="/revalidate/beta" class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
        /revalidate/beta
      </NuxtLink>
      <NuxtLink no-prefetch to="/revalidate/control" class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
        /revalidate/control
      </NuxtLink>
    </nav>

    <header class="border-t-2 border-[var(--ink)] pt-5">
      <div class="flex flex-wrap items-center gap-2">
        <span class="rounded-xs border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-medium text-orange-800">
          ISR · 60s TTL · Detail Node ({{ slug }})
        </span>
        <span class="font-mono text-xs text-[var(--ink-muted)]">
          tags: {{ tags.join(", ") }}
        </span>
      </div>
      <h1 class="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
        Revalidate Topology Node: /revalidate/{{ slug }}
      </h1>
    </header>

    <section
      class="grid gap-4 sm:grid-cols-3"
      :data-isr-generated-at="data?.generatedAt"
      :data-isr-generation-id="data?.generationId"
      :data-isr-query="data?.queryString"
    >
      <div class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          Generation ID
        </div>
        <div class="mt-1.5 font-mono text-sm font-semibold text-[var(--accent)]">
          {{ data?.generationId }}
        </div>
        <div class="mt-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
          {{ data?.generatedAt }}
        </div>
      </div>
      <div class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          QueryString
        </div>
        <div class="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
          {{ data?.queryString || "(none)" }}
        </div>
      </div>
      <div class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          Cache-Tag
        </div>
        <div class="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
          {{ tags.join(", ") }}
        </div>
      </div>
    </section>

    <ElapsedClock
      v-if="data?.generatedAt"
      :generated-at="data.generatedAt"
      :generation-id="data.generationId"
      :revalidate-seconds="60"
    />

    <IsrHeadersInspector :target-path="`/revalidate/${slug}`" />
  </div>
</template>
