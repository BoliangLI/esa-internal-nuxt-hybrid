<script setup lang="ts">
import staticArchitecture from "~/assets/images/static-architecture.png";

const { t } = useLocale();

useHead({
  title: computed(() => t("image.pageTitle")),
});

const remoteImageUrl =
  "https://zos.alipayobjects.com/rmsportal/jkjgkEfvpUPVyRjUImniVslZfWPnJuuZ.png";
// Keep IPX input site-relative on both SSR and client hydration.
const staticImageSrc = new URL(staticArchitecture, "http://localhost").pathname;
const publicImageSrc = "/images/public-horizon.png";

const STATIC_ORIGINAL_BYTES = 846722;
const PUBLIC_ORIGINAL_BYTES = 853227;

const resizeVariants = [
  { id: "img-resize-64", key: "resize64" as const, labelKey: "image.resize.tier1" as const, width: 64, height: 40 },
  { id: "img-resize-256", key: "resize256" as const, labelKey: "image.resize.tier2" as const, width: 256, height: 160 },
  { id: "img-resize-640", key: "resize640" as const, labelKey: "image.resize.tier3" as const, width: 640, height: 400 },
];

const qualityVariants = [
  { id: "img-quality-5", key: "quality5" as const, labelKey: "image.quality.tierLow" as const, quality: 5 },
  { id: "img-quality-50", key: "quality50" as const, labelKey: "image.quality.tierMid" as const, quality: 50 },
  { id: "img-quality-95", key: "quality95" as const, labelKey: "image.quality.tierHigh" as const, quality: 95 },
];

type TelemetryKey =
  | "remote"
  | "static"
  | "relative"
  | "resize64"
  | "resize256"
  | "resize640"
  | "quality5"
  | "quality50"
  | "quality95";

interface TelemetryState {
  status: "loading" | "loaded" | "failed";
  dimensions: string;
  rendered: string;
  sizeSummary: string;
  url: string;
}

function emptyState(): TelemetryState {
  return { status: "loading", dimensions: "", rendered: "--", sizeSummary: "--", url: "--" };
}

const telemetry = reactive<Record<TelemetryKey, TelemetryState>>({
  remote: emptyState(),
  static: emptyState(),
  relative: emptyState(),
  resize64: emptyState(),
  resize256: emptyState(),
  resize640: emptyState(),
  quality5: emptyState(),
  quality50: emptyState(),
  quality95: emptyState(),
});

const resizeMode = ref<"actual" | "equal">("actual");
const zoomQuality = ref(false);

const activeBtnClass =
  "cursor-pointer rounded-xs bg-[var(--ink)] px-2.5 py-1 font-medium text-white transition-colors";
const inactiveBtnClass =
  "cursor-pointer rounded-xs px-2.5 py-1 font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink)]";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function shortMime(mime: string | null): string {
  if (!mime) return "";
  const clean = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  return clean.startsWith("image/") ? clean.slice(6).toUpperCase() : clean;
}

function formatDecoded(state: TelemetryState) {
  if (state.status === "loaded") return state.dimensions;
  if (state.status === "failed") return t("image.telemetry.failed");
  return t("image.telemetry.loading");
}

const fetchedByKey: Partial<Record<TelemetryKey, string>> = {};

async function resolveSize(
  key: TelemetryKey,
  el: HTMLImageElement,
  raw: string,
  display: string,
  originalBytes?: number,
) {
  if (!display || fetchedByKey[key] === display) return;
  fetchedByKey[key] = display;

  let bytes = 0;
  let mime = "";

  const entries = performance.getEntriesByName(raw) as PerformanceResourceTiming[];
  const latest = entries[entries.length - 1];
  if (latest) {
    bytes = latest.decodedBodySize || latest.encodedBodySize || latest.transferSize || 0;
    mime = (latest as PerformanceResourceTiming & { contentType?: string }).contentType || "";
  }

  if (display.startsWith("/")) {
    try {
      const res = await fetch(display, { cache: "force-cache" });
      if (res.ok) {
        mime = res.headers.get("content-type") || mime;
        const blob = await res.blob();
        if (blob.size > 0) {
          bytes = blob.size;
          if (typeof createImageBitmap === "function") {
            try {
              const bitmap = await createImageBitmap(blob);
              const bw = bitmap.width;
              const bh = bitmap.height;
              bitmap.close?.();
              if (bw > 0 && bh > 0) {
                const density =
                  el.naturalWidth > 0
                    ? Math.round((bw / el.naturalWidth) * 10) / 10
                    : 1;
                telemetry[key].dimensions =
                  density > 1.05
                    ? `${bw} × ${bh}px (${density}× srcSet)`
                    : `${bw} × ${bh}px`;
              }
            } catch {
              // Keep img.naturalWidth fallback
            }
          }
        } else {
          const headerLen = Number(res.headers.get("content-length") || "0");
          if (headerLen > 0) bytes = headerLen;
        }
      }
    } catch {
      // Keep performance timing fallback
    }
  }

  const parts: string[] = [];
  const fmt = shortMime(mime);
  if (fmt) parts.push(fmt);
  if (bytes > 0) {
    let sizeText = formatBytes(bytes);
    if (originalBytes && bytes < originalBytes) {
      const pct = ((1 - bytes / originalBytes) * 100).toFixed(1);
      sizeText += ` (-${pct}%)`;
    }
    parts.push(sizeText);
  }
  telemetry[key].sizeSummary = parts.length > 0 ? parts.join(" · ") : "--";
}

function readImage(
  key: TelemetryKey,
  el: HTMLImageElement | null,
  originalBytes?: number,
) {
  if (!el) return;
  const raw = el.currentSrc || el.getAttribute("src") || "";
  let display = raw;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.origin === window.location.origin) {
      display = `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // Keep raw string
  }
  const rendered =
    el.clientWidth > 0
      ? `${Math.round(el.clientWidth)} × ${Math.round(el.clientHeight)}px`
      : "--";
  telemetry[key] = {
    status: el.naturalWidth > 0 ? "loaded" : "failed",
    dimensions:
      el.naturalWidth > 0 ? `${el.naturalWidth} × ${el.naturalHeight}px` : "",
    rendered,
    sizeSummary: telemetry[key].url === display ? telemetry[key].sizeSummary : "--",
    url: display,
  };
  if (el.naturalWidth > 0) {
    void resolveSize(key, el, raw, display, originalBytes);
  }
}

const imageTargets: Array<{ key: TelemetryKey; id: string; originalBytes?: number }> = [
  { key: "remote", id: "img-remote" },
  { key: "static", id: "img-static", originalBytes: STATIC_ORIGINAL_BYTES },
  { key: "relative", id: "img-relative", originalBytes: PUBLIC_ORIGINAL_BYTES },
  { key: "resize64", id: "img-resize-64", originalBytes: STATIC_ORIGINAL_BYTES },
  { key: "resize256", id: "img-resize-256", originalBytes: STATIC_ORIGINAL_BYTES },
  { key: "resize640", id: "img-resize-640", originalBytes: STATIC_ORIGINAL_BYTES },
  { key: "quality5", id: "img-quality-5", originalBytes: STATIC_ORIGINAL_BYTES },
  { key: "quality50", id: "img-quality-50", originalBytes: STATIC_ORIGINAL_BYTES },
  { key: "quality95", id: "img-quality-95", originalBytes: STATIC_ORIGINAL_BYTES },
];

function refreshRendered() {
  for (const item of imageTargets) {
    const img = document.getElementById(item.id) as HTMLImageElement | null;
    if (img && img.clientWidth > 0) {
      telemetry[item.key].rendered = `${Math.round(img.clientWidth)} × ${Math.round(img.clientHeight)}px`;
    }
  }
}

watch(resizeMode, () => {
  nextTick(() => {
    requestAnimationFrame(() => refreshRendered());
  });
});

function inspectAll() {
  for (const item of imageTargets) {
    const img = document.getElementById(item.id) as HTMLImageElement | null;
    if (!img) continue;
    if (img.complete && img.naturalWidth > 0) {
      readImage(item.key, img, item.originalBytes);
    } else {
      img.addEventListener("load", () => readImage(item.key, img, item.originalBytes), {
        once: true,
      });
      img.addEventListener("error", () => readImage(item.key, img, item.originalBytes), {
        once: true,
      });
    }
  }
}

onMounted(() => {
  inspectAll();
  window.addEventListener("resize", refreshRendered);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", refreshRendered);
});
</script>

<template>
  <div class="space-y-8">
    <header class="border-t-2 border-[var(--ink)] pt-5">
      <div class="flex flex-wrap items-center gap-2">
        <span class="rounded-xs border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-800">
          {{ t("image.badge") }}
        </span>
        <span class="font-mono text-xs text-[var(--ink-muted)]">
          {{ t("image.endpoint") }}
        </span>
      </div>
      <h1 class="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
        {{ t("image.heading") }}
      </h1>
      <p class="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
        {{ t("image.desc.part1") }}
        <code class="rounded-xs bg-[var(--surface-subtle)] px-1 py-0.5 text-xs">
          &lt;NuxtImg&gt;
        </code>
        {{ t("image.desc.part2") }}
        <code class="rounded-xs bg-[var(--surface-subtle)] px-1 py-0.5 text-xs">
          /_ipx
        </code>
        {{ t("image.desc.part3") }}
        <code class="rounded-xs bg-[var(--surface-subtle)] px-1 py-0.5 text-xs">
          app/assets/
        </code>{{ t("image.desc.part4") }}
        <code class="rounded-xs bg-[var(--surface-subtle)] px-1 py-0.5 text-xs">
          public/
        </code>{{ t("image.desc.part5") }}
      </p>
    </header>

    <section class="grid gap-6 lg:grid-cols-3">
      <article class="flex flex-col rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ t("image.card1.title") }}
          </span>
          <span class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
            image.domains
          </span>
        </div>
        <p class="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {{ t("image.card1.desc1") }}
          <code class="font-mono">image.domains</code>{{ t("image.card1.desc2") }}
          <code class="font-mono">/_ipx</code>{{ t("image.card1.desc3") }}
        </p>
        <div class="mt-3 overflow-hidden rounded-xs border border-[var(--border)] bg-[var(--bg)] aspect-[16/10]">
          <NuxtImg
            id="img-remote"
            :src="remoteImageUrl"
            :alt="t('image.card1.alt')"
            width="502"
            height="493"
            format="webp"
            quality="75"
            class="h-full w-full object-cover"
          />
        </div>
        <div class="mt-auto pt-3">
          <div class="space-y-1.5 rounded-xs border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 font-mono text-[11px]">
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.original") }}</span>
              <span class="text-[var(--ink-secondary)]">1004 × 986px · PNG</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.decoded") }}</span>
              <span class="text-[var(--ink)]">{{ formatDecoded(telemetry.remote) }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.rendered") }}</span>
              <span class="text-[var(--ink-secondary)]">{{ telemetry.remote.rendered }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.size") }}</span>
              <span class="text-[var(--ink)]">{{ telemetry.remote.sizeSummary }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.resolvedUrl") }}</span>
              <a
                :href="telemetry.remote.url"
                target="_blank"
                rel="noreferrer"
                class="min-w-0 truncate text-right text-[var(--accent)] no-underline hover:underline"
                :title="telemetry.remote.url"
              >
                {{ telemetry.remote.url }}
              </a>
            </div>
          </div>
        </div>
      </article>

      <article class="flex flex-col rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ t("image.card2.title") }}
          </span>
          <span class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
            app/assets/
          </span>
        </div>
        <p class="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {{ t("image.card2.desc1") }}
          <code class="font-mono">~/assets/images/static-architecture.png</code>
          {{ t("image.card2.desc2") }}
          <code class="font-mono">/_nuxt/</code>
          {{ t("image.card2.desc3") }}
        </p>
        <div class="mt-3 overflow-hidden rounded-xs border border-[var(--border)] bg-[var(--bg)] aspect-[16/10]">
          <NuxtImg
            id="img-static"
            :src="staticImageSrc"
            :alt="t('image.card2.alt')"
            width="640"
            height="400"
            format="webp"
            quality="75"
            class="h-full w-full object-cover"
          />
        </div>
        <div class="mt-auto pt-3">
          <div class="space-y-1.5 rounded-xs border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 font-mono text-[11px]">
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.original") }}</span>
              <span class="text-[var(--ink-secondary)]">1280 × 800px · 847 KB PNG</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.decoded") }}</span>
              <span class="text-[var(--ink)]">{{ formatDecoded(telemetry.static) }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.rendered") }}</span>
              <span class="text-[var(--ink-secondary)]">{{ telemetry.static.rendered }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.size") }}</span>
              <span class="text-[var(--ink)]">{{ telemetry.static.sizeSummary }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.resolvedUrl") }}</span>
              <a
                :href="telemetry.static.url"
                target="_blank"
                rel="noreferrer"
                class="min-w-0 truncate text-right text-[var(--accent)] no-underline hover:underline"
                :title="telemetry.static.url"
              >
                {{ telemetry.static.url }}
              </a>
            </div>
          </div>
        </div>
      </article>

      <article class="flex flex-col rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ t("image.card3.title") }}
          </span>
          <span class="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
            public/
          </span>
        </div>
        <p class="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {{ t("image.card3.desc1") }}
          <code class="font-mono">/images/public-horizon.png</code>
          {{ t("image.card3.desc2") }}
          <code class="font-mono">/_ipx</code>{{ t("image.card3.desc3") }}
        </p>
        <div class="mt-3 overflow-hidden rounded-xs border border-[var(--border)] bg-[var(--bg)] aspect-[16/10]">
          <NuxtImg
            id="img-relative"
            :src="publicImageSrc"
            :alt="t('image.card3.alt')"
            width="640"
            height="400"
            format="webp"
            quality="75"
            class="h-full w-full object-cover"
          />
        </div>
        <div class="mt-auto pt-3">
          <div class="space-y-1.5 rounded-xs border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 font-mono text-[11px]">
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.original") }}</span>
              <span class="text-[var(--ink-secondary)]">1280 × 800px · 853 KB PNG</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.decoded") }}</span>
              <span class="text-[var(--ink)]">{{ formatDecoded(telemetry.relative) }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.rendered") }}</span>
              <span class="text-[var(--ink-secondary)]">{{ telemetry.relative.rendered }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.size") }}</span>
              <span class="text-[var(--ink)]">{{ telemetry.relative.sizeSummary }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.resolvedUrl") }}</span>
              <a
                :href="telemetry.relative.url"
                target="_blank"
                rel="noreferrer"
                class="min-w-0 truncate text-right text-[var(--accent)] no-underline hover:underline"
                :title="telemetry.relative.url"
              >
                {{ telemetry.relative.url }}
              </a>
            </div>
          </div>
        </div>
      </article>
    </section>

    <section class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-2xl">
          <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ t("image.resize.eyebrow") }}
          </span>
          <h2 class="mt-1 text-base font-semibold text-[var(--ink)]">
            {{ t("image.resize.heading") }}
          </h2>
          <p class="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
            {{ t("image.resize.desc") }}
          </p>
        </div>
        <div class="inline-flex rounded-xs border border-[var(--border)] bg-[var(--bg)] p-0.5 font-mono text-[11px]">
          <button
            type="button"
            :class="resizeMode === 'actual' ? activeBtnClass : inactiveBtnClass"
            @click="resizeMode = 'actual'"
          >
            {{ t("image.resize.modeActual") }}
          </button>
          <button
            type="button"
            :class="resizeMode === 'equal' ? activeBtnClass : inactiveBtnClass"
            @click="resizeMode = 'equal'"
          >
            {{ t("image.resize.modeEqual") }}
          </button>
        </div>
      </div>

      <div
        :class="
          resizeMode === 'equal'
            ? 'mt-5 grid gap-5 md:grid-cols-3'
            : 'mt-5 flex flex-wrap items-end gap-5'
        "
      >
        <article
          v-for="variant in resizeVariants"
          :key="variant.id"
          class="flex max-w-full flex-col rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3"
        >
          <div class="mb-2 flex items-center justify-between gap-3">
            <span class="font-mono text-[11px] font-semibold text-[var(--ink)]">
              {{ t(variant.labelKey) }}
            </span>
            <span class="font-mono text-[10px] text-[var(--ink-muted)]">
              q=75 · webp
            </span>
          </div>
          <div
            :style="{
              width: resizeMode === 'equal' ? '100%' : `${variant.width}px`,
              maxWidth: '100%',
            }"
            class="overflow-hidden rounded-xs border border-[var(--border)] bg-[var(--surface)] aspect-[16/10]"
          >
            <NuxtImg
              :id="variant.id"
              :src="staticImageSrc"
              :alt="`Resized architectural study (${variant.width} × ${variant.height})`"
              :width="variant.width"
              :height="variant.height"
              densities="x1"
              format="webp"
              quality="75"
              class="h-full w-full object-cover"
            />
          </div>
          <div class="mt-3 min-w-[210px] space-y-1 font-mono text-[11px]">
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.decoded") }}</span>
              <span class="text-[var(--ink)]">{{ formatDecoded(telemetry[variant.key]) }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.rendered") }}</span>
              <span class="text-[var(--ink-secondary)]">{{ telemetry[variant.key].rendered }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.size") }}</span>
              <span class="text-[var(--ink)]">{{ telemetry[variant.key].sizeSummary }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.resolvedUrl") }}</span>
              <a
                :href="telemetry[variant.key].url"
                target="_blank"
                rel="noreferrer"
                class="min-w-0 truncate text-right text-[var(--accent)] no-underline hover:underline"
                :title="telemetry[variant.key].url"
              >
                {{ telemetry[variant.key].url }}
              </a>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-2xl">
          <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ t("image.quality.eyebrow") }}
          </span>
          <h2 class="mt-1 text-base font-semibold text-[var(--ink)]">
            {{ t("image.quality.heading") }}
          </h2>
          <p class="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
            {{ t("image.quality.desc") }}
          </p>
        </div>
        <div class="inline-flex rounded-xs border border-[var(--border)] bg-[var(--bg)] p-0.5 font-mono text-[11px]">
          <button
            type="button"
            :class="!zoomQuality ? activeBtnClass : inactiveBtnClass"
            @click="zoomQuality = false"
          >
            {{ t("image.quality.zoomOff") }}
          </button>
          <button
            type="button"
            :class="zoomQuality ? activeBtnClass : inactiveBtnClass"
            @click="zoomQuality = true"
          >
            {{ t("image.quality.zoomOn") }}
          </button>
        </div>
      </div>

      <div class="mt-5 grid gap-5 lg:grid-cols-3">
        <article
          v-for="variant in qualityVariants"
          :key="variant.id"
          class="flex flex-col rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3"
        >
          <div class="mb-2 flex items-center justify-between gap-2">
            <span class="font-mono text-[11px] font-semibold text-[var(--ink)]">
              {{ t(variant.labelKey) }}
            </span>
            <span class="font-mono text-[10px] text-[var(--ink-muted)]">
              640 × 400 · webp
            </span>
          </div>
          <div class="overflow-hidden rounded-xs border border-[var(--border)] bg-[var(--surface)] aspect-[16/10]">
            <NuxtImg
              :id="variant.id"
              :src="staticImageSrc"
              :alt="`Architectural study compressed at quality ${variant.quality}`"
              width="640"
              height="400"
              densities="x1"
              format="webp"
              :quality="variant.quality"
              :style="{
                transform: zoomQuality ? 'scale(2.5)' : 'scale(1)',
                transformOrigin: 'center',
              }"
              class="h-full w-full object-cover transition-transform duration-200"
            />
          </div>
          <div class="mt-3 space-y-1 font-mono text-[11px]">
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.decoded") }}</span>
              <span class="text-[var(--ink)]">{{ formatDecoded(telemetry[variant.key]) }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.size") }}</span>
              <span class="text-[var(--ink)]">{{ telemetry[variant.key].sizeSummary }}</span>
            </div>
            <div class="flex items-start justify-between gap-2">
              <span class="shrink-0 text-[var(--ink-muted)]">{{ t("image.telemetry.resolvedUrl") }}</span>
              <a
                :href="telemetry[variant.key].url"
                target="_blank"
                rel="noreferrer"
                class="min-w-0 truncate text-right text-[var(--accent)] no-underline hover:underline"
                :title="telemetry[variant.key].url"
              >
                {{ telemetry[variant.key].url }}
              </a>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section class="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
        {{ t("image.matrix.heading") }}
      </h2>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full border-collapse text-left text-xs">
          <thead>
            <tr class="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <th class="py-2 pr-4">{{ t("image.matrix.col.sourceType") }}</th>
              <th class="py-2 pr-4">{{ t("image.matrix.col.input") }}</th>
              <th class="py-2 pr-4">{{ t("image.matrix.col.endpoint") }}</th>
              <th class="py-2">{{ t("image.matrix.col.notes") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border)] text-[var(--ink-secondary)]">
            <tr>
              <td class="py-2.5 pr-4 font-medium text-[var(--ink)]">{{ t("image.matrix.row1.type") }}</td>
              <td class="py-2.5 pr-4 font-mono">zos.alipayobjects.com/...</td>
              <td class="py-2.5 pr-4 font-mono">/_ipx</td>
              <td class="py-2.5">{{ t("image.matrix.row1.notes") }}</td>
            </tr>
            <tr>
              <td class="py-2.5 pr-4 font-medium text-[var(--ink)]">{{ t("image.matrix.row2.type") }}</td>
              <td class="py-2.5 pr-4 font-mono">~/assets/images/static-architecture.png</td>
              <td class="py-2.5 pr-4 font-mono">/_ipx</td>
              <td class="py-2.5">{{ t("image.matrix.row2.notes") }}</td>
            </tr>
            <tr>
              <td class="py-2.5 pr-4 font-medium text-[var(--ink)]">{{ t("image.matrix.row3.type") }}</td>
              <td class="py-2.5 pr-4 font-mono">/images/public-horizon.png</td>
              <td class="py-2.5 pr-4 font-mono">/_ipx</td>
              <td class="py-2.5">{{ t("image.matrix.row3.notes") }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
