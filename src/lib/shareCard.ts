import appIconUrl from "@/assets/app-icon.png";
import { formatFeaturedUnitName, hasScheduledPhasesForPool } from "@/data/banners";
import { getPoolConfig } from "@/data/pools";
import { formatMessage, type TranslationBundle } from "@/i18n";
import { buildPityBuckets, computePoolSegments, maskUid } from "@/lib/stats";
import type {
  AccountData,
  AccountOverviewStats,
  BannerSegmentStats,
  FiftyFiftyOutcome,
  FiveStarHit,
  LocaleCode,
  PoolStats,
  ThemeMode,
} from "@/types/gacha";

export interface ShareCardOptions {
  account: AccountData;
  alias?: string;
  overview: AccountOverviewStats;
  activePoolId: string;
  scope: "pool" | "overview";
  theme: ThemeMode;
  maskUidDigits: boolean;
  includePhases: boolean;
  locale: LocaleCode;
  t: TranslationBundle;
  iconMap: Record<string, string>;
}

interface Palette {
  bg: string;
  card: string;
  subtle: string;
  border: string;
  text: string;
  secondary: string;
  muted: string;
  accent: string;
  accentSoft: string;
  gold: string;
  goldSoft: string;
  emerald: string;
  emeraldSoft: string;
  rose: string;
  roseSoft: string;
  violet: string;
}

const FONT_STACK =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

function getPalette(theme: ThemeMode): Palette {
  if (theme === "dark") {
    return {
      bg: "#0e121a",
      card: "#161c28",
      subtle: "#1e2636",
      border: "#2a3347",
      text: "#f2f5fa",
      secondary: "#b2bcd0",
      muted: "#7c879e",
      accent: "#2dd4bf",
      accentSoft: "rgba(45, 212, 191, 0.16)",
      gold: "#f5b841",
      goldSoft: "rgba(245, 184, 65, 0.16)",
      emerald: "#34d399",
      emeraldSoft: "rgba(52, 211, 153, 0.16)",
      rose: "#fb7185",
      roseSoft: "rgba(251, 113, 133, 0.16)",
      violet: "#a78bfa",
    };
  }
  return {
    bg: "#f4f2ec",
    card: "#ffffff",
    subtle: "#eeece5",
    border: "#e0ddd4",
    text: "#181b22",
    secondary: "#525866",
    muted: "#7e8596",
    accent: "#0f766e",
    accentSoft: "rgba(15, 118, 110, 0.12)",
    gold: "#c68419",
    goldSoft: "rgba(198, 132, 25, 0.13)",
    emerald: "#059669",
    emeraldSoft: "rgba(5, 150, 105, 0.12)",
    rose: "#e11d48",
    roseSoft: "rgba(225, 29, 72, 0.12)",
    violet: "#7c3aed",
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img), { once: true });
    img.addEventListener("error", () => resolve(null), { once: true });
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
  fontSize = 11,
  padX = 8,
  height = 20,
): number {
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  const width = Math.ceil(ctx.measureText(text).width) + padX * 2;
  drawRoundedRect(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + height / 2 + 0.5);
  return width;
}

function luckBadgeForAvg(
  avg: number | null,
  hardPity: number,
  t: TranslationBundle,
  palette: Palette,
): { label: string; bg: string; fg: string } | null {
  if (avg === null || hardPity <= 0) return null;
  const ratio = avg / hardPity;
  if (ratio <= 0.45) {
    return { label: t.shareCard.luckMythic, bg: palette.emeraldSoft, fg: palette.emerald };
  }
  if (ratio <= 0.62) {
    return { label: t.shareCard.luckLucky, bg: palette.accentSoft, fg: palette.accent };
  }
  if (ratio <= 0.74) {
    return { label: t.shareCard.luckBalanced, bg: palette.goldSoft, fg: palette.gold };
  }
  if (ratio <= 0.84) {
    return { label: t.shareCard.luckUnlucky, bg: palette.roseSoft, fg: palette.rose };
  }
  return { label: t.shareCard.luckCursed, bg: palette.roseSoft, fg: palette.rose };
}

function outcomeShort(outcome: FiftyFiftyOutcome, t: TranslationBundle): string | null {
  if (outcome === "won") return t.pool.outcomeWon;
  if (outcome === "lost") return t.pool.outcomeLost;
  if (outcome === "guaranteed") return t.pool.outcomeGuaranteed;
  return null;
}

function hitColor(
  pullsUsed: number,
  softStart: number,
  palette: Palette,
): { fg: string; bg: string } {
  if (pullsUsed <= 30) return { fg: palette.emerald, bg: palette.emeraldSoft };
  if (pullsUsed < softStart) return { fg: palette.gold, bg: palette.goldSoft };
  return { fg: palette.rose, bg: palette.roseSoft };
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  name: string,
  isWeapon: boolean,
  palette: Palette,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 10);
  const grad = ctx.createLinearGradient(x, y, x + size, y + size);
  grad.addColorStop(0, "#4f3a15");
  grad.addColorStop(1, "#181d2c");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    if (isWeapon) {
      const pad = 3;
      const scale = Math.min(
        (size - pad * 2) / img.naturalWidth,
        (size - pad * 2) / img.naturalHeight,
      );
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
    } else {
      const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x + (size - dw) / 2, y, dw, dh);
    }
  } else {
    ctx.fillStyle = "#fde68a";
    ctx.font = `700 ${Math.round(size * 0.42)}px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((Array.from(name.trim())[0] ?? "?").toUpperCase(), x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();

  drawRoundedRect(ctx, x, y, size, size, 10);
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

function drawHitGrid(
  ctx: CanvasRenderingContext2D,
  hits: readonly FiveStarHit[],
  softStart: number,
  x: number,
  y: number,
  width: number,
  images: Map<number, HTMLImageElement | null>,
  t: TranslationBundle,
  palette: Palette,
): number {
  const cols = 4;
  const gap = 10;
  const cardW = (width - gap * (cols - 1)) / cols;
  const cardH = 60;

  if (hits.length === 0) {
    drawRoundedRect(ctx, x, y, width, 44, 12);
    ctx.fillStyle = palette.subtle;
    ctx.fill();
    ctx.fillStyle = palette.muted;
    ctx.font = `500 12px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t.pool.noFiveStars, x + width / 2, y + 22);
    ctx.textAlign = "left";
    return 44;
  }

  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    if (!hit) continue;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = x + col * (cardW + gap);
    const cy = y + row * (cardH + gap);
    const tone = hitColor(hit.pullsUsed, softStart, palette);

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 12);
    ctx.fillStyle = palette.subtle;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    const isWeapon = hit.resourceId >= 100_000;
    drawAvatar(
      ctx,
      images.get(hit.resourceId) ?? null,
      cx + 8,
      cy + 8,
      44,
      hit.name,
      isWeapon,
      palette,
    );

    const textX = cx + 60;
    const textMaxW = cardW - 68;
    ctx.fillStyle = palette.text;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.textBaseline = "top";
    ctx.fillText(truncateText(ctx, hit.name, textMaxW), textX, cy + 11);

    const pullPillW = drawPill(
      ctx,
      `${hit.pullsUsed} ${t.app.pullsUnit}`,
      textX,
      cy + 32,
      tone.bg,
      tone.fg,
      10.5,
      6,
      18,
    );

    const outLabel = outcomeShort(hit.outcome, t);
    if (outLabel) {
      const outBg =
        hit.outcome === "won"
          ? palette.emeraldSoft
          : hit.outcome === "lost"
            ? palette.roseSoft
            : palette.goldSoft;
      const outFg =
        hit.outcome === "won"
          ? palette.emerald
          : hit.outcome === "lost"
            ? palette.rose
            : palette.gold;
      const avail = textMaxW - pullPillW - 5;
      if (avail > 26) {
        drawPill(ctx, outLabel, textX + pullPillW + 5, cy + 32, outBg, outFg, 10, 5, 18);
      }
    } else {
      ctx.fillStyle = palette.muted;
      ctx.font = `500 10.5px ${FONT_STACK}`;
      ctx.textBaseline = "middle";
      ctx.fillText(hit.time.slice(5, 10), textX + pullPillW + 6, cy + 41);
    }
  }

  const rows = Math.ceil(hits.length / cols);
  return rows * cardH + Math.max(0, rows - 1) * gap;
}

function drawPityBarChartCanvas(
  ctx: CanvasRenderingContext2D,
  stats: PoolStats,
  x: number,
  y: number,
  width: number,
  height: number,
  t: TranslationBundle,
  palette: Palette,
) {
  drawRoundedRect(ctx, x, y, width, height, 14);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = palette.text;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.textBaseline = "top";
  ctx.fillText(t.pool.pityDistribution, x + 18, y + 14);

  const buckets = buildPityBuckets(stats.hardPity5, stats.fiveStarHistory, 10);
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));

  const chartX = x + 28;
  const chartY = y + 48;
  const chartW = width - 48;
  const chartH = height - 80;

  // Grid lines
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  for (let i = 0; i <= 3; i++) {
    const gy = chartY + (chartH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(chartX, gy);
    ctx.lineTo(chartX + chartW, gy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const slotW = chartW / Math.max(1, buckets.length);
  const barW = Math.min(46, Math.max(16, slotW * 0.54));

  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (!b) continue;
    const bx = chartX + i * slotW + (slotW - barW) / 2;
    const bh = b.count > 0 ? Math.max(6, (b.count / maxCount) * chartH) : 0;
    const by = chartY + chartH - bh;

    if (bh > 0) {
      drawRoundedRect(ctx, bx, by, barW, bh, 6);
      ctx.fillStyle =
        b.max >= stats.softPity5Start ? palette.rose : b.max <= 30 ? palette.emerald : palette.gold;
      ctx.fill();

      ctx.fillStyle = palette.text;
      ctx.font = `700 11px ${FONT_STACK}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(String(b.count), bx + barW / 2, by - 4);
    }

    ctx.fillStyle = palette.muted;
    ctx.font = `500 11px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(b.label, bx + barW / 2, chartY + chartH + 8);
  }

  // Soft pity vertical dashed marker
  const softIdx = buckets.findIndex(
    (b) => stats.softPity5Start >= b.min && stats.softPity5Start <= b.max,
  );
  if (softIdx >= 0) {
    const sx = chartX + softIdx * slotW + slotW / 2;
    ctx.save();
    ctx.strokeStyle = palette.rose;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sx, chartY - 6);
    ctx.lineTo(sx, chartY + chartH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = palette.rose;
    ctx.font = `700 10px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      formatMessage(t.pool.pitySoftMarker, { soft: stats.softPity5Start }),
      sx,
      chartY - 8,
    );
    ctx.restore();
  }

  ctx.textAlign = "left";
}

function formatShareSegmentLabel(
  seg: BannerSegmentStats,
  locale: LocaleCode,
  t: TranslationBundle,
): string {
  const base =
    seg.kind === "monthly"
      ? seg.segmentId
      : seg.kind === "collab"
        ? formatMessage(t.pool.segmentCollabLabel, { version: seg.version ?? "" })
        : seg.kind === "reverb"
          ? formatMessage(t.pool.segmentReverbLabel, { version: seg.version ?? "" })
          : formatMessage(t.pool.segmentPhaseLabel, {
              version: seg.version ?? "",
              phase: seg.phase ?? 1,
            });
  if (seg.featured.length === 0) return base;
  const names = seg.featured
    .slice(0, 3)
    .map((u) => {
      const n = formatFeaturedUnitName(u, locale);
      return u.runNumber > 1 ? `${n}(#${u.runNumber - 1})` : n;
    })
    .join(" / ");
  return `${base} · ${names}`;
}

export async function renderShareCardPng(options: ShareCardOptions): Promise<string> {
  const {
    account,
    alias,
    overview,
    activePoolId,
    scope,
    theme,
    maskUidDigits,
    includePhases,
    locale,
    t,
    iconMap,
  } = options;

  const palette = getPalette(theme);
  const width = 960;
  const pad = 28;
  const contentW = width - pad * 2;
  const scale = 2;

  const activePool =
    overview.pools[activePoolId] ?? overview.pools[overview.orderedPoolIds[0] ?? ""];
  const poolsToShow =
    scope === "overview"
      ? overview.orderedPoolIds
          .map((id) => overview.pools[id])
          .filter((p): p is PoolStats => p !== undefined && p.totalPulls > 0)
      : activePool
        ? [activePool]
        : [];

  const phases =
    scope === "pool" && includePhases && activePool
      ? computePoolSegments(
          activePool,
          hasScheduledPhasesForPool(activePool.poolId) ? "phase" : "monthly",
        ).slice(0, 6)
      : [];

  // Preload app icon + all needed 5★ portraits
  const uniqueIds = new Set<number>();
  for (const p of poolsToShow) {
    for (const h of p.fiveStarHistory) {
      if (h.resourceId > 0) uniqueIds.add(h.resourceId);
    }
  }

  const [appIconImg, ...avatarEntries] = await Promise.all([
    loadImage(appIconUrl),
    ...Array.from(uniqueIds).map(async (id): Promise<[number, HTMLImageElement | null]> => {
      const src = iconMap[String(id)];
      if (!src) return [id, null];
      return [id, await loadImage(src)];
    }),
  ]);
  const avatarImages = new Map<number, HTMLImageElement | null>(avatarEntries);

  // Measure total height before creating canvas
  const headerH = 92;
  const kpiH = 84;
  const footerH = 44;
  let totalH = pad + headerH + 16 + kpiH + 16;

  if (scope === "pool" && activePool) {
    const pityBarCardH = 78;
    const chartH = 200;
    const phaseCardH = phases.length > 0 ? 48 + phases.length * 38 + 12 : 0;
    const rows = Math.max(1, Math.ceil(activePool.fiveStarHistory.length / 4));
    const hitsH =
      activePool.fiveStarHistory.length > 0 ? rows * 60 + Math.max(0, rows - 1) * 10 : 44;
    const timelineCardH = 46 + hitsH + 18;
    totalH +=
      pityBarCardH + 14 + chartH + 14 + (phaseCardH > 0 ? phaseCardH + 14 : 0) + timelineCardH;
  } else {
    for (const p of poolsToShow) {
      const rows = Math.max(1, Math.ceil(p.fiveStarHistory.length / 4));
      const hitsH = p.fiveStarHistory.length > 0 ? rows * 60 + Math.max(0, rows - 1) * 10 : 44;
      totalH += 94 + hitsH + 18 + 14;
    }
  }
  totalH += footerH + pad;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = Math.ceil(totalH) * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, totalH);

  let y = pad;

  // 1. Header Card
  drawRoundedRect(ctx, pad, y, contentW, headerH, 18);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  if (appIconImg) {
    ctx.save();
    drawRoundedRect(ctx, pad + 18, y + 18, 56, 56, 14);
    ctx.clip();
    ctx.drawImage(appIconImg, pad + 18, y + 18, 56, 56);
    ctx.restore();
  }

  ctx.fillStyle = palette.text;
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.textBaseline = "top";
  ctx.fillText(t.app.title, pad + 88, y + 19);

  const displayUid = maskUidDigits ? maskUid(account.uid) : account.uid;
  const serverText = account.serverRegion === "cn" ? t.app.cnServer : t.app.globalServer;
  const accountLabel = alias ? `${alias} · UID ${displayUid}` : `UID ${displayUid}`;
  const scopeLabel =
    scope === "pool" && activePool
      ? getPoolConfig(activePool.poolId).names[locale]
      : t.shareCard.allPoolsTitle;

  ctx.fillStyle = palette.secondary;
  ctx.font = `600 12.5px ${FONT_STACK}`;
  ctx.fillText(`${accountLabel}  ·  ${serverText}  ·  ${scopeLabel}`, pad + 88, y + 50);

  // Luck badge + date on top right
  const avgForBadge =
    scope === "pool" && activePool ? activePool.avgPullsPerFiveStar : overview.avgPullsPerFiveStar;
  const hardForBadge = scope === "pool" && activePool ? activePool.hardPity5 : 80;
  const luck = luckBadgeForAvg(avgForBadge, hardForBadge, t, palette);
  const dateStr = new Date().toISOString().slice(0, 10);

  if (luck) {
    ctx.font = `700 12px ${FONT_STACK}`;
    const pillW = Math.ceil(ctx.measureText(luck.label).width) + 22;
    drawPill(ctx, luck.label, pad + contentW - 18 - pillW, y + 20, luck.bg, luck.fg, 12, 11, 24);
  }
  ctx.fillStyle = palette.muted;
  ctx.font = `500 11.5px ${FONT_STACK}`;
  ctx.textAlign = "right";
  ctx.fillText(dateStr, pad + contentW - 18, y + 52);
  ctx.textAlign = "left";

  y += headerH + 16;

  // 2. KPI 4-Card Row
  const kpiGap = 12;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpiItems =
    scope === "pool" && activePool
      ? [
          {
            label: t.overview.totalPulls,
            value: activePool.totalPulls.toLocaleString(),
            sub: formatMessage(t.overview.currencyEst, {
              amount: activePool.currencySpent.toLocaleString(),
            }),
            color: palette.text,
          },
          {
            label: t.overview.fiveStars,
            value: String(activePool.fiveStarCount),
            sub: `${(activePool.fiveStarRate * 100).toFixed(2)}% · 4★ ${activePool.fourStarCount}`,
            color: palette.gold,
          },
          {
            label: t.pool.avgFiveStar,
            value:
              activePool.avgPullsPerFiveStar !== null
                ? `${activePool.avgPullsPerFiveStar.toFixed(1)} ${t.app.pullsUnit}`
                : "—",
            sub:
              activePool.hasFiftyFifty && activePool.avgPullsPerLimitedUp !== null
                ? `${t.pool.avgLimitedUp} ${activePool.avgPullsPerLimitedUp.toFixed(1)}`
                : `${t.pool.pity5Label} ${activePool.pity5}/${activePool.hardPity5}`,
            color: palette.accent,
          },
          {
            label: activePool.hasFiftyFifty ? t.overview.fiftyFiftyRate : t.pool.pity5Label,
            value: activePool.hasFiftyFifty
              ? activePool.fiftyFiftyWinRate !== null
                ? `${(activePool.fiftyFiftyWinRate * 100).toFixed(1)}%`
                : "—"
              : `${activePool.pity5} / ${activePool.hardPity5}`,
            sub: activePool.hasFiftyFifty
              ? formatMessage(t.overview.winsLosses, {
                  wins: activePool.fiftyFiftyWins,
                  losses: activePool.fiftyFiftyLosses,
                })
              : formatMessage(t.pool.remainingToPity, { n: activePool.remainingPity5 }),
            color: palette.emerald,
          },
        ]
      : [
          {
            label: t.overview.totalPulls,
            value: overview.totalPulls.toLocaleString(),
            sub: formatMessage(t.overview.currencyEst, {
              amount: overview.currencySpent.toLocaleString(),
            }),
            color: palette.text,
          },
          {
            label: t.overview.fiveStars,
            value: String(overview.fiveStarCount),
            sub:
              overview.totalPulls > 0
                ? `${((overview.fiveStarCount / overview.totalPulls) * 100).toFixed(2)}%`
                : "0%",
            color: palette.gold,
          },
          {
            label: t.overview.avgFiveStar,
            value:
              overview.avgPullsPerFiveStar !== null
                ? `${overview.avgPullsPerFiveStar.toFixed(1)} ${t.app.pullsUnit}`
                : "—",
            sub: `4★ ${overview.fourStarCount} · 3★ ${overview.threeStarCount}`,
            color: palette.accent,
          },
          {
            label: t.overview.fiftyFiftyRate,
            value:
              overview.limitedFiftyFiftyWinRate !== null
                ? `${(overview.limitedFiftyFiftyWinRate * 100).toFixed(1)}%`
                : "—",
            sub: formatMessage(t.overview.winsLosses, {
              wins: overview.limitedFiveStarWins,
              losses: overview.limitedFiveStarLosses,
            }),
            color: palette.emerald,
          },
        ];

  for (let i = 0; i < kpiItems.length; i++) {
    const item = kpiItems[i];
    if (!item) continue;
    const kx = pad + i * (kpiW + kpiGap);
    drawRoundedRect(ctx, kx, y, kpiW, kpiH, 14);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = palette.secondary;
    ctx.font = `600 11.5px ${FONT_STACK}`;
    ctx.textBaseline = "top";
    ctx.fillText(item.label, kx + 15, y + 12);

    ctx.fillStyle = item.color;
    ctx.font = `800 22px ${FONT_STACK}`;
    ctx.fillText(item.value, kx + 15, y + 31);

    ctx.fillStyle = palette.muted;
    ctx.font = `500 11px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, item.sub, kpiW - 30), kx + 15, y + 61);
  }

  y += kpiH + 16;

  // 3. Body Sections
  if (scope === "pool" && activePool) {
    // Pity progress bar card
    const pityCardH = 78;
    drawRoundedRect(ctx, pad, y, contentW, pityCardH, 14);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    ctx.fillStyle = palette.text;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.textBaseline = "top";
    ctx.fillText(t.pool.pity5Label, pad + 18, y + 14);

    const isHot = activePool.pity5 >= activePool.softPity5Start;
    ctx.fillStyle = isHot ? palette.rose : palette.gold;
    ctx.font = `800 13px ${FONT_STACK}`;
    ctx.textAlign = "right";
    ctx.fillText(`${activePool.pity5} / ${activePool.hardPity5}`, pad + contentW - 18, y + 14);
    ctx.textAlign = "left";

    const barX = pad + 18;
    const barY = y + 38;
    const barW = contentW - 36;
    drawRoundedRect(ctx, barX, barY, barW, 10, 5);
    ctx.fillStyle = palette.subtle;
    ctx.fill();
    const fillW = Math.min(barW, (activePool.pity5 / Math.max(1, activePool.hardPity5)) * barW);
    if (fillW > 0) {
      drawRoundedRect(ctx, barX, barY, Math.max(10, fillW), 10, 5);
      ctx.fillStyle = isHot ? palette.rose : palette.gold;
      ctx.fill();
    }

    ctx.fillStyle = palette.muted;
    ctx.font = `500 11.5px ${FONT_STACK}`;
    ctx.fillText(
      formatMessage(t.pool.remainingToPity, { n: activePool.remainingPity5 }),
      barX,
      y + 54,
    );
    if (activePool.isNextGuaranteed) {
      const label = t.pool.guaranteedBadge;
      ctx.font = `700 11px ${FONT_STACK}`;
      const gw = Math.ceil(ctx.measureText(label).width) + 16;
      drawPill(
        ctx,
        label,
        pad + contentW - 18 - gw,
        y + 51,
        palette.goldSoft,
        palette.gold,
        11,
        8,
        20,
      );
    }

    y += pityCardH + 14;

    // Pity Distribution Bar Chart
    drawPityBarChartCanvas(ctx, activePool, pad, y, contentW, 200, t, palette);
    y += 200 + 14;

    // Optional Banner/Rerun Phase Breakdown
    if (phases.length > 0) {
      const phaseCardH = 48 + phases.length * 38 + 12;
      drawRoundedRect(ctx, pad, y, contentW, phaseCardH, 14);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.stroke();

      ctx.fillStyle = palette.text;
      ctx.font = `700 13px ${FONT_STACK}`;
      ctx.textBaseline = "top";
      ctx.fillText(t.shareCard.phaseSectionTitle, pad + 18, y + 15);

      const maxSegPulls = Math.max(1, ...phases.map((s) => s.totalPulls));
      let py = y + 46;
      for (const seg of phases) {
        const label = formatShareSegmentLabel(seg, locale, t);
        ctx.fillStyle = palette.text;
        ctx.font = `600 12px ${FONT_STACK}`;
        ctx.fillText(truncateText(ctx, label, 450), pad + 18, py + 2);

        const segBarX = pad + 480;
        const segBarW = 200;
        drawRoundedRect(ctx, segBarX, py + 5, segBarW, 8, 4);
        ctx.fillStyle = palette.subtle;
        ctx.fill();
        drawRoundedRect(
          ctx,
          segBarX,
          py + 5,
          Math.max(8, (seg.totalPulls / maxSegPulls) * segBarW),
          8,
          4,
        );
        ctx.fillStyle = palette.accent;
        ctx.fill();

        const avgPart =
          seg.avgPullsPerFiveStar !== null ? ` · Ø${seg.avgPullsPerFiveStar.toFixed(1)}` : "";
        ctx.fillStyle = palette.secondary;
        ctx.font = `600 11.5px ${FONT_STACK}`;
        ctx.textAlign = "right";
        ctx.fillText(
          `${seg.totalPulls} ${t.app.pullsUnit} · 5★ ${seg.fiveStarCount}${avgPart}`,
          pad + contentW - 18,
          py + 2,
        );
        ctx.textAlign = "left";

        ctx.fillStyle = palette.muted;
        ctx.font = `500 10px ${FONT_STACK}`;
        ctx.fillText(`${seg.startDate} ~ ${seg.endDate}`, pad + 18, py + 19);
        py += 38;
      }

      y += phaseCardH + 14;
    }

    // 5★ Timeline Grid
    const rows = Math.max(1, Math.ceil(activePool.fiveStarHistory.length / 4));
    const hitsH =
      activePool.fiveStarHistory.length > 0 ? rows * 60 + Math.max(0, rows - 1) * 10 : 44;
    const timelineH = 46 + hitsH + 18;
    drawRoundedRect(ctx, pad, y, contentW, timelineH, 14);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    ctx.fillStyle = palette.text;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.textBaseline = "top";
    ctx.fillText(
      `${t.pool.fiveStarTimeline} (${activePool.fiveStarHistory.length})`,
      pad + 18,
      y + 15,
    );

    drawHitGrid(
      ctx,
      activePool.fiveStarHistory,
      activePool.softPity5Start,
      pad + 18,
      y + 44,
      contentW - 36,
      avatarImages,
      t,
      palette,
    );

    y += timelineH + 14;
  } else {
    // Full Account Overview: draw each active pool section
    for (const p of poolsToShow) {
      const cfg = getPoolConfig(p.poolId);
      const rows = Math.max(1, Math.ceil(p.fiveStarHistory.length / 4));
      const hitsH = p.fiveStarHistory.length > 0 ? rows * 60 + Math.max(0, rows - 1) * 10 : 44;
      const cardH = 94 + hitsH + 18;

      drawRoundedRect(ctx, pad, y, contentW, cardH, 14);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.stroke();

      ctx.fillStyle = palette.text;
      ctx.font = `700 14px ${FONT_STACK}`;
      ctx.textBaseline = "top";
      ctx.fillText(cfg.names[locale], pad + 18, y + 16);

      const metaParts = [
        `${p.totalPulls} ${t.app.pullsUnit}`,
        `5★ ${p.fiveStarCount}`,
        p.avgPullsPerFiveStar !== null
          ? `${t.pool.avgFiveStar} ${p.avgPullsPerFiveStar.toFixed(1)}`
          : null,
        p.hasFiftyFifty && p.fiftyFiftyWinRate !== null
          ? `${t.pool.fiftyFiftyRate} ${(p.fiftyFiftyWinRate * 100).toFixed(1)}%`
          : null,
      ]
        .filter(Boolean)
        .join("  ·  ");

      ctx.fillStyle = palette.secondary;
      ctx.font = `600 12px ${FONT_STACK}`;
      ctx.textAlign = "right";
      ctx.fillText(metaParts, pad + contentW - 18, y + 17);
      ctx.textAlign = "left";

      // Mini pity bar
      const barX = pad + 18;
      const barY = y + 46;
      const barW = contentW - 130;
      const isHot = p.pity5 >= p.softPity5Start;
      drawRoundedRect(ctx, barX, barY, barW, 8, 4);
      ctx.fillStyle = palette.subtle;
      ctx.fill();
      const fillW = Math.min(barW, (p.pity5 / Math.max(1, p.hardPity5)) * barW);
      if (fillW > 0) {
        drawRoundedRect(ctx, barX, barY, Math.max(8, fillW), 8, 4);
        ctx.fillStyle = isHot ? palette.rose : palette.gold;
        ctx.fill();
      }
      ctx.fillStyle = isHot ? palette.rose : palette.gold;
      ctx.font = `700 11.5px ${FONT_STACK}`;
      ctx.textAlign = "right";
      ctx.fillText(`${p.pity5} / ${p.hardPity5}`, pad + contentW - 18, y + 43);
      ctx.textAlign = "left";

      ctx.fillStyle = palette.muted;
      ctx.font = `500 11px ${FONT_STACK}`;
      ctx.fillText(`${t.pool.fiveStarTimeline} (${p.fiveStarHistory.length})`, pad + 18, y + 66);

      drawHitGrid(
        ctx,
        p.fiveStarHistory,
        p.softPity5Start,
        pad + 18,
        y + 88,
        contentW - 36,
        avatarImages,
        t,
        palette,
      );

      y += cardH + 14;
    }
  }

  // Footer
  ctx.fillStyle = palette.muted;
  ctx.font = `500 11.5px ${FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t.shareCard.footerNote, width / 2, totalH - pad / 2 - 12);

  return canvas.toDataURL("image/png");
}
