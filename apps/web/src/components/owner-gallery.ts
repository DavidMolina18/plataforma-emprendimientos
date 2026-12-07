import type { BusinessAnalytics, BusinessGalleryImage } from '../types/business';
import { deleteGalleryImage, fetchBusinessAnalytics, fetchMyBusiness, OwnerApiError, uploadGalleryImage } from '../lib/api';
import { orderedGallery } from './product-gallery';

export function clickViewRatio(data: BusinessAnalytics | null): string {
  if (!data || data.views_count === undefined || data.total_whatsapp_clicks === undefined || data.views_count <= 0) return '—';
  const ratio = (data.total_whatsapp_clicks / data.views_count) * 100;
  return Number.isFinite(ratio) ? `${ratio.toLocaleString('es', { maximumFractionDigits: 1 })} %` : '—';
}

export function validateGalleryUpload(file: File | null, caption: string, count: number): string | null {
  if (count >= 5) return 'La galería admite hasta cinco imágenes. Elimina una antes de subir otra.';
  if (!file) return 'Selecciona una imagen.';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Selecciona una imagen JPEG, PNG o WebP.';
  if (!file.size || file.size > 5 * 1024 * 1024) return 'La imagen debe tener contenido y no superar 5 MiB.';
  if (caption.trim().length > 200) return 'La descripción no puede superar los 200 caracteres.';
  return null;
}

export interface OwnerGalleryState {
  data: BusinessAnalytics | null;
  loading: boolean;
  busy: boolean;
  needsRefresh: boolean;
  readError: string | null;
  mutationError: string | null;
  notice: string | null;
  failedDeletes: BusinessGalleryImage[];
}
interface Dependencies {
  read(signal: AbortSignal): Promise<BusinessAnalytics | null>;
  upload(file: File, caption: string, signal: AbortSignal): Promise<BusinessGalleryImage>;
  remove(id: string, signal: AbortSignal): Promise<unknown>;
  stillOwnsBusiness(signal: AbortSignal): Promise<boolean>;
}

export function createOwnerGallerySession(businessId: string, token: string, api = {
  fetchMyBusiness, fetchBusinessAnalytics, uploadGalleryImage, deleteGalleryImage,
}) {
  return new OwnerGallerySession({
    read: async (signal) => {
      const owned = await api.fetchMyBusiness(token, signal);
      if (signal.aborted) return null;
      if (owned?.id !== businessId) throw new OwnerApiError(409, 'El emprendimiento activo cambió. Recarga el panel.');
      return api.fetchBusinessAnalytics(token, signal);
    },
    upload: (file, caption, signal) => api.uploadGalleryImage(businessId, file, caption, token, signal),
    remove: (id, signal) => api.deleteGalleryImage(businessId, id, token, signal),
    stillOwnsBusiness: async (signal) => (await api.fetchMyBusiness(token, signal))?.id === businessId,
  });
}

/** One instance per token/business owner, independent of React keys. Owns synchronous write locking,
 * aborts and generations; a cancelled transport cannot overwrite newer state. */
export class OwnerGallerySession {
  private state: OwnerGalleryState = { data: null, loading: true, busy: false, needsRefresh: true,
    readError: null, mutationError: null, notice: null, failedDeletes: [] };
  private listeners = new Set<() => void>();
  private active = false;
  private epoch = 0;
  private readVersion = 0;
  private readController?: AbortController;
  private writeController?: AbortController;
  constructor(private readonly api: Dependencies) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(change: Partial<OwnerGalleryState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
  start() {
    this.active = true;
    this.epoch += 1;
    this.update({ busy: false });
    return this.load();
  }
  dispose() {
    this.active = false;
    this.epoch += 1;
    this.readVersion += 1;
    this.readController?.abort();
    this.writeController?.abort();
  }
  refresh() { if (this.state.busy) return Promise.resolve(); return this.load(); }
  private async load() {
    if (!this.active) return;
    const epoch = this.epoch;
    const version = ++this.readVersion;
    this.readController?.abort();
    const controller = new AbortController();
    this.readController = controller;
    const current = () => this.active && epoch === this.epoch && version === this.readVersion;
    this.update({ loading: true, readError: null, needsRefresh: true });
    try {
      const data = await this.api.read(controller.signal);
      if (current()) this.update({ data: data ? { ...data, gallery: orderedGallery(data.gallery) } : null,
        needsRefresh: false, readError: data ? null : 'No hay un emprendimiento activo para estas métricas.',
        ...(!data ? { failedDeletes: [] } : {}) });
    } catch (error) {
      if (current()) this.update({ readError: error instanceof OwnerApiError ? error.message : 'No fue posible actualizar las métricas y la galería. Vuelve a intentarlo.',
        ...((error instanceof OwnerApiError && [401, 403, 409].includes(error.status)) ? { data: null, failedDeletes: [] } : {}) });
    } finally {
      if (current()) this.update({ loading: false });
    }
  }
  upload(file: File | null, caption: string): Promise<boolean> {
    const error = validateGalleryUpload(file, caption, this.state.data?.gallery.length ?? 0);
    if (error) { if (this.active && !this.state.busy) this.update({ mutationError: error }); return Promise.resolve(false); }
    return this.mutate(() => this.api.upload(file!, caption.trim(), this.writeController!.signal));
  }
  remove(image: BusinessGalleryImage): Promise<boolean> {
    const retry = this.state.failedDeletes.some((entry) => entry.id === image.id);
    return this.mutate(async () => {
      try { await this.api.remove(image.id, this.writeController!.signal); }
      catch (error) {
        // A tombstone retry can find an already-completed deletion. A 404 is
        // not success until the current session still owns THIS business.
        if (!(retry && error instanceof OwnerApiError && error.status === 404 &&
          await this.api.stillOwnsBusiness(this.writeController!.signal))) throw error;
      }
      return image;
    }, image);
  }
  private async mutate(operation: () => Promise<BusinessGalleryImage>, deleting?: BusinessGalleryImage): Promise<boolean> {
    if (!this.active || this.state.busy || this.state.loading || this.state.needsRefresh || !this.state.data) return false;
    const epoch = this.epoch;
    const current = () => this.active && epoch === this.epoch;
    this.readController?.abort();
    this.readVersion += 1;
    this.writeController = new AbortController();
    this.update({ busy: true, mutationError: null, notice: null });
    let succeeded = false;
    try {
      const image = await operation();
      if (!current()) return false;
      succeeded = true;
      const gallery = this.state.data!.gallery.filter((entry) => entry.id !== image.id);
      if (!deleting) gallery.push(image);
      this.update({ data: { ...this.state.data!, gallery: orderedGallery(gallery) },
        failedDeletes: this.state.failedDeletes.filter((entry) => entry.id !== image.id),
        notice: deleting ? 'Imagen eliminada.' : 'Imagen guardada.' });
    } catch (error) {
      if (!current()) return false;
      this.update({ mutationError: error instanceof OwnerApiError ? error.message : 'No fue posible confirmar la operación. Actualiza los datos antes de intentarlo de nuevo.',
        failedDeletes: deleting ? [...this.state.failedDeletes.filter((entry) => entry.id !== deleting.id), deleting] : this.state.failedDeletes });
    } finally {
      if (current()) {
        // Read failures do not turn a confirmed mutation into a false failure.
        await this.load();
        if (current()) this.update({ busy: false });
      }
    }
    return current() && succeeded;
  }
}
