function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function formatInline(escapedText: string): string {
  // Links: [label](url)
  let out = escapedText.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, url: string) => {
    const safe = sanitizeHref(url.replaceAll('&amp;', '&'));
    if (!safe) return label;
    const isExternal = /^https?:/i.test(safe);
    const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(safe)}"${extra} class="text-[var(--color-accent)] underline underline-offset-2 hover:text-[var(--color-accent-strong)]">${label}</a>`;
  });

  // Inline code
  out = out.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-[var(--color-surface-elevated)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--color-text)]">$1</code>',
  );
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-[var(--color-text)]">$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

/**
 * Renders Markdown safely without allowing raw HTML injection.
 * Every text node is HTML-escaped before Markdown tokens are expanded.
 */
export function renderSafeMarkdown(markdown: string): string {
  const source = markdown.replace(/\r\n?/g, '\n').trim();
  if (!source) return '';

  const lines = source.split('\n');
  const htmlParts: string[] = [];
  let inCodeFence = false;
  let codeLines: string[] = [];
  let listMode: 'ul' | 'ol' | null = null;
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length === 0) return;
    const joined = formatInline(escapeHtml(paraLines.join(' ')));
    htmlParts.push(`<p class="leading-relaxed text-[var(--color-text-muted)]">${joined}</p>`);
    paraLines = [];
  };

  const flushList = () => {
    if (!listMode) return;
    htmlParts.push(listMode === 'ul' ? '</ul>' : '</ol>');
    listMode = null;
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      flushPara();
      flushList();
      if (!inCodeFence) {
        inCodeFence = true;
        codeLines = [];
      } else {
        inCodeFence = false;
        htmlParts.push(
          `<pre class="overflow-x-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 font-mono text-xs text-[var(--color-text)]"><code>${escapeHtml(
            codeLines.join('\n'),
          )}</code></pre>`,
        );
      }
      continue;
    }

    if (inCodeFence) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      const level = headingMatch[1].length;
      const content = formatInline(escapeHtml(headingMatch[2]));
      const cls =
        level === 1
          ? 'text-xl font-bold tracking-tight text-[var(--color-text)]'
          : level === 2
            ? 'text-lg font-bold tracking-tight text-[var(--color-text)]'
            : 'text-base font-semibold text-[var(--color-text)]';
      htmlParts.push(`<h${level + 1} class="${cls}">${content}</h${level + 1}>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushPara();
      flushList();
      const content = formatInline(escapeHtml(trimmed.slice(2)));
      htmlParts.push(
        `<blockquote class="border-l-2 border-[var(--color-accent)] pl-3 text-sm italic text-[var(--color-text-muted)]">${content}</blockquote>`,
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (listMode !== 'ul') {
        flushList();
        listMode = 'ul';
        htmlParts.push('<ul class="list-disc space-y-1 pl-5 text-sm text-[var(--color-text-muted)]">');
      }
      htmlParts.push(`<li>${formatInline(escapeHtml(ulMatch[1]))}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (listMode !== 'ol') {
        flushList();
        listMode = 'ol';
        htmlParts.push('<ol class="list-decimal space-y-1 pl-5 text-sm text-[var(--color-text-muted)]">');
      }
      htmlParts.push(`<li>${formatInline(escapeHtml(olMatch[1]))}</li>`);
      continue;
    }

    flushList();
    paraLines.push(trimmed);
  }

  flushPara();
  flushList();
  if (inCodeFence && codeLines.length > 0) {
    htmlParts.push(
      `<pre class="overflow-x-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 font-mono text-xs text-[var(--color-text)]"><code>${escapeHtml(
        codeLines.join('\n'),
      )}</code></pre>`,
    );
  }

  return htmlParts.join('\n');
}
