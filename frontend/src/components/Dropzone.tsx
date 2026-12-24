"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  Dices,
  ImagePlus,
  Loader2,
  Search,
  UploadCloud,
  X,
} from "lucide-react";

interface DropzoneProps {
  previewUrl: string | null;
  queryLabel: string | null;
  queryCategory?: string | null;
  queryDimensions?: { width: number; height: number } | null;
  isSearching: boolean;
  isLoadingRandom: boolean;
  canSearch: boolean;
  onFileSelected: (file: File) => void;
  onRandomImage: () => void;
  onClear: () => void;
  onTriggerSearch: () => void;
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/jpg"];

export function Dropzone({
  previewUrl,
  queryLabel,
  queryCategory,
  queryDimensions,
  isSearching,
  isLoadingRandom,
  canSearch,
  onFileSelected,
  onRandomImage,
  onClear,
  onTriggerSearch,
}: DropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const file = files[0];
      if (
        !ACCEPTED_TYPES.includes(file.type) &&
        !/\.(jpe?g|png|webp)$/i.test(file.name)
      ) {
        return;
      }
      onFileSelected(file);
    },
    [onFileSelected]
  );

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800/80 bg-[#0c101b]/90 p-5 shadow-xl shadow-black/20">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Image requête</h2>
          <p className="text-[11px] text-slate-400">
            Glissez une image ou testez depuis l&apos;index
          </p>
        </div>

        <button
          type="button"
          onClick={onRandomImage}
          disabled={!canSearch || isLoadingRandom || isSearching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/50 hover:bg-indigo-500/15 hover:text-indigo-200 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isLoadingRandom ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Dices className="h-3.5 w-3.5 text-indigo-400" />
          )}
          <span>Tester avec une image aléatoire</span>
        </button>
      </div>

      {/* Drop Area or Preview */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={onDrop}
        onClick={() => !previewUrl && inputRef.current?.click()}
        className={`relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
          previewUrl
            ? "min-h-[240px] border-slate-700/70 bg-[#07090f]"
            : isDragging
              ? "min-h-[240px] cursor-pointer border-indigo-400 bg-indigo-500/10"
              : "min-h-[240px] cursor-pointer border-slate-700/80 bg-slate-900/40 hover:border-indigo-500/50 hover:bg-slate-900/70"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {previewUrl ? (
          <div className="group relative flex h-full w-full flex-col items-center justify-center p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={queryLabel || "Aperçu de la requête"}
              className="max-h-[220px] w-auto rounded-lg object-contain shadow-lg"
            />

            {/* Top right actions */}
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                title="Changer d'image"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-950/85 text-slate-300 backdrop-blur transition hover:border-indigo-500/60 hover:text-white"
              >
                <ImagePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                title="Effacer l'image"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-950/85 text-slate-300 backdrop-blur transition hover:border-rose-500/60 hover:text-rose-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isSearching && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 backdrop-blur-[2px]">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
                <span className="mt-2 text-xs font-medium text-indigo-200">
                  Extraction HSV / LBP / GLCM…
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center px-6 py-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              Déposez une image ici ou{" "}
              <span className="text-indigo-400 underline decoration-indigo-500/40 underline-offset-4">
                parcourez vos fichiers
              </span>
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Formats supportés : JPG, JPEG, PNG, WEBP
            </p>
          </div>
        )}
      </div>

      {/* Footer Metadata & Manual Trigger */}
      {previewUrl && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-slate-200">
              {queryLabel || "Image chargée"}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              {queryCategory && (
                <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                  {queryCategory}
                </span>
              )}
              {queryDimensions && (
                <span className="font-mono text-[10px] text-slate-500">
                  {queryDimensions.width} × {queryDimensions.height} px
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onTriggerSearch}
            disabled={!canSearch || isSearching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-45"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Rechercher</span>
          </button>
        </div>
      )}
    </div>
  );
}
