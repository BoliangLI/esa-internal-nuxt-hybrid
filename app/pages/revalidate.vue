<script setup lang="ts">
const { locale } = useLocale();
const isZh = computed(() => locale.value === "zh");

useHead({
  title: "Revalidate · ESA Nuxt Hybrid Rendering Template",
});

const DEMO_TAG = "revalidate-demo";
const DEMO_PATH = "/revalidate";

const cacheTagHeader = useResponseHeader("Cache-Tag");
if (import.meta.server) {
  cacheTagHeader.value = DEMO_TAG;
}

const { data } = await useAsyncData("revalidate-snapshot", async () => {
  const generatedAt = new Date().toISOString();
  const generationId = crypto.randomUUID().slice(0, 8);
  return { generatedAt, generationId };
});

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

const token = ref("local-purge-token");
const autoProbe = ref(true);
const busyKey = ref<string | null>(null);
const logs = ref<ActionRecord[]>([]);
const latest = computed(() => logs.value[0] ?? null);

function reloadPage() {
  window.location.reload();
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
    <header class="border-t-2 border-[var(--ink)] pt-5">
      <div class="flex flex-wrap items-center gap-2">
        <span class="rounded-xs border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-medium text-orange-800">
          ISR · 60s TTL · On-Demand Revalidate
        </span>
        <span class="font-mono text-xs text-[var(--ink-muted)]">
          routeRules: { &apos;/revalidate/**&apos;: { isr: 60 } } · tag: revalidate-demo
        </span>
      </div>
      <h1 class="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
        {{ isZh ? "按需缓存刷新测试 (Nuxt / Nitro)" : "On-Demand Cache Revalidation (Nuxt / Nitro)" }}
      </h1>
      <p class="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
        {{
          isZh
            ? "当前路由配置了 60 秒 ISR 缓存并携带 Cache-Tag: revalidate-demo。点击下方按钮测试 Nuxt/Nitro 支持的全部刷新方式（@alicloud-esa/functions 与 POST /__esa_revalidate，支持按 Tag 与按 Path 联动失效 _payload.json）。"
            : "This route is cached for 60 seconds via Nitro ISR with Cache-Tag: revalidate-demo. Trigger every supported Nuxt/Nitro invalidation method below (@alicloud-esa/functions and POST /__esa_revalidate, including automatic _payload.json co-invalidation)."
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
          {{ isZh ? "缓存策略" : "Cache Policy" }}
        </div>
        <div class="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
          60s TTL · tag: revalidate-demo
        </div>
      </div>
    </section>

    <ElapsedClock
      v-if="data?.generatedAt"
      :generated-at="data.generatedAt"
      :revalidate-seconds="60"
    />

    <section class="rounded-sm border border-[var(--border)] bg-[var(--surface)]">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
        <div>
          <h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{
              isZh
                ? "按需刷新控制台（覆盖 Nuxt / Nitro 全部刷新方式）"
                : "On-Demand Revalidation Workbench (All Nuxt / Nitro Methods)"
            }}
          </h2>
          <p class="mt-1 mb-0 text-xs text-[var(--ink-secondary)]">
            {{
              isZh
                ? "点击按钮触发刷新后，可自动探测 GET /revalidate 验证 X-ESA-Cache: MISS 与新快照 ID。"
                : "Trigger any method below; auto-probe immediately re-fetches GET /revalidate to verify X-ESA-Cache: MISS and the new Snapshot ID."
            }}
          </p>
        </div>
        <div class="flex items-center gap-2.5">
          <label class="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-[var(--ink-secondary)]">
            <input v-model="autoProbe" type="checkbox" class="accent-[var(--accent)]" />
            {{ isZh ? "刷新后自动探测" : "Auto-probe" }}
          </label>
          <button
            type="button"
            class="cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
            @click="reloadPage"
          >
            {{ isZh ? "刷新当前页面" : "Reload Page" }}
          </button>
        </div>
      </div>

      <div class="grid gap-4 p-5 md:grid-cols-2">
        <!-- 1. @alicloud-esa/functions -->
        <div class="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                1 · @alicloud-esa/functions
              </span>
              <span class="font-mono text-[11px] text-[var(--ink-muted)]">
                POST /api/revalidate/functions
              </span>
            </div>
            <p class="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {{
                isZh
                  ? "在 Nitro Server Route 中调用 revalidateByTag / revalidateByPath，按路径刷新时会自动联动清理 /revalidate/_payload.json。"
                  : "Invokes revalidateByTag / revalidateByPath inside a Nitro API route; path invalidation also purges /revalidate/_payload.json."
              }}
            </p>
          </div>
          <div class="mt-4 flex flex-col gap-2">
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm bg-emerald-700 px-3 py-2 text-left font-mono text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              @click="
                triggerRevalidate(
                  'fn-tag',
                  '@alicloud-esa/functions · revalidateByTag(revalidate-demo)',
                  '/api/revalidate/functions',
                  { mode: 'tag', tag: DEMO_TAG }
                )
              "
            >
              {{ busyKey === "fn-tag" ? "..." : `revalidateByTag('${DEMO_TAG}')` }}
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-left font-mono text-xs font-medium text-emerald-900 transition-colors hover:border-emerald-400 disabled:opacity-50"
              @click="
                triggerRevalidate(
                  'fn-path',
                  '@alicloud-esa/functions · revalidateByPath(/revalidate)',
                  '/api/revalidate/functions',
                  { mode: 'path', path: DEMO_PATH }
                )
              "
            >
              {{ busyKey === "fn-path" ? "..." : `revalidateByPath('${DEMO_PATH}')` }}
            </button>
          </div>
        </div>

        <!-- 2. POST /__esa_revalidate -->
        <div class="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="rounded-xs border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                2 · POST /__esa_revalidate
              </span>
              <span class="font-mono text-[11px] text-[var(--ink-muted)]">
                Built-in Endpoint
              </span>
            </div>
            <p class="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {{
                isZh
                  ? "直接请求 Nitro 插件挂载的内置端点 POST /__esa_revalidate，需在请求头携带 x-revalidate-token（对应运行时 ESA_REVALIDATE_TOKEN）。"
                  : "Calls the built-in POST /__esa_revalidate endpoint mounted by the ESA Nitro preset using the x-revalidate-token header."
              }}
            </p>
            <label class="mt-3 block">
              <span class="block font-mono text-[11px] text-[var(--ink-muted)]">
                x-revalidate-token (ESA_REVALIDATE_TOKEN)
              </span>
              <input
                v-model="token"
                type="text"
                class="mt-1 w-full rounded-sm border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>
          <div class="mt-4 flex flex-col gap-2">
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm bg-[var(--ink)] px-3 py-2 text-left font-mono text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              @click="
                triggerRevalidate(
                  'ep-tag',
                  '/__esa_revalidate · tags: [revalidate-demo]',
                  '/__esa_revalidate',
                  { tags: [DEMO_TAG] },
                  { 'x-revalidate-token': token }
                )
              "
            >
              {{ busyKey === "ep-tag" ? "..." : `POST /__esa_revalidate { tags: ['${DEMO_TAG}'] }` }}
            </button>
            <button
              type="button"
              :disabled="busyKey !== null"
              class="w-full cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--ink)] disabled:opacity-50"
              @click="
                triggerRevalidate(
                  'ep-path',
                  '/__esa_revalidate · paths: [/revalidate]',
                  '/__esa_revalidate',
                  { paths: [DEMO_PATH] },
                  { 'x-revalidate-token': token }
                )
              "
            >
              {{ busyKey === "ep-path" ? "..." : `POST /__esa_revalidate { paths: ['${DEMO_PATH}'] }` }}
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="latest"
        class="border-t border-[var(--border)] px-5 py-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span
              class="rounded-xs border px-1.5 py-0.5 text-[11px] font-semibold"
              :class="
                latest.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              "
            >
              HTTP {{ latest.status || "ERR" }}
            </span>
            <strong class="text-[var(--ink)]">{{ latest.label }}</strong>
            <span class="text-[var(--ink-muted)]">
              ({{ latest.endpoint }} · {{ latest.latencyMs }} ms)
            </span>
          </div>
          <button
            type="button"
            class="cursor-pointer font-mono text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            @click="logs = []"
          >
            {{ isZh ? "清空日志" : "Clear log" }}
          </button>
        </div>
        <pre class="mt-2.5 overflow-x-auto rounded-sm border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ink)]">{{ JSON.stringify(latest.payload, null, 2) }}</pre>
        <div
          v-if="logs.length > 1"
          class="mt-3 space-y-1 font-mono text-[11px] text-[var(--ink-muted)]"
        >
          <div
            v-for="item in logs.slice(1)"
            :key="item.id"
            class="flex flex-wrap items-center gap-2"
          >
            <span>#{{ item.id }}</span>
            <span>{{ item.at.slice(11, 23) }}</span>
            <span :class="item.ok ? 'text-emerald-700' : 'text-red-700'">
              {{ item.status || "ERR" }}
            </span>
            <span class="text-[var(--ink-secondary)]">{{ item.label }}</span>
            <span>{{ item.latencyMs }} ms</span>
          </div>
        </div>
      </div>
    </section>

    <IsrHeadersInspector target-path="/revalidate" />
  </div>
</template>
