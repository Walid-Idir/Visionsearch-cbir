"use client";

import React, { useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Maximize2,
  Search,
  X,
} from "lucide-react";
import { getImageUrl, type DistanceMetric, type SearchResultItem } from "@/lib/api";

interface LightboxProps {
  items: SearchResultItem[];
  activeIndex: number | null;
  metric: DistanceMetric;
  onClose: () => void;
  onNavigate: (newIndex: number) => void;
  onSearchSimilar: (item: SearchResultItem) => void;
}

export function Lightbox({
  items,
  activeIndex,
  metric,
  onClose,
  onNavigate,
  onSearchSimilar,
}: LightboxProps) {
  const item =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
      ? items[activeIndex]
      : null;

  useEffect(() => {
    if (activeIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && activeIndex > 0) {
        onNavigate(activeIndex - 1);
      }
      if (e.key === "ArrowRight" && activeIndex < items.length - 1) {
        onNavigate(activeIndex + 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, items.length, onClose, onNavigate]);

  if (!item || activeIndex === null) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0c101b] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="rounded-md bg-indigo-500/20 px-2.5 py-1 font-mono text-xs font-bold text-indigo-300">
              #{item.rank}
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-white">
                {item.filename}
              </h3>
              <p className="truncate text-xs text-slate-400">
                {item.relative_path}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la lightbox"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 transition hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Image viewport */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#05070c] p-4">
          {activeIndex > 0 && (
            <button
              type="button"
              onClick={() => onNavigate(activeIndex - 1)}
              aria-label="Image précédente"
              className="absolute left-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-slate-950/80 text-slate-200 backdrop-blur transition hover:border-indigo-500 hover:text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getImageUrl(item.static_url)}
            alt={item.filename}
            className="max-h-[58vh] w-auto rounded-lg object-contain shadow-2xl"
          />

          {activeIndex < items.length - 1 && (
            <button
              type="button"
              onClick={() => onNavigate(activeIndex + 1)}
              aria-label="Image suivante"
              className="absolute right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-slate-950/80 text-slate-200 backdrop-blur transition hover:border-indigo-500 hover:text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Metadata & CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-[#0c101b] px-5 py-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-slate-300">
              <FolderOpen className="h-3.5 w-3.5 text-indigo-400" />
              <span>{item.category}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-emerald-300">
              <span>Similarité : {item.similarity.toFixed(2)}%</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-slate-300">
              <span>
                {metric === "bhattacharyya" ? "D_B" : "D_L2"} ={" "}
                {item.distance.toFixed(6)}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-slate-400">
              <Maximize2 className="h-3.5 w-3.5" />
              <span>
                {item.width} × {item.height} px
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSearchSimilar(item);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Rechercher des images similaires</span>
          </button>
        </div>
      </div>
    </div>
  );
}
