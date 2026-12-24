"use client";

import React from "react";
import {
  Expand,
  FolderOpen,
  Image as ImageIcon,
  Search,
  Sparkles,
} from "lucide-react";
import { getImageUrl, type DistanceMetric, type SearchResultItem } from "@/lib/api";

interface ResultGridProps {
  results: SearchResultItem[];
  isLoading: boolean;
  expectedCount: number;
  metric: DistanceMetric;
  onSelectResult: (item: SearchResultItem) => void;
  onSearchSimilar: (item: SearchResultItem) => void;
}

function similarityBadgeClass(score: number): string {
  if (score >= 85) {
    return "border-emerald-500/40 bg-emerald-500/20 text-emerald-200";
  }
  if (score >= 65) {
    return "border-indigo-500/40 bg-indigo-500/20 text-indigo-200";
  }
  if (score >= 45) {
    return "border-amber-500/40 bg-amber-500/20 text-amber-200";
  }
  return "border-slate-600/50 bg-slate-800/80 text-slate-300";
}

export function ResultGrid({
  results,
  isLoading,
  expectedCount,
  metric,
  onSelectResult,
  onSearchSimilar,
}: ResultGridProps) {
  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-800/80 bg-[#0c101b]/90 p-5 shadow-xl shadow-black/20">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-5 w-48 animate-pulse rounded bg-slate-800" />
          <div className="h-5 w-28 animate-pulse rounded bg-slate-800" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: Math.min(expectedCount, 12) }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60"
            >
              <div className="aspect-[4/3] w-full animate-pulse bg-slate-800/80" />
              <div className="space-y-2 p-3">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-800" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-800/70" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (results.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-800/80 bg-[#0c101b]/90 p-10 text-center shadow-xl shadow-black/20">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 text-slate-500">
          <ImageIcon className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-sm font-semibold text-slate-200">
          Aucun résultat affiché
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
          Déposez une image dans la zone de requête ou cliquez sur{" "}
          <span className="text-indigo-300">
            &laquo; Tester avec une image aléatoire &raquo;
          </span>{" "}
          pour découvrir les images les plus proches visuellement.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-[#0c101b]/90 p-5 shadow-xl shadow-black/20">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">
            Résultats les plus similaires
          </h2>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
            Top {results.length}
          </span>
        </div>

        <span className="text-xs text-slate-400">
          Triés par distance{" "}
          <span className="font-medium text-slate-200">
            {metric === "bhattacharyya" ? "de Bhattacharyya" : "Euclidienne (L2)"}
          </span>{" "}
          croissante
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {results.map((item) => (
          <article
            key={`${item.id}-${item.rank}`}
            onClick={() => onSelectResult(item)}
            className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/60 transition duration-200 hover:-translate-y-0.5 hover:border-indigo-500/60 hover:shadow-lg hover:shadow-indigo-950/50"
          >
            {/* Image container */}
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#07090f]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getImageUrl(item.static_url)}
                alt={item.filename}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />

              {/* Top overlay badges */}
              <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
                <span className="rounded-md border border-slate-700/80 bg-slate-950/85 px-2 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-md">
                  #{item.rank}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold backdrop-blur-md ${similarityBadgeClass(
                    item.similarity
                  )}`}
                >
                  {item.similarity.toFixed(1)}%
                </span>
              </div>

              {/* Hover quick actions */}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent px-2.5 pb-2.5 pt-8 opacity-0 transition duration-200 group-hover:opacity-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSearchSimilar(item);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/95 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow transition hover:bg-indigo-500"
                >
                  <Search className="h-3 w-3" />
                  <span>Similaires</span>
                </button>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>

            {/* Card details */}
            <div className="flex flex-1 flex-col justify-between p-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex max-w-[65%] items-center gap-1 truncate rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                    <FolderOpen className="h-3 w-3 shrink-0 text-indigo-400" />
                    <span className="truncate">{item.category}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    d={item.distance.toFixed(4)}
                  </span>
                </div>

                <p
                  title={item.filename}
                  className="mt-2 truncate text-xs font-medium text-slate-200"
                >
                  {item.filename}
                </p>
              </div>

              {/* Similarity progress bar */}
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400"
                  style={{ width: `${Math.min(100, Math.max(2, item.similarity))}%` }}
                />
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
