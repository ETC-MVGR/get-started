<script lang="ts">
  import { onMount } from 'svelte';
  import {
    listMyCertificates,
    markCertificateDownloaded,
    type StudentCertificateItem,
  } from '../../lib/certificates/certificateService';
  import {
    downloadCertificatePng,
    generateQrDataUrl,
    renderCertificateToDataUrl,
    type NormalizedBox,
  } from '../../lib/certificates/certificateRenderer';

  interface Props {
    holderName: string;
    onNameLocked?: () => void;
  }

  let { holderName, onNameLocked }: Props = $props();

  let loading = $state(true);
  let items = $state<StudentCertificateItem[]>([]);
  let flippedIds = $state<Record<string, boolean>>({});
  let qrBySerial = $state<Record<string, string>>({});
  let previewByCert = $state<Record<string, string>>({});
  let downloadingId = $state<string | null>(null);
  let statusMsg = $state('');

  function toggleFlip(id: string) {
    flippedIds = { ...flippedIds, [id]: !flippedIds[id] };
  }

  async function handleDownload(item: StudentCertificateItem) {
    if (!item.template || downloadingId) return;
    downloadingId = item.certificate.id;
    statusMsg = '';
    try {
      const renderTemplate = {
        title: item.template.title,
        template_image_url: item.template.template_image_url,
        image_width: item.template.image_width,
        image_height: item.template.image_height,
        name_box: item.template.name_box as unknown as NormalizedBox,
        qr_box: item.template.qr_box as unknown as NormalizedBox,
        serial_box: item.template.serial_box as unknown as NormalizedBox,
      };
      const displayName = holderName.trim() || item.certificate.recipient_name;
      await downloadCertificatePng(renderTemplate, {
        recipientName: displayName,
        serial: item.certificate.serial,
      });

      const locked = await markCertificateDownloaded(item.certificate.id);
      if (locked) {
        onNameLocked?.();
      }
      statusMsg = `Downloaded ${item.certificate.serial}. Verified certificate name is now locked.`;
    } catch (err) {
      statusMsg = err instanceof Error ? err.message : 'Download failed.';
    } finally {
      downloadingId = null;
    }
  }

  onMount(() => {
    void (async () => {
      items = await listMyCertificates();
      loading = false;

      for (const item of items) {
        try {
          const qr = await generateQrDataUrl(item.certificate.serial, 180);
          qrBySerial = { ...qrBySerial, [item.certificate.serial]: qr };
          if (item.template) {
            const preview = await renderCertificateToDataUrl(
              {
                title: item.template.title,
                template_image_url: item.template.template_image_url,
                image_width: item.template.image_width,
                image_height: item.template.image_height,
                name_box: item.template.name_box as unknown as NormalizedBox,
                qr_box: item.template.qr_box as unknown as NormalizedBox,
                serial_box: item.template.serial_box as unknown as NormalizedBox,
              },
              {
                recipientName: holderName.trim() || item.certificate.recipient_name,
                serial: item.certificate.serial,
              },
            );
            previewByCert = { ...previewByCert, [item.certificate.id]: preview };
          }
        } catch {
          // Non-fatal preview generation failure
        }
      }
    })();
  });
</script>

<div
  data-tour-wallet
  data-tour="cert-wallet"
  class="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[0_6px_22px_rgba(22,21,19,0.04)]"
>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <h2 class="font-display text-lg font-bold tracking-[-0.02em] text-[var(--color-text)]">
        Certificate Wallet
      </h2>
      <p class="mt-0.5 text-xs text-[var(--color-text-muted)]">
        Tap any card to flip between certificate preview and scannable QR pass.
      </p>
    </div>
    <span class="rounded-full bg-[var(--color-surface-elevated)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--color-text)]">
      {items.length}
    </span>
  </div>

  {#if statusMsg}
    <p role="status" class="mt-3 rounded-[10px] border border-[#0f766e]/25 bg-[#0f766e]/8 px-3 py-2 text-xs font-medium text-[#0f766e]">
      {statusMsg}
    </p>
  {/if}

  {#if loading}
    <div class="mt-4 h-36 animate-pulse rounded-[12px] bg-[var(--color-surface-elevated)]"></div>
  {:else if items.length === 0}
    <div class="mt-4 rounded-[12px] border border-dashed border-[var(--color-border-strong)] p-6 text-center text-xs text-[var(--color-text-muted)]">
      No certificates issued yet. Attend campus sessions and watch here after events conclude.
    </div>
  {:else}
    <div class="mt-4 grid gap-4 sm:grid-cols-2">
      {#each items as item (item.certificate.id)}
        {@const flipped = Boolean(flippedIds[item.certificate.id])}
        <div class="wallet-card space-y-2.5">
          <button
            type="button"
            onclick={() => toggleFlip(item.certificate.id)}
            class="wallet-flipper relative block w-full cursor-pointer text-left"
            style={`transform: rotateY(${flipped ? 180 : 0}deg);`}
          >
            <!-- Front: Live Rendered Certificate Preview -->
            <div class="wallet-face rounded-[14px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] p-3.5">
              {#if previewByCert[item.certificate.id]}
                <img
                  src={previewByCert[item.certificate.id]}
                  alt={item.eventTitle}
                  class="aspect-[16/11] w-full rounded-[8px] border border-[var(--color-border)] object-cover"
                />
              {:else}
                <div class="flex aspect-[16/11] items-center justify-center rounded-[8px] bg-[#ebe8e0] text-xs text-[var(--color-text-muted)]">
                  Rendering certificate…
                </div>
              {/if}
              <div class="mt-2.5 flex items-center justify-between gap-2">
                <p class="truncate font-display text-sm font-bold text-[var(--color-text)]">
                  {item.eventTitle}
                </p>
                <span class="font-mono text-[10px] font-semibold text-[#0b4cff]">Flip QR</span>
              </div>
            </div>

            <!-- Back: Ticket / Verification Pass -->
            <div class="wallet-face wallet-back absolute inset-0 flex flex-col items-center justify-between rounded-[14px] border-2 border-[#161513] bg-[#161513] p-4 text-center text-[#f5f4f0]">
              <span class="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#ffd166]">
                SCAN AT VERIFY
              </span>
              {#if qrBySerial[item.certificate.serial]}
                <img
                  src={qrBySerial[item.certificate.serial]}
                  alt={item.certificate.serial}
                  class="h-28 w-28 rounded-[8px] border-4 border-white bg-white p-1"
                />
              {/if}
              <div>
                <p class="font-mono text-xs font-bold">{item.certificate.serial}</p>
                <p class="mt-0.5 text-[11px] text-white/70">Tap to flip front</p>
              </div>
            </div>
          </button>

          <div class="flex items-center justify-between gap-2">
            <a
              href={`/verify?serial=${encodeURIComponent(item.certificate.serial)}`}
              class="font-mono text-[11px] font-semibold text-[#0b4cff] hover:underline"
            >
              Verify Page
            </a>
            <button
              type="button"
              disabled={downloadingId === item.certificate.id}
              onclick={() => void handleDownload(item)}
              class="etc-spring-press cursor-pointer rounded-[9px] bg-[var(--color-text)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-bg)] hover:bg-[#0b4cff] disabled:opacity-60"
            >
              {downloadingId === item.certificate.id ? 'Preparing…' : 'Download PNG'}
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .wallet-card {
    perspective: 1100px;
  }

  .wallet-flipper {
    transform-style: preserve-3d;
    transition: transform 560ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .wallet-face {
    backface-visibility: hidden;
  }

  .wallet-back {
    transform: rotateY(180deg);
  }

  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
