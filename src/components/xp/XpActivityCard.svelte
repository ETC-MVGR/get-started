<script lang="ts">
  import { onMount } from 'svelte';
  import { getMyXpSummary, type XpSummary } from '../../lib/xp/xpService';

  let loading = $state(true);
  let summary = $state<XpSummary | null>(null);
  let displayXp = $state(0);

  const outerCircumference = 2 * Math.PI * 52;
  const midCircumference = 2 * Math.PI * 40;
  const innerCircumference = 2 * Math.PI * 28;

  const outerOffset = $derived(
    summary ? outerCircumference * (1 - Math.min(1, summary.progressPct / 100)) : outerCircumference,
  );
  const midPct = $derived(summary ? Math.min(100, summary.eventsCount * 25) : 0);
  const midOffset = $derived(midCircumference * (1 - midPct / 100));
  const innerPct = $derived(summary ? Math.min(100, summary.submissionsCount * 20) : 0);
  const innerOffset = $derived(innerCircumference * (1 - innerPct / 100));

  function animateCounter(target: number) {
    const start = performance.now();
    const duration = 850;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      displayXp = Math.round(target * eased);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  onMount(() => {
    void (async () => {
      summary = await getMyXpSummary();
      loading = false;
      animateCounter(summary.totalXp);
    })();
  });
</script>

<div
  data-tour-xp
  data-tour="xp-rings"
  class="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[0_6px_22px_rgba(22,21,19,0.04)]"
>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="font-display text-lg font-bold tracking-[-0.02em] text-[var(--color-text)]">
        Builder Experience
      </h2>
      <p class="mt-0.5 text-xs text-[var(--color-text-muted)]">
        Earn +100 EXP per verified event and +50 EXP per approved workflow task.
      </p>
    </div>

    {#if summary}
      <span class="rounded-full border border-[#0b4cff]/25 bg-[#0b4cff]/8 px-3 py-1 font-mono text-xs font-semibold text-[#0b4cff]">
        {summary.tier.name}
      </span>
    {/if}
  </div>

  {#if loading}
    <div class="mt-6 flex items-center gap-5">
      <div class="h-28 w-28 animate-pulse rounded-full bg-[var(--color-surface-elevated)]"></div>
      <div class="flex-1 space-y-2.5">
        <div class="h-4 w-32 animate-pulse rounded bg-[var(--color-surface-elevated)]"></div>
        <div class="h-3 w-48 animate-pulse rounded bg-[var(--color-surface-elevated)]"></div>
      </div>
    </div>
  {:else if summary}
    <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <!-- Concentric Multi-Ring Activity Gauge -->
      <div class="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" class="h-full w-full -rotate-90" aria-hidden="true">
          <!-- Track rings -->
          <circle cx="60" cy="60" r="52" stroke="#ebe8e0" stroke-width="8" fill="none" />
          <circle cx="60" cy="60" r="40" stroke="#ebe8e0" stroke-width="8" fill="none" />
          <circle cx="60" cy="60" r="28" stroke="#ebe8e0" stroke-width="8" fill="none" />

          <!-- Outer ring: Rank EXP -->
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke="#0b4cff"
            stroke-width="8"
            stroke-linecap="round"
            fill="none"
            stroke-dasharray={outerCircumference}
            stroke-dashoffset={outerOffset}
            style="transition: stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1);"
          />
          <!-- Middle ring: Attended Events -->
          <circle
            cx="60"
            cy="60"
            r="40"
            stroke="#0f766e"
            stroke-width="8"
            stroke-linecap="round"
            fill="none"
            stroke-dasharray={midCircumference}
            stroke-dashoffset={midOffset}
            style="transition: stroke-dashoffset 1000ms cubic-bezier(0.22, 1, 0.36, 1);"
          />
          <!-- Inner ring: Approved Submissions -->
          <circle
            cx="60"
            cy="60"
            r="28"
            stroke="#9e2f2c"
            stroke-width="8"
            stroke-linecap="round"
            fill="none"
            stroke-dasharray={innerCircumference}
            stroke-dashoffset={innerOffset}
            style="transition: stroke-dashoffset 1100ms cubic-bezier(0.22, 1, 0.36, 1);"
          />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span class="font-display text-lg font-bold tabular-nums text-[var(--color-text)]">
            {displayXp}
          </span>
          <span class="font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">EXP</span>
        </div>
      </div>

      <!-- Ring Breakdown Stats -->
      <div class="grid w-full flex-1 grid-cols-3 gap-2.5">
        <div class="rounded-[11px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
          <p class="font-mono text-[10px] font-semibold uppercase text-[#0b4cff]">Next Tier</p>
          <p class="mt-1 font-display text-lg font-bold tabular-nums text-[var(--color-text)]">
            {summary.progressPct}%
          </p>
          <p class="text-[11px] text-[var(--color-text-muted)]">{summary.tier.nextXp} XP goal</p>
        </div>

        <div class="rounded-[11px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
          <p class="font-mono text-[10px] font-semibold uppercase text-[#0f766e]">Events</p>
          <p class="mt-1 font-display text-lg font-bold tabular-nums text-[var(--color-text)]">
            {summary.eventsCount}
          </p>
          <p class="text-[11px] text-[var(--color-text-muted)]">{summary.eventsXp} XP</p>
        </div>

        <div class="rounded-[11px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
          <p class="font-mono text-[10px] font-semibold uppercase text-[#9e2f2c]">Tasks</p>
          <p class="mt-1 font-display text-lg font-bold tabular-nums text-[var(--color-text)]">
            {summary.submissionsCount}
          </p>
          <p class="text-[11px] text-[var(--color-text-muted)]">{summary.submissionsXp} XP</p>
        </div>
      </div>
    </div>

    {#if summary.entries.length > 0}
      <div class="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3.5">
        {#each summary.entries.slice(0, 4) as entry (entry.id)}
          <span class="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1 text-[11px] text-[var(--color-text)]">
            <span class="font-mono font-bold text-[#0f766e]">+{entry.points} XP</span>
            <span class="max-w-[180px] truncate text-[var(--color-text-muted)]">{entry.reason}</span>
          </span>
        {/each}
      </div>
    {/if}
  {/if}
</div>
