"use client";

import React, { useState } from "react";
import {
  Compass,
  Info,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Grid2x2,
} from "lucide-react";
import type { DistanceMetric } from "@/lib/api";

interface ControlPanelProps {
  metric: DistanceMetric;
  onMetricChange: (metric: DistanceMetric) => void;
  topN: number;
  onTopNChange: (value: number) => void;
  colorWeight: number;
  onColorWeightChange: (value: number) => void;
  disabled?: boolean;
}

const METRIC_INFO: Record<
  DistanceMetric,
  {
    label: string;
    shortDesc: string;
    tooltip: string;
  }
> = {
  bhattacharyya: {
    label: "Bhattacharyya",
    shortDesc: "Idéal pour histogrammes probabilistes",
    tooltip:
      "Mesure le chevauchement entre deux distributions de probabilité normalisées (D = √(1 - Σ√(pᵢqᵢ))). Très robuste aux variations de distribution couleur HSV.",
  },
  euclidean: {
    label: "Euclidienne (L2)",
    shortDesc: "Distance géométrique classique",
    tooltip:
      "Calcule la norme L2 (‖u - v‖₂) dans l'espace vectoriel des descripteurs normalisés. Sensible aux écarts absolus sur les bins dominants.",
  },
};

export function ControlPanel({
  metric,
  onMetricChange,
  topN,
  onTopNChange,
  colorWeight,
  onColorWeightChange,
  disabled = false,
}: ControlPanelProps) {
  const [hoveredInfo, setHoveredInfo] = useState<DistanceMetric | null>(null);

  const colorPct = Math.round(colorWeight * 100);
  const texturePct = 100 - colorPct;

  return (
    <aside className="rounded-2xl border border-slate-800/80 bg-[#0c101b]/90 p-5 shadow-xl shadow-black/20">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Paramètres de recherche
            </h2>
            <p className="text-[11px] text-slate-400">
              Ajustement temps réel du moteur CBIR
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* Distance metric selector */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Compass className="h-3.5 w-3.5 text-indigo-400" />
              Métrique de distance
            </label>
            <span className="font-mono text-[11px] text-slate-500">
              NumPy vectorisé
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {(["bhattacharyya", "euclidean"] as DistanceMetric[]).map(
              (key) => {
                const info = METRIC_INFO[key];
                const isSelected = metric === key;
                return (
                  <div key={key} className="relative">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onMetricChange(key)}
                      className={`group flex w-full items-start justify-between rounded-xl border p-3 text-left transition ${
                        isSelected
                          ? "border-indigo-500/70 bg-indigo-500/12 shadow-sm shadow-indigo-500/10"
                          : "border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900"
                      } disabled:opacity-50`}
                    >
                      <div className="pr-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isSelected ? "bg-indigo-400" : "bg-slate-600"
                            }`}
                          />
                          <span
                            className={`text-xs font-semibold ${
                              isSelected ? "text-white" : "text-slate-300"
                            }`}
                          >
                            {info.label}
                          </span>
                        </div>
                        <p className="mt-1 pl-4 text-[11px] text-slate-400">
                          {info.shortDesc}
                        </p>
                      </div>

                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Information sur ${info.label}`}
                        onMouseEnter={() => setHoveredInfo(key)}
                        onMouseLeave={() => setHoveredInfo(null)}
                        onFocus={() => setHoveredInfo(key)}
                        onBlur={() => setHoveredInfo(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setHoveredInfo(hoveredInfo === key ? null : key);
                        }}
                        className="mt-0.5 rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-indigo-300"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </span>
                    </button>

                    {hoveredInfo === key && (
                      <div className="mt-1.5 rounded-lg border border-indigo-500/30 bg-[#111726] p-2.5 text-[11px] leading-relaxed text-slate-300 shadow-lg">
                        {info.tooltip}
                      </div>
                    )}
                  </div>
                );
              }
            )}
          </div>
        </div>

        <div className="h-px bg-slate-800/80" />

        {/* Top-N Slider */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="top-n-slider"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <Grid2x2 className="h-3.5 w-3.5 text-cyan-400" />
              Nombre de résultats (N)
            </label>
            <span className="rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-300">
              {topN}
            </span>
          </div>
          <input
            id="top-n-slider"
            type="range"
            min={4}
            max={24}
            step={1}
            value={topN}
            disabled={disabled}
            onChange={(e) => onTopNChange(Number(e.target.value))}
            className="cbir-slider w-full"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
            <span>4</span>
            <span>12</span>
            <span>24</span>
          </div>
        </div>

        <div className="h-px bg-slate-800/80" />

        {/* Color vs Texture Weight Slider */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="weight-slider"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <Palette className="h-3.5 w-3.5 text-emerald-400" />
              Pondération Couleur / Texture
            </label>
          </div>

          {/* Visual proportion bar */}
          <div className="mb-2.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-150"
              style={{ width: `${colorPct}%` }}
            />
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-150"
              style={{ width: `${texturePct}%` }}
            />
          </div>

          <input
            id="weight-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={colorPct}
            disabled={disabled}
            onChange={(e) => onColorWeightChange(Number(e.target.value) / 100)}
            className="cbir-slider w-full"
          />

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Couleur HSV
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-indigo-300">
                {colorPct}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Texture LBP/GLCM
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
                {texturePct}%
              </div>
            </div>
          </div>

          {/* Quick presets */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {[
              { label: "Couleur", value: 0.9 },
              { label: "Équilibré (70/30)", value: 0.7 },
              { label: "50 / 50", value: 0.5 },
              { label: "Texture", value: 0.2 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={disabled}
                onClick={() => onColorWeightChange(preset.value)}
                className={`rounded-md border px-2 py-1 text-[11px] transition ${
                  Math.abs(colorWeight - preset.value) < 0.03
                    ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-200"
                    : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Technical pipeline reminder */}
        <div className="rounded-xl border border-slate-800/70 bg-slate-900/40 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Pipeline d&apos;extraction actif
          </div>
          <ul className="mt-2 space-y-1 text-[11px] text-slate-400">
            <li>• Prétraitement : 256×256 px, BGR → HSV &amp; Gray</li>
            <li>• Couleur : Histogramme HSV 3D (8×12×3 = 288D)</li>
            <li>• Texture : LBP uniforme (18D) + GLCM (10D)</li>
          </ul>
        </div>
      </div>
    </aside>
  );
}
