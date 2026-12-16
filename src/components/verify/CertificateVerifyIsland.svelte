<script lang="ts">
  import { onMount } from 'svelte';
  import {
    verifyCertificateBySerial,
    type VerifyCertificateResult,
  } from '../../lib/certificates/certificateService';
  import { generateQrDataUrl } from '../../lib/certificates/certificateRenderer';

  type LockPhase = 'idle' | 'testing' | 'unlocked' | 'jammed';

  let serialInput = $state('');
  let phase = $state<LockPhase>('idle');
  let result = $state<VerifyCertificateResult | null>(null);
  let errorMsg = $state('');
  let cardFlipped = $state(false);
  let qrPreviewUrl = $state('');
  let scanSupported = $state(false);
  let scanning = $state(false);
  let videoEl = $state<HTMLVideoElement | null>(null);
  let scanStream: MediaStream | null = null;

  // Starloom key-carving: carve physical key notches proportional to each character of the serial
  const keyNotches = $derived.by(() => {
    const clean = serialInput.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    return Array.from({ length: 8 }, (_, idx) => {
      const ch = clean[idx];
      if (!ch) return 0;
      const code = ch.charCodeAt(0);
      return 4 + ((code % 5) * 2.5);
    });
  });

  const pinOffsets = $derived.by(() => {
    if (phase === 'unlocked') return [0, 0, 0, 0, 0];
    if (phase === 'testing') return [-6, 4, -8, 3, -5];
    if (phase === 'jammed') return [-11, 9, -2, 11, -9];
    return [7, 5, 8, 4, 6];
  });

  async function runVerify(rawSerial?: string) {
    const target = (rawSerial ?? serialInput).trim().toUpperCase();
    if (!target) {
      errorMsg = 'Enter a certificate serial (e.g. ETC-2026-A7K9P2).';
      phase = 'jammed';
      window.setTimeout(() => {
        if (phase === 'jammed') phase = 'idle';
      }, 900);
      return;
    }

    serialInput = target;
    errorMsg = '';
    result = null;
    cardFlipped = false;
    phase = 'testing';

    try {
      const [found] = await Promise.all([
        verifyCertificateBySerial(target),
        new Promise((r) => window.setTimeout(r, 750)),
      ]);

      if (!found || !found.found) {
        phase = 'jammed';
        errorMsg = 'No verified credential matched that serial code.';
        return;
      }

      result = found;
      qrPreviewUrl = await generateQrDataUrl(found.serial, 220);
      phase = found.revoked_at ? 'jammed' : 'unlocked';
      if (found.revoked_at) {
        errorMsg = 'This credential was revoked by an ETC administrator.';
      }
    } catch (err) {
      phase = 'jammed';
      errorMsg = err instanceof Error ? err.message : 'Verification failed.';
    }
  }

  function stopScanner() {
    scanning = false;
    if (scanStream) {
      scanStream.getTracks().forEach((t) => t.stop());
      scanStream = null;
    }
  }

  async function startQrScan() {
    if (scanning) {
      stopScanner();
      return;
    }
    const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts?: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
    if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) return;

    try {
      scanStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      scanning = true;
      window.setTimeout(async () => {
        if (!videoEl || !scanStream) return;
        videoEl.srcObject = scanStream;
        await videoEl.play().catch(() => {});
        const detector = new DetectorCtor({ formats: ['qr_code'] });

        const tickScan = async () => {
          if (!scanning || !videoEl) return;
          try {
            const codes = await detector.detect(videoEl);
            const raw = codes[0]?.rawValue;
            if (raw) {
              stopScanner();
              try {
                const u = new URL(raw);
                const s = u.searchParams.get('serial');
                if (s) {
                  await runVerify(s);
                  return;
                }
              } catch {
                // Fall through to raw string serial check
              }
              await runVerify(raw);
              return;
            }
          } catch {
            // Continue scanning frames
          }
          if (scanning) window.setTimeout(tickScan, 250);
        };
        void tickScan();
      }, 80);
    } catch {
      stopScanner();
      errorMsg = 'Camera permission denied or unavailable on this device.';
    }
  }

  onMount(() => {
    scanSupported =
      typeof window !== 'undefined' &&
      'BarcodeDetector' in window &&
      Boolean(navigator.mediaDevices?.getUserMedia);

    const params = new URLSearchParams(window.location.search);
    const initialSerial = params.get('serial');
    if (initialSerial) {
      serialInput = initialSerial.toUpperCase();
      void runVerify(serialInput);
    }

    return () => {
      stopScanner();
    };
  });
</script>

<div class="grid gap-8 lg:grid-cols-12">
  <!-- Left: Starloom Key-Carving & Pin-Tumbler Padlock Stage -->
  <div class="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 lg:col-span-6">
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-display text-lg font-bold tracking-[-0.02em] text-[var(--color-text)]">
        Signature Key Lock
      </h2>
      <span
        class={[
          'rounded-full px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide',
          phase === 'unlocked'
            ? 'bg-[#0f766e]/12 text-[#0f766e]'
            : phase === 'jammed'
              ? 'bg-[#9e2f2c]/12 text-[#9e2f2c]'
              : phase === 'testing'
                ? 'bg-[#0b4cff]/12 text-[#0b4cff]'
                : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]',
        ]}
      >
        {phase === 'unlocked'
          ? 'Unlocked'
          : phase === 'jammed'
            ? 'Jammed'
            : phase === 'testing'
              ? 'Testing pins'
              : 'Ready'}
      </span>
    </div>

    <!-- Cutaway SVG Padlock + Carved Key Visual -->
    <div
      class={[
        'mt-5 flex flex-col items-center justify-center rounded-[14px] border border-[var(--color-border)] bg-[#f5f4f0] p-6',
        phase === 'jammed' ? 'lock-jam-shake' : '',
      ]}
    >
      <svg viewBox="0 0 280 185" class="w-full max-w-[280px]" aria-hidden="true">
        <!-- Padlock Shackle -->
        <path
          d="M96 74 V46 C96 22 184 22 184 46 V74"
          fill="none"
          stroke={phase === 'unlocked' ? '#0f766e' : phase === 'jammed' ? '#9e2f2c' : '#161513'}
          stroke-width="11"
          stroke-linecap="round"
          style={`transform-origin: 96px 74px; transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1); transform: ${phase === 'unlocked' ? 'translateY(-14px) rotate(-14deg)' : 'translateY(0)'};`}
        />

        <!-- Cutaway Lock Body -->
        <rect
          x="64"
          y="72"
          width="152"
          height="94"
          rx="16"
          fill="#fbfaf7"
          stroke="#161513"
          stroke-width="2.5"
        />

        <!-- Pin Tumbler Chambers -->
        {#each pinOffsets as offset, idx}
          {@const px = 94 + idx * 21}
          <rect
            x={px - 5}
            y="84"
            width="10"
            height="34"
            rx="3"
            fill="#ebe8e0"
            stroke="#161513"
            stroke-opacity="0.2"
          />
          <rect
            x={px - 4}
            y={94 + offset}
            width="8"
            height="16"
            rx="2.5"
            fill={phase === 'unlocked' ? '#0f766e' : phase === 'jammed' ? '#9e2f2c' : '#0b4cff'}
            style="transition: y 260ms cubic-bezier(0.22, 1, 0.36, 1), fill 220ms ease;"
          />
        {/each}

        <!-- Shear Line -->
        <line
          x1="78"
          y1="114"
          x2="202"
          y2="114"
          stroke="#161513"
          stroke-opacity="0.25"
          stroke-dasharray="4 3"
        />

        <!-- Dynamic Notched Brass/Ink Key -->
        <g
          style={`transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1); transform: translateX(${phase === 'testing' || phase === 'unlocked' ? 0 : -14}px);`}
        >
          <circle cx="52" cy="134" r="14" fill="#ffd166" stroke="#161513" stroke-width="2.2" />
          <circle cx="52" cy="134" r="4.5" fill="#f5f4f0" stroke="#161513" stroke-width="1.8" />
          <rect x="65" y="128" width="128" height="12" rx="3" fill="#ffd166" stroke="#161513" stroke-width="2" />
          {#each keyNotches as depth, idx}
            {#if depth > 0}
              <polygon
                points={`${86 + idx * 13},128 ${91 + idx * 13},${128 - depth} ${96 + idx * 13},128`}
                fill="#161513"
              />
            {/if}
          {/each}
        </g>
      </svg>

      <p class="mt-2 text-center font-mono text-xs text-[var(--color-text-muted)]">
        {#if phase === 'testing'}
          Pin tumblers aligning signature…
        {:else if phase === 'unlocked'}
          Signature verified against ETC registry.
        {:else if phase === 'jammed'}
          Key mismatch — check the printed serial or rescan QR.
        {:else}
          Type or scan a serial to carve the key teeth.
        {/if}
      </p>
    </div>

    <!-- Form & Optional Camera QR Scanner -->
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void runVerify();
      }}
      class="mt-5 space-y-3"
    >
      <label for="cert-serial-input" class="block text-xs font-semibold text-[var(--color-text)]">
        Certificate Serial Number
      </label>
      <div class="flex flex-col gap-2.5 sm:flex-row">
        <input
          id="cert-serial-input"
          type="text"
          bind:value={serialInput}
          placeholder="ETC-2026-XXXXXX"
          autocomplete="off"
          class="flex-1 rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-4 py-2.5 font-mono text-sm uppercase text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={phase === 'testing'}
          class="etc-spring-press inline-flex h-11 cursor-pointer items-center justify-center rounded-[10px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-strong)] disabled:opacity-60"
        >
          {phase === 'testing' ? 'Checking…' : 'Verify Key'}
        </button>
      </div>

      {#if scanSupported}
        <button
          type="button"
          onclick={startQrScan}
          class="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[9px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)]"
        >
          {scanning ? 'Stop Camera Scanner' : 'Scan Certificate QR'}
        </button>
      {/if}
    </form>

    {#if scanning}
      <div class="mt-4 overflow-hidden rounded-[12px] border border-[var(--color-border-strong)] bg-black">
        <video bind:this={videoEl} playsinline muted class="aspect-video w-full object-cover"></video>
      </div>
    {/if}

    {#if errorMsg}
      <p role="alert" class="mt-4 rounded-[10px] border border-[#9e2f2c]/30 bg-[#9e2f2c]/8 px-3.5 py-2.5 text-xs font-medium text-[#9e2f2c]">
        {errorMsg}
      </p>
    {/if}
  </div>

  <!-- Right: Verified 3D Flippable Credential Card -->
  <div class="flex flex-col justify-center lg:col-span-6">
    {#if result && !result.revoked_at}
      <div class="perspective-card">
        <button
          type="button"
          onclick={() => (cardFlipped = !cardFlipped)}
          class="card-flipper relative w-full cursor-pointer text-left"
          style={`transform: rotateY(${cardFlipped ? 180 : 0}deg);`}
          aria-label="Flip verified certificate details card"
        >
          <!-- Front Face: Verified Credential -->
          <div class="card-face rounded-[18px] border-2 border-[#161513] bg-[#fbfaf7] p-6 shadow-[5px_6px_0_#161513] sm:p-8">
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="font-mono text-xs font-semibold text-[#0f766e]">
                  Verified Credential
                </p>
                <h3 class="mt-1.5 font-display text-2xl font-bold tracking-[-0.025em] text-[#161513]">
                  {result.recipient_name}
                </h3>
              </div>
              <img src="/brand/etc.jpg" alt="ETC" class="h-10 w-10 rounded-[9px] border border-[#161513]/15 object-cover" />
            </div>

            <div class="mt-5 rounded-[12px] border border-[var(--color-border)] bg-[#f5f4f0] p-4">
              <p class="text-xs text-[var(--color-text-muted)]">Issued for</p>
              <p class="mt-0.5 font-display text-base font-bold text-[#161513]">
                {result.event_title}
              </p>
              <div class="mt-3 flex flex-wrap gap-4 font-mono text-[11px] text-[var(--color-text-muted)]">
                <span>Serial: {result.serial}</span>
                <span>
                  Issued: {new Date(result.issued_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              </div>
            </div>

            <p class="mt-5 text-xs font-medium text-[#0b4cff]">
              Flip card to view QR audit stamp
            </p>
          </div>

          <!-- Back Face: QR Pass -->
          <div class="card-face card-back absolute inset-0 rounded-[18px] border-2 border-[#161513] bg-[#161513] p-6 text-[#f5f4f0] shadow-[5px_6px_0_#0b4cff] sm:p-8">
            <div class="flex h-full flex-col items-center justify-between gap-4 text-center">
              <p class="font-mono text-xs font-semibold text-[#ffd166]">
                MVGR × ETC Official Registry
              </p>
              {#if qrPreviewUrl}
                <img
                  src={qrPreviewUrl}
                  alt={`QR for ${result.serial}`}
                  class="h-32 w-32 rounded-[10px] border-4 border-white bg-white p-1"
                />
              {/if}
              <div>
                <p class="font-mono text-sm font-bold text-white">{result.serial}</p>
                <p class="mt-1 text-xs text-white/70">Tap to flip back</p>
              </div>
            </div>
          </div>
        </button>
      </div>
    {:else}
      <div class="rounded-[16px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-8 text-center">
        <p class="font-display text-base font-bold text-[var(--color-text)]">
          Public QR Credential Registry
        </p>
        <p class="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
          Scan the QR printed on any ETC event certificate—or paste the serial on the left—to confirm the holder name matches MVGR College of Engineering records.
        </p>
      </div>
    {/if}
  </div>
</div>

<style>
  @keyframes jamShake {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-6px); }
    45% { transform: translateX(5px); }
    70% { transform: translateX(-3px); }
  }

  .lock-jam-shake {
    animation: jamShake 360ms ease-out;
  }

  .perspective-card {
    perspective: 1200px;
  }

  .card-flipper {
    transform-style: preserve-3d;
    transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .card-face {
    backface-visibility: hidden;
  }

  .card-back {
    transform: rotateY(180deg);
  }

  @media (prefers-reduced-motion: reduce) {
    .lock-jam-shake,
    .card-flipper {
      animation: none;
      transition: none;
    }
  }

  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
