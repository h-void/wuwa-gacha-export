import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { formatMessage, type TranslationBundle } from "@/i18n";
import { buildPityBuckets, computePitySummary } from "@/lib/stats";
import type { FiveStarHit, ThemeMode } from "@/types/gacha";

echarts.use([BarChart, GridComponent, MarkLineComponent, TooltipComponent, CanvasRenderer]);

interface PityDistributionChartProps {
  hits: readonly FiveStarHit[];
  hardPity5: number;
  softPity5Start: number;
  theme: ThemeMode;
  t: TranslationBundle;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function PityDistributionChart({
  hits,
  hardPity5,
  softPity5Start,
  theme,
  t,
}: PityDistributionChartProps) {
  const [step, setStep] = useState<10 | 5>(10);
  const chartRef = useRef<HTMLDivElement>(null);

  const buckets = useMemo(() => buildPityBuckets(hardPity5, hits, step), [hardPity5, hits, step]);
  const summary = useMemo(() => computePitySummary(hits), [hits]);

  const hitsByBucket = useMemo(() => {
    return buckets.map((bucket) =>
      hits.filter((h) => h.pullsUsed >= bucket.min && h.pullsUsed <= bucket.max),
    );
  }, [buckets, hits]);

  const softBucketIndex = useMemo(() => {
    const idx = buckets.findIndex((b) => softPity5Start >= b.min && softPity5Start <= b.max);
    return idx >= 0 ? idx : -1;
  }, [buckets, softPity5Start]);

  useEffect(() => {
    const el = chartRef.current;
    if (!el) return undefined;

    const isDark = theme === "dark";
    const textColor = isDark ? "#a7b0c2" : "#5a6070";
    const splitLineColor = isDark ? "#2a3142" : "#e5e2da";
    const totalHits = hits.length;

    const inst = echarts.init(el);
    inst.setOption({
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: isDark ? "rgba(23,27,36,0.96)" : "rgba(255,255,255,0.96)",
        borderColor: isDark ? "#2a3142" : "#e2dfd6",
        textStyle: { color: isDark ? "#f2f4f8" : "#181b22", fontSize: 12 },
        formatter: (params: unknown) => {
          const first: unknown = Array.isArray(params) ? params[0] : params;
          if (!first || typeof first !== "object" || !("dataIndex" in first)) return "";
          const rawIdx = (first as { dataIndex?: unknown }).dataIndex;
          if (typeof rawIdx !== "number") return "";
          const bucket = buckets[rawIdx];
          if (!bucket) return "";
          const pct = totalHits > 0 ? ((bucket.count / totalHits) * 100).toFixed(1) : "0.0";
          const bucketHits = hitsByBucket[rawIdx] ?? [];
          const preview = bucketHits
            .slice(0, 6)
            .map((h) => `${escapeHtml(h.name)} (${h.pullsUsed})`)
            .join(", ");
          const extra = bucketHits.length > 6 ? ` +${bucketHits.length - 6}` : "";
          return [
            `<div style="font-weight:700;margin-bottom:4px;">${escapeHtml(bucket.label)} ${escapeHtml(t.app.pullsUnit)}</div>`,
            `<div>${bucket.count} ${escapeHtml(t.pool.pityCountUnit)} (${pct}%)</div>`,
            preview
              ? `<div style="margin-top:4px;max-width:240px;white-space:normal;opacity:0.85;font-size:11px;">${preview}${extra}</div>`
              : "",
          ].join("");
        },
      },
      grid: { left: 34, right: 14, top: 34, bottom: 28 },
      xAxis: {
        type: "category",
        data: buckets.map((b) => b.label),
        axisLabel: {
          color: textColor,
          fontSize: step === 5 ? 10 : 11,
          interval: step === 5 && buckets.length > 12 ? 1 : 0,
        },
        axisLine: { lineStyle: { color: splitLineColor } },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        max: (v: { max: number }) => Math.max(2, v.max + 1),
        axisLabel: { color: textColor, fontSize: 11 },
        splitLine: { lineStyle: { color: splitLineColor, type: "dashed" } },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: step === 5 ? 18 : 30,
          label: {
            show: true,
            position: "top",
            color: textColor,
            fontSize: 11,
            fontWeight: 600,
            formatter: (p: { value?: unknown }) => {
              const v = Number(p.value ?? 0);
              return v > 0 ? String(v) : "";
            },
          },
          markLine:
            softBucketIndex >= 0
              ? {
                  symbol: ["none", "none"],
                  silent: true,
                  lineStyle: { color: "#f43f5e", type: "dashed", width: 1.2, opacity: 0.7 },
                  label: {
                    show: true,
                    position: "end",
                    distance: 4,
                    formatter: formatMessage(t.pool.pitySoftMarker, { soft: softPity5Start }),
                    color: isDark ? "#fda4af" : "#be123c",
                    fontSize: 10,
                    fontWeight: 600,
                  },
                  data: [{ xAxis: softBucketIndex }],
                }
              : undefined,
          data: buckets.map((b) => ({
            value: b.count,
            itemStyle: {
              borderRadius: [6, 6, 0, 0],
              color:
                b.max >= softPity5Start
                  ? b.min >= softPity5Start
                    ? "#f43f5e"
                    : "#fb7185"
                  : b.max <= 30
                    ? "#10b981"
                    : "#d9a441",
            },
          })),
        },
      ],
    });

    const ro = new ResizeObserver(() => inst.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      inst.dispose();
    };
  }, [buckets, hits.length, hitsByBucket, softBucketIndex, softPity5Start, step, t, theme]);

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
            {t.pool.pityDistribution}
          </h3>
          {summary.count > 0 && (
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
              <span>
                {t.pool.pityMin}{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">{summary.min}</strong>
              </span>
              <span>
                {t.pool.pityMedian}{" "}
                <strong className="text-[var(--text-primary)]">
                  {summary.median !== null ? Number(summary.median.toFixed(1)) : "—"}
                </strong>
              </span>
              <span>
                {t.pool.pityMax}{" "}
                <strong className="text-rose-600 dark:text-rose-400">{summary.max}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-[11px]">
          {([10, 5] as const).map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setStep(val)}
              className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition ${
                step === val
                  ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {val === 10 ? t.pool.pityStep10 : t.pool.pityStep5}
            </button>
          ))}
        </div>
      </div>

      <div ref={chartRef} className="h-56 w-full" />

      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
          {t.pool.pityEarly}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
          {t.pool.pityNormal}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
          {formatMessage(t.pool.pitySoftZone, { soft: softPity5Start })}
        </span>
      </div>
    </div>
  );
}
