import QRCode from 'qrcode';

export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
}

export interface CertificateRenderTemplate {
  title: string;
  template_image_url: string;
  image_width: number;
  image_height: number;
  name_box: NormalizedBox;
  qr_box: NormalizedBox;
  serial_box: NormalizedBox;
}

const VERIFY_BASE_URL = 'https://etc-mvgr.pages.dev/verify';

export function buildVerifyUrl(serial: string): string {
  return `${VERIFY_BASE_URL}?serial=${encodeURIComponent(serial.trim().toUpperCase())}`;
}

export async function generateQrDataUrl(serial: string, sizePx = 280): Promise<string> {
  return QRCode.toDataURL(buildVerifyUrl(serial), {
    width: sizePx,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#161513',
      light: '#ffffff',
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load certificate template image.'));
    img.src = src;
  });
}

function clampBox(raw: unknown, fallback: NormalizedBox): NormalizedBox {
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Record<string, unknown>;
  const x = typeof r.x === 'number' ? Math.max(0, Math.min(0.95, r.x)) : fallback.x;
  const y = typeof r.y === 'number' ? Math.max(0, Math.min(0.95, r.y)) : fallback.y;
  const w = typeof r.w === 'number' ? Math.max(0.04, Math.min(1 - x, r.w)) : fallback.w;
  const h = typeof r.h === 'number' ? Math.max(0.03, Math.min(1 - y, r.h)) : fallback.h;
  const align = r.align === 'left' || r.align === 'right' || r.align === 'center' ? r.align : fallback.align;
  return {
    x,
    y,
    w,
    h,
    fontSize: typeof r.fontSize === 'number' ? r.fontSize : fallback.fontSize,
    color: typeof r.color === 'string' ? r.color : fallback.color,
    align,
  };
}

export async function renderCertificateToDataUrl(
  template: CertificateRenderTemplate,
  input: { recipientName: string; serial: string },
): Promise<string> {
  const baseImg = await loadImage(template.template_image_url);
  const w = baseImg.naturalWidth || template.image_width || 1600;
  const h = baseImg.naturalHeight || template.image_height || 1131;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.drawImage(baseImg, 0, 0, w, h);

  const nameBox = clampBox(template.name_box, {
    x: 0.2,
    y: 0.44,
    w: 0.6,
    h: 0.1,
    fontSize: 48,
    color: '#161513',
    align: 'center',
  });
  const qrBox = clampBox(template.qr_box, { x: 0.78, y: 0.72, w: 0.14, h: 0.19 });
  const serialBox = clampBox(template.serial_box, {
    x: 0.74,
    y: 0.92,
    w: 0.22,
    h: 0.04,
    fontSize: 18,
    color: '#5c5850',
    align: 'center',
  });

  // Draw Recipient Name auto-fitted to the dragged name_box
  const nx = nameBox.x * w;
  const ny = nameBox.y * h;
  const nw = nameBox.w * w;
  const nh = nameBox.h * h;
  const displayName = input.recipientName.trim() || 'Student Builder';
  let fontPx = Math.max(18, Math.round(nh * 0.64));
  ctx.fillStyle = nameBox.color || '#161513';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontPx}px "Bricolage Grotesque", "Instrument Sans", sans-serif`;
  while (ctx.measureText(displayName).width > nw * 0.96 && fontPx > 14) {
    fontPx -= 2;
    ctx.font = `700 ${fontPx}px "Bricolage Grotesque", "Instrument Sans", sans-serif`;
  }
  const align = nameBox.align || 'center';
  ctx.textAlign = align;
  const textX = align === 'left' ? nx + 8 : align === 'right' ? nx + nw - 8 : nx + nw * 0.5;
  ctx.fillText(displayName, textX, ny + nh * 0.5, nw);

  // Draw QR Code inside qr_box (maintain crisp 1:1 square inside box with clean white quiet zone)
  const qx = qrBox.x * w;
  const qy = qrBox.y * h;
  const qw = qrBox.w * w;
  const qh = qrBox.h * h;
  const qrSide = Math.max(48, Math.min(qw, qh));
  const qrDrawX = qx + (qw - qrSide) * 0.5;
  const qrDrawY = qy + (qh - qrSide) * 0.5;
  const qrDataUrl = await generateQrDataUrl(input.serial, Math.min(512, Math.max(220, Math.round(qrSide))));
  const qrImg = await loadImage(qrDataUrl);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrDrawX - 6, qrDrawY - 6, qrSide + 12, qrSide + 12);
  ctx.strokeStyle = 'rgba(22, 21, 19, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrDrawX - 6, qrDrawY - 6, qrSide + 12, qrSide + 12);
  ctx.drawImage(qrImg, qrDrawX, qrDrawY, qrSide, qrSide);

  // Draw Certificate Serial string inside serial_box
  const sx = serialBox.x * w;
  const sy = serialBox.y * h;
  const sw = serialBox.w * w;
  const sh = serialBox.h * h;
  const sFontPx = Math.max(11, Math.min(26, Math.round(sh * 0.58)));
  ctx.fillStyle = serialBox.color || '#5c5850';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${sFontPx}px "JetBrains Mono", monospace`;
  ctx.fillText(input.serial.toUpperCase(), sx + sw * 0.5, sy + sh * 0.5, sw);

  return canvas.toDataURL('image/png');
}

export async function downloadCertificatePng(
  template: CertificateRenderTemplate,
  input: { recipientName: string; serial: string },
): Promise<string> {
  const dataUrl = await renderCertificateToDataUrl(template, input);
  const safeFile = `${input.serial.toUpperCase()}-ETC-Certificate.png`;

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = safeFile;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();

  return dataUrl;
}
