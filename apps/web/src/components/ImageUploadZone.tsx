'use client';

import { useState, useRef, type ChangeEvent } from 'react';
import Image from 'next/image';
import { Upload, X, Image as ImageIcon } from 'lucide-react';

interface ImageUploadZoneProps {
  label: string;
  aspectRatio: 'square' | 'video'; // 'square' = 1:1, 'video' = 16:9
  description?: string;
  file: File | null;
  onFileSelect: (file: File | null) => void;
}

export function ImageUploadZone({
  label,
  aspectRatio,
  description,
  file,
  onFileSelect,
}: ImageUploadZoneProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (selectedFile: File | null) => {
    if (!selectedFile) {
      onFileSelect(null);
      setPreviewUrl(null);
      return;
    }

    // Max 5MB check
    if (selectedFile.size > 5 * 1024 * 1024) {
      alert('La imagen no debe superar los 5MB.');
      return;
    }

    onFileSelect(selectedFile);
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    handleFile(selected);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const droppedFile = e.dataTransfer.files?.[0] || null;
    handleFile(droppedFile);
  };

  const clearImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    onFileSelect(null);
    setPreviewUrl(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
          {label}
        </label>
        {description && <span className="text-[11px] text-mist/60">{description}</span>}
      </div>

      <div
        onClick={() => inputRef.current?.click()}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`relative cursor-pointer overflow-hidden rounded-xl border border-dashed transition-all group ${
          aspectRatio === 'square' ? 'aspect-square max-w-[200px]' : 'aspect-video w-full'
        } ${
          dragActive
            ? 'border-electricCyan bg-electricCyan/10'
            : 'border-slateVeil hover:border-electricCyan/60 bg-abyss/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleInputChange}
          className="hidden"
        />

        {previewUrl ? (
          <div className="relative w-full h-full">
            <Image
              src={previewUrl}
              alt="Previsualización"
              fill
              className="object-cover"
            />
            <div className="absolute inset-0 bg-abyss/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className="text-xs font-semibold text-luminous bg-carbon/80 px-3 py-1.5 rounded-lg border border-slateVeil">
                Cambiar imagen
              </span>
            </div>
            <button
              type="button"
              onClick={clearImage}
              className="absolute top-2 right-2 p-1.5 rounded-full bg-abyss/80 text-mist hover:text-red-400 hover:bg-abyss border border-slateVeil/50 transition-colors z-10"
              aria-label="Eliminar imagen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full p-4 text-center">
            <div className="w-10 h-10 rounded-full bg-slateVeil/40 border border-slateVeil flex items-center justify-center text-mist group-hover:text-electricCyan group-hover:border-electricCyan/50 transition-colors mb-2">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-xs font-medium text-luminous">
              Haz clic o arrastra aquí
            </p>
            <p className="text-[10px] text-mist/60 mt-0.5">
              PNG, JPG o WebP (Máx. 5MB)
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

