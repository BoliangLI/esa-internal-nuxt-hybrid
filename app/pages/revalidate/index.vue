<script setup lang="ts">
const { locale } = useLocale();
const isZh = computed(() => locale.value === "zh");

useHead({
  title: "Revalidate · Complex Multi-Node ISR Matrix (Nuxt / Nitro)",
});

const HUB_TAGS = "revalidate-demo, rev-shared, rev-hub";

const cacheTagHeader = useResponseHeader("Cache-Tag");
if (import.meta.server) {
  cacheTagHeader.value = HUB_TAGS;
}

const { data } = await useAsyncData("revalidate-hub-snapshot", async () => ({
  generatedAt: new Date().toISOString(),
  generationId: crypto.randomUUID().slice(0, 8),
}));

interface ActionRecord {
  id: number;
  label: string;
  endpoint: string;
  status: number;
  ok: boolean;
  latencyMs: number;
  at: string;
  payload: unknown;
}

interface MatrixNodeDef {
  id: string;
  label: string;
  url: string;
  kind: "html" | "json";
  tags: string;
}

interface MatrixSnapshot {
  status: number;
  generationId: string | null;
  cacheStatus: string | null;
  age: string | null;
  changed: boolean | null;
}

const MATRIX_NODES: MatrixNodeDef[] = [
  { id: "hub", label: "Hub Page", url: "/revalidate", kind: "html", tags: HUB_TAGS },
  { id: "alpha", label: "Detail Alpha", url: "/revalidate/alpha", kind: "html", tags: "rev-shared, rev-group-a, rev-item-alpha, rev-qs" },
  { id: "alpha-qs1", label: "Alpha (?tab=summary)", url: "/revalidate/alpha?tab=summary&v=1", kind: "html", tags: "rev-shared, rev-group-a, rev-item-alpha, rev-qs" },
  { id: "alpha-qs2", label: "Alpha (?tab=detail)", url: "/revalidate/alpha?tab=detail&v=2", kind: "html", tags: "rev-shared, rev-group-a, rev-item-alpha, rev-qs" },
  { id: "beta", label: "Detail Beta", url: "/revalidate/beta", kind: "html", tags: "rev-shared, rev-group-b, rev-item-beta" },
  { id: "control", label: "Control Page", url: "/revalidate/control", kind: "html", tags: "rev-control (isolated)" },
  { id: "feed-catalog", label: "Feed Catalog", url: "/api/revalidate-feed/catalog", kind: "json", tags: "rev-shared, rev-group-a, rev-data" },
  { id: "feed-pricing", label: "Feed Pricing", url: "/api/revalidate-feed/pricing", kind: "json", tags: "rev-shared, rev-group-b, rev-data" },
  { id: "feed-qs-cn", label: "Feed Query (cn)", url: "/api/revalidate-feed/query?region=cn&v=1", kind: "json", tags: "rev-shared, rev-qs, rev-data" },
  { id: "feed-qs-us", label: "Feed Query (us)", url: "/api/revalidate-feed/query?region=us&v=2", kind: "json", tags: "rev-shared, rev-qs, rev-data" },
  { id: "feed-control", label: "Feed Control", url: "/api/revalidate-feed/control", kind: "json", tags: "rev-control (isolated)" },
];

const token = ref("local-purge-token");
const autoProbe = ref(true);
const busyKey = ref<string | null>(null);
const matrixProbing = ref(false);
const matrix = ref<Record<string, MatrixSnapshot>>({});
const logs = ref<ActionRecord[]>([]);
const latest = computed(() => logs.value[0] ?? null);

function reloadPage() {
  window.location.reload();
}

async function probeAllNodes() {
  matrixProbing.value = true;
  try {
    const entries = await Promise.all(
      MATRIX_NODES.map(async (node) => {
        const res = await fetch(node.url, {
          method: "GET",
          cache: "no-store",
          credentials: "omit",
        });
        const text = await res.text();
        let generationId: string | null = null;
        if (node.kind === "json") {
          try {
            const json = JSON.parse(text) as { generationId?: string };
            generationId = json.generationId ?? null;
          } catch {
            // ignore
          }
        } else {
          generationId = text.match(/data-isr-generation-id="([^"]+)"/)?.[1] ?? null;
        }
        const cacheStatus =
          [res.headers.get("x-site-cache-status"), res.headers.get("x-esa-cache")]
            .filter(Boolean)
            .join(" / ") || null;
        return [
          node.id,
          { status: res.status, generationId, cacheStatus, age: res.headers.get("age") },
        ] as const;
      })
    );
    const next: Record<string, MatrixSnapshot> = {};
    for (const [id, snap] of entries) {
      const old = matrix.value[id];
      const changed =
        old && old.generationId && snap.generationId
          ? old.generationId !== snap.generationId
          : null;
      next[id] = { ...snap, changed };
    }
    matrix.value = next;
  } finally {
    matrixProbing.value = false;
  }
}

async function triggerRevalidate(
  key: string,
  label: string,
  endpoint: string,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {}
) {
  busyKey.value = key;
  const start = performance.now();
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      headers: {
        "Content-Type": "application/json",
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let payload: unknown = text;
    try {
      payload = JSON.parse(text);
    } catch {
      // keep raw text
    }
    logs.value = [
      {
        id: (logs.value[0]?.id ?? 0) + 1,
        label,
        endpoint,
        status: res.status,
        ok: res.ok,
        latencyMs: Math.round(performance.now() - start),
        at: new Date().toISOString(),
        payload,
      },
      ...logs.value,
    ].slice(0, 12);

    if (res.ok && autoProbe.value) {
      window.dispatchEvent(new Event("esa-isr-probe"));
      void probeAllNodes();
    }
  } catch (err) {
    logs.value = [
      {
        id: (logs.value[0]?.id ?? 0) + 1,
        label,
        endpoint,
        status: 0,
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        at: new Date().toISOString(),
        payload: { error: err instanceof Error ? err.message : String(err) },
      },
      ...logs.value,
    ].slice(0, 12);
  } finally {
    busyKey.value = null;
  }
}
</script>

<template>
  <div class="space-y-8">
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
          ISR · 60s TTL · Complex Multi-Node Topology
        </span>
        <span class="font-mono text-xs text-[var(--ink-muted)]">
          shared: rev-shared · groups: rev-group-a / rev-group-b · control: rev-control
        </span>
      </div>
      <h1 class="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
        {{ isZh ? "复杂多节点按需缓存刷新 (Nuxt / Nitro)" : "Complex Multi-Node Revalidation (Nuxt / Nitro)" }}
      </h1>
      <p class="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
        {{
          isZh
            ? "覆盖共享 Tag 关联多页面、_payload.json 伴随数据、多个 Nitro 缓存接口、带 QueryString 的 URL 变体、批量多 Tag/多 URL 刷新与对照组隔离。"
            : "Covers shared-tag fan-out across pages, _payload.json companion routes, cached Nitro APIs, QueryString URL variants, batch multi-tag/multi-path purges, and control-group isolation."
        }}
      </p>
    </header>

    <section
      class="grid gap-4 sm:grid-cols-3"
      :data-isr-generated-at="data?.generatedAt"
      :data-isr-generation-id="data?.generationId"
    >
      <div class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          {{ isZh ? "缓存快照时间 (UTC)" : "Cached Snapshot (UTC)" }}
        </div>
        <div class="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
          {{ data?.generatedAt }}
        </div>
      </div>
      <div class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          {{ isZh ? "生成批次 ID" : "Generation ID" }}
        </div>
        <div class="mt-1.5 font-mono text-sm font-semibold text-[var(--accent)]">
          {{ data?.generationId }}
        </div>
      </div>
      <div class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          {{ isZh ? "缓存标签" : "Hub Cache-Tag" }}
        </div>
        <div class="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
          {{ HUB_TAGS }}
        </div>
      </div>
    </section>

    <ElapsedClock
      v-if="data?.generatedAt"
      :generated-at="data.generatedAt"
      :generation-id="data.generationId"
      :revalidate-seconds="60"
    />

    <section class="rounded-sm border border-[var(--border)] bg-[var(--surface)]">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
        <div>
          <h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ isZh ? "多节点拓扑与刷新控制台" : "Multi-Node Topology & Revalidation Workbench" }}
          </h2>
        </div>
        <div class="flex items-center gap-2.5">
          <label class="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-[var(--ink-secondary)]">
            <input v-model="autoProbe" type="checkbox" class="accent-[var(--accent)]">
            {{ isZh ? "自动探测" : "Auto-probe" }}
          </label>
          <button
            type="button"
            :disabled="matrixProbing"
            class="cursor-pointer rounded-sm bg-[var(--accent)] px-3 py-1.5 font-mono text-xs font-medium text-white disabled:opacity-50"
            @click="probeAllNodes"
          >
            {{ matrixProbing ? "..." : isZh ? "探测全部 11 个节点" : "Probe All 11 Nodes" }}
          </button>
          <button
            type="button"
            class="cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--ink)]"
            @click="reloadPage"
          >
            {{ isZh ? "刷新页面" : "Reload" }}
          </button>
        </div>
      </div>

      <div class="border-b border-[var(--border)] px-5 py-4 overflow-x-auto">
        <table class="w-full border-collapse text-left font-mono text-[11px]">
          <thead>
            <tr class="border-b border-[var(--border)] text-[var(--ink-muted)]">
              <th class="py-1.5 pr-3">Node</th>
              <th class="py-1.5 pr-3">URL</th>
              <th class="py-1.5 pr-3">Tags</th>
              <th class="py-1.5 pr-3">Snapshot ID</th>
              <th class="py-1.5 pr-3">Cache / Age</th>
              <th class="py-1.5 text-right">Delta</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border)] text-[var(--ink-secondary)]">
            <tr v-for="node in MATRIX_NODES" :key="node.id">
              <td class="whitespace-nowrap py-1.5 pr-3 font-semibold text-[var(--ink)]">{{ node.label }}</td>
              <td class="whitespace-nowrap py-1.5 pr-3">{{ node.url }}</td>
              <td class="py-1.5 pr-3 text-[10px] text-[var(--ink-muted)]">{{ node.tags }}</td>
              <td class="whitespace-nowrap py-1.5 pr-3 font-semibold text-[var(--accent)]">
                {{ matrix[node.id]?.generationId ?? "--" }}
              </td>
              <td class="whitespace-nowrap py-1.5 pr-3">
                {{ matrix[node.id] ? `${matrix[node.id]?.cacheStatus ?? "--"} / ${matrix[node.id]?.age ?? "--"}s` : "--" }}
              </td>
              <td class="whitespace-nowrap py-1.5 text-right">
                <span v-if="matrix[node.id]?.changed === true" class="rounded-xs bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">REFRESHED</span>
                <span v-else-if="matrix[node.id]?.changed === false" class="text-[var(--ink-muted)]">UNCHANGED</span>
                <span v-else>--</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="grid gap-4 p-5 md:grid-cols-2">
        <div class="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
          <div>
            <span class="rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
              1 · @alicloud-esa/functions
            </span>
          </div>
          <div class="mt-3 flex flex-col gap-2">
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm bg-emerald-700 px-3 py-1.5 text-left font-mono text-xs font-medium text-white disabled:opacity-50"
              @click="triggerRevalidate('fn-group-a', 'revalidateByTag(rev-group-a)', '/api/revalidate/functions', { mode: 'tag', tag: 'rev-group-a' })"
            >
              revalidateByTag('rev-group-a') [Group A]
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm bg-[var(--ink)] px-3 py-1.5 text-left font-mono text-xs font-medium text-white disabled:opacity-50"
              @click="triggerRevalidate('fn-shared', 'revalidateByTag(rev-shared)', '/api/revalidate/functions', { mode: 'tag', tag: 'rev-shared' })"
            >
              revalidateByTag('rev-shared') [Fan-Out All]
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-left font-mono text-xs font-medium text-emerald-900 disabled:opacity-50"
              @click="triggerRevalidate('fn-batch-tags', 'Batch Tags [rev-group-a, rev-group-b]', '/api/revalidate/functions', { mode: 'tag', tags: ['rev-group-a', 'rev-group-b'] })"
            >
              Batch Tags: ['rev-group-a', 'rev-group-b']
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm border border-emerald-200 bg-white px-3 py-1.5 text-left font-mono text-xs font-medium text-emerald-900 disabled:opacity-50"
              @click="triggerRevalidate('fn-batch-paths', 'Batch Paths [alpha, beta, catalog]', '/api/revalidate/functions', { mode: 'path', paths: ['/revalidate/alpha', '/revalidate/beta', '/api/revalidate-feed/catalog'] })"
            >
              Batch Paths: [alpha, beta, catalog]
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left font-mono text-xs font-medium text-[var(--ink)] disabled:opacity-50"
              @click="triggerRevalidate('fn-qs', 'Query URL ?region=cn&v=1', '/api/revalidate/functions', { mode: 'path', path: '/api/revalidate-feed/query?region=cn&v=1' })"
            >
              Query URL: /api/revalidate-feed/query?region=cn&amp;v=1
            </button>
          </div>
        </div>

        <div class="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
          <div>
            <span class="rounded-xs border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
              2 · POST /__esa_revalidate
            </span>
            <label class="mt-3 block">
              <span class="font-mono text-[11px] text-[var(--ink-muted)]">x-revalidate-token</span>
              <input v-model="token" type="text" class="mt-1 w-full rounded-sm border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--ink)]">
            </label>
          </div>
          <div class="mt-3 flex flex-col gap-2">
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm bg-amber-700 px-3 py-1.5 text-left font-mono text-xs font-medium text-white disabled:opacity-50"
              @click="triggerRevalidate('ep-batch-tags', '/__esa_revalidate { tags: [rev-group-a, rev-group-b] }', '/__esa_revalidate', { tags: ['rev-group-a', 'rev-group-b'] }, { 'x-revalidate-token': token })"
            >
              { tags: ['rev-group-a', 'rev-group-b'] }
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm border border-amber-200 bg-amber-50 px-3 py-1.5 text-left font-mono text-xs font-medium text-amber-900 disabled:opacity-50"
              @click="triggerRevalidate('ep-batch-paths', '/__esa_revalidate { paths: [alpha, beta] }', '/__esa_revalidate', { paths: ['/revalidate/alpha', '/revalidate/beta'] }, { 'x-revalidate-token': token })"
            >
              { paths: ['/revalidate/alpha', '/revalidate/beta'] }
            </button>
          </div>
        </div>
      </div>

      <div v-if="latest" class="border-t border-[var(--border)] px-5 py-4">
        <div class="font-mono text-xs font-semibold text-[var(--ink)]">
          HTTP {{ latest.status }} · {{ latest.label }} ({{ latest.latencyMs }} ms)
        </div>
        <pre class="mt-2 overflow-x-auto rounded-sm border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px]">{{ JSON.stringify(latest.payload, null, 2) }}</pre>
      </div>
    </section>

    <IsrHeadersInspector target-path="/revalidate" />
  </div>
</template>
