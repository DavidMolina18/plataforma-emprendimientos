import QRCode from 'qrcode';

export const QR_CTA = 'Escanea para ver novedades y ubicación';
export type QrCardInput = { origin: string; slug: string; name: string; logo?: string | null };
export type QrCard = { target: string; image: string; filename: string };
export const QR_OPTIONS = {
  width: 608, margin: 4, errorCorrectionLevel: 'M' as const,
  color: { dark: '#040714ff', light: '#ffffffff' },
};

export function trackedProfileUrl(origin: string, slug: string): string {
  const base = new URL(origin);
  if (!['http:', 'https:'].includes(base.protocol)) throw new Error('Invalid public origin');
  return `${base.origin}/emprendimientos/${encodeURIComponent(slug)}?ref=qr`;
}

export function qrFilename(slug: string): string {
  return `qr-${slug.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || 'emprendimiento'}.png`;
}

export async function encodeBusinessQr(target: string): Promise<string> {
  return QRCode.toDataURL(target, QR_OPTIONS);
}

/** CORS-clean images only; optional logos can fail without blocking the QR card. */
function loadCardImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const finish = (error?: Error) => {
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      if (error) { image.src = ''; reject(error); } else resolve(image);
    };
    const timer = setTimeout(() => finish(new Error('Image timeout')), 3000);
    image.crossOrigin = 'anonymous';
    image.onload = () => finish();
    image.onerror = () => finish(new Error('Image unavailable'));
    image.src = src;
  });
}

type CardPlatform = {
  canvas(): HTMLCanvasElement;
  image(src: string): Promise<CanvasImageSource>;
  encode(target: string): Promise<string>;
};
const browserPlatform: CardPlatform = {
  canvas: () => document.createElement('canvas'), image: loadCardImage, encode: encodeBusinessQr,
};

/** Entire printable card, not a QR-only export. Drawing stays testable without a DOM. */
export function composeQrCard(
  canvas: HTMLCanvasElement, input: QrCardInput, target: string, qr: CanvasImageSource, logo?: CanvasImageSource,
): void {
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#040714';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.fillStyle = '#33ddff';
  ctx.fillRect(40, 40, 944, 4);
  ctx.textAlign = 'center';
  const fitText = (text: string, y: number, initial: number, max: number) => {
    let size = initial;
    ctx.font = `bold ${size}px sans-serif`;
    while (size > 12 && ctx.measureText(text).width > max) ctx.font = `bold ${--size}px sans-serif`;
    ctx.fillText(text, 512, y, max);
  };
  if (logo) {
    // Keep the optional identity image out of the QR and its quiet zone.
    ctx.drawImage(logo, 472, 64, 80, 80);
  }
  ctx.fillStyle = '#fafafa';
  fitText(input.name, 194, 40, 900);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(192, 224, 640, 640);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, 208, 240, 608, 608);
  ctx.fillStyle = '#33ddff';
  fitText(QR_CTA, 918, 34, 920);
  ctx.fillStyle = '#b7b8bd';
  const url = new URL(target);
  const shortUrl = `${url.host}/emprendimientos/${input.slug}`;
  fitText(shortUrl.length > 85 ? `${shortUrl.slice(0, 82)}...` : shortUrl, 970, 22, 900);
}

export async function renderPrintableCard(input: QrCardInput, platform = browserPlatform): Promise<QrCard> {
  const target = trackedProfileUrl(input.origin, input.slug);
  const qr = await platform.image(await platform.encode(target));
  let logo: CanvasImageSource | undefined;
  if (input.logo) {
    try {
      const url = new URL(input.logo, input.origin);
      const safeProtocol = url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === new URL(input.origin).origin);
      if (safeProtocol && !url.username && !url.password) logo = await platform.image(url.href);
    } catch {
      // Logo loading is optional; never substitute a fake identity image.
    }
  }
  const canvas = platform.canvas();
  let image: string;
  try {
    composeQrCard(canvas, input, target, qr, logo);
    image = canvas.toDataURL('image/png');
  } catch (error) {
    if (!logo) throw error;
    // Reset canvas also resets origin-clean state before retrying without a logo.
    composeQrCard(canvas, input, target, qr);
    image = canvas.toDataURL('image/png');
  }
  if (!image.startsWith('data:image/png;base64,')) throw new Error('PNG export unavailable');
  return { target, image, filename: qrFilename(input.slug) };
}

export type QrKitState = { loading: boolean; busy: boolean; card: QrCard | null; error: string | null; notice: string | null };
export function createQrKitController(options: {
  build(): Promise<QrCard>; write(target: string): Promise<void>; download(card: QrCard): void;
}) {
  let state: QrKitState = { loading: true, busy: false, card: null, error: null, notice: null };
  let active = false;
  let generation = 0;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<QrKitState>) => {
    state = { ...state, ...patch }; listeners.forEach((listener) => listener());
  };
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => state,
    async start() {
      active = true;
      const current = ++generation;
      publish({ loading: true, busy: false, card: null, error: null, notice: null });
      try {
        const card = await options.build();
        if (active && current === generation) publish({ loading: false, card });
      } catch {
        if (active && current === generation) publish({ loading: false, error: 'No fue posible generar la tarjeta QR. Intenta de nuevo.' });
      }
    },
    async copy() {
      if (!active || !state.card || state.busy) return;
      const current = generation;
      const card = state.card;
      publish({ busy: true, error: null, notice: null });
      try {
        await options.write(card.target);
        if (active && current === generation) publish({ busy: false, notice: 'Enlace QR copiado.' });
      } catch {
        if (active && current === generation) publish({ busy: false, error: 'No se pudo copiar el enlace. Selecciona y copia la URL visible.' });
      }
    },
    download() {
      if (!active || !state.card || state.busy) return;
      publish({ error: null, notice: null });
      try { options.download(state.card); }
      catch { publish({ error: 'No se pudo iniciar la descarga. Intenta de nuevo.' }); }
    },
    dispose() { active = false; generation++; },
  };
}
