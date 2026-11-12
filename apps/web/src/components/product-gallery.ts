import type { BusinessGalleryImage } from '../types/business';

export function orderedGallery(images: readonly BusinessGalleryImage[] = []): BusinessGalleryImage[] {
  return [...images].sort((a, b) => a.display_order - b.display_order || a.id.localeCompare(b.id));
}

export function galleryDescription(image: BusinessGalleryImage, businessName: string, index: number): string {
  return image.caption?.trim() || `Producto ${index + 1} de ${businessName}`;
}

/** Bounded navigation; disabled controls and keyboard actions share this rule. */
export function galleryIndex(index: number, direction: number, length: number): number {
  return Math.max(0, Math.min(Math.max(0, length - 1), index + direction));
}

export function galleryMotion(reduced: boolean) {
  return {
    initial: { opacity: reduced ? 1 : 0, scale: reduced ? 1 : 0.97 },
    animate: { opacity: 1, scale: 1 },
    transition: { duration: reduced ? 0 : 0.2 },
  };
}
