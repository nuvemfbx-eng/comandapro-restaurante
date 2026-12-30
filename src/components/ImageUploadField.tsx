import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Link2, Trash2, Upload } from 'lucide-react';
import { compressImageFile, CompressImageOptions } from '../lib/imageUpload';

interface ImageUploadFieldProps {
  label: string;
  value?: string;
  onChange: (nextUrl: string) => void;
  onError?: (message: string) => void;
  helperText?: string;
  aspectClass?: string;
  compressOptions?: CompressImageOptions;
  compact?: boolean;
}

export function ImageUploadField({
  label,
  value = '',
  onChange,
  onError,
  helperText,
  aspectClass = 'h-32 w-44',
  compressOptions,
  compact = false,
}: ImageUploadFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(() => Boolean(value && value.startsWith('http')));
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setProcessing(true);
    try {
      const optimized = await compressImageFile(file, compressOptions);
      onChange(optimized);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar imagem';
      if (onError) onError(msg);
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      {label && <label className="cp-label">{label}</label>}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) handleFile(dropped);
        }}
        className={`flex flex-col gap-3 rounded-2xl border p-3 transition sm:flex-row sm:items-center ${
          dragOver
            ? 'border-brand-500 bg-brand-50/50 dark:border-brand-500 dark:bg-brand-950/30'
            : 'border-stone-200 bg-stone-50/70 dark:border-slate-800 dark:bg-slate-900/50'
        }`}
      >
        {/* Preview Box */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className={`group relative shrink-0 cursor-pointer overflow-hidden rounded-xl border border-stone-200 bg-white dark:border-slate-700 dark:bg-slate-800 ${aspectClass}`}
          title="Clique para enviar ou trocar a foto"
        >
          {value ? (
            <>
              <img
                src={value}
                alt={label || 'Pré-visualização'}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-900">
                  <Camera className="h-3.5 w-3.5" />
                  Trocar
                </span>
              </div>
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-slate-400">
              <ImageIcon className="h-6 w-6" />
              <span className="text-[11px] font-semibold">
                {processing ? 'Otimizando...' : 'Sem foto'}
              </span>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="min-w-0 flex-1 space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="cp-btn-secondary py-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              {processing ? 'Processando foto...' : value ? 'Enviar outra foto' : 'Enviar foto (PC / Celular)'}
            </button>

            <button
              type="button"
              onClick={() => setShowUrlInput((v) => !v)}
              className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <span className="inline-flex items-center gap-1">
                <Link2 className="h-3.5 w-3.5" />
                {showUrlInput ? 'Ocultar link' : 'Usar link URL'}
              </span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800"
                title="Remover foto"
              >
                <span className="inline-flex items-center gap-1">
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </span>
              </button>
            )}
          </div>

          {showUrlInput && (
            <input
              type="url"
              value={value.startsWith('data:') ? '' : value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https://exemplo.com/foto-do-prato.jpg"
              className="cp-input py-1.5 text-xs"
            />
          )}

          {!compact && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {helperText ||
                'Arraste uma imagem aqui, tire foto pelo celular ou cole um link HTTPS. Redimensionamento automático para o Cardápio Digital.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
