"use client";

import React, { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Clock, Cpu, Palette } from "lucide-react";
import type { HsvHistogramData, TextureSummary } from "@/lib/api";

interface HsvChartProps {
  histogram: HsvHistogramData | null;
  textureSummary: TextureSummary | null;
  inferenceTimeMs: number | null;
  vectorSearchMs: number | null;
  isLoading: boolean;
}

type ChartMode = "hue" | "combined" | "sv";

export function HsvChart({
  histogram,
  textureSummary,
  inferenceTimeMs,
  vectorSearchMs,
  isLoading,
}: HsvChartProps) {
  const [mode, setMode] = useState<ChartMode>("hue");

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800/80 bg-[#0c101b]/90 p-5 shadow-xl shadow-black/20">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
            <Palette className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Analyse visuelle HSV &amp; Texture
            </h2>
            <p className="text-[11px] text-slate-400">
              Signature chromatique de l&apos;image requête
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900/90 p-0.5 text-[11px]">
          {[
            { id: "hue" as const, label: "Teinte (H)" },
            { id: "combined" as const, label: "H / S / V" },
            { id: "sv" as const, label: "Sat & Val" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === tab.id
                  ? "bg-indigo-500/20 text-indigo-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Telemetry badges */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <Clock className="h-3 w-3 text-indigo-400" />
            Inférence totale
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-white">
            {inferenceTimeMs !== null ? `${inferenceTimeMs.toFixed(1)} ms` : "—"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <Cpu className="h-3 w-3 text-emerald-400" />
            Recherche NumPy
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
            {vectorSearchMs !== null ? `${vectorSearchMs.toFixed(2)} ms` : "—"}
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 sm:col-span-1">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <Activity className="h-3 w-3 text-cyan-400" />
            Homogénéité GLCM
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-cyan-300">
            {textureSummary ? textureSummary.homogeneity.toFixed(3) : "—"}
          </div>
        </div>
      </div>

      {/* Chart Area */}
      <div className="relative min-h-[195px] flex-1 rounded-xl border border-slate-800/70 bg-[#07090f]/80 p-3">
        {isLoading ? (
          <div className="flex h-full min-h-[170px] items-end justify-between gap-1.5 px-2 pb-2 pt-8">
            {Array.from({ length: 14 }).map((_, i) => (
              <div
                key={i}
                className="w-full animate-pulse rounded-t bg-slate-800/90"
                style={{ height: `${25 + ((i * 19) % 65)}%` }}
              />
            ))}
          </div>
        ) : !histogram ? (
          <div className="flex h-full min-h-[170px] flex-col items-center justify-center text-center text-xs text-slate-500">
            <Palette className="mb-2 h-6 w-6 text-slate-600" />
            <p>
              Déposez ou sélectionnez une image requête pour visualiser son
              histogramme HSV en temps réel.
            </p>
          </div>
        ) : mode === "hue" ? (
          <ResponsiveContainer width="100%" height={185}>
            <BarChart
              data={histogram.hue}
              margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#1e293b"
                vertical={false}
              />
              <XAxis
                dataKey="bin"
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                axisLine={{ stroke: "#1e293b" }}
                tickLine={false}
                interval={2}
              />
              <YAxis
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                cursor={{ fill: "rgba(99, 102, 241, 0.1)" }}
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "#f8fafc",
                }}
                formatter={(value: number) => [`${value.toFixed(1)}%`, "Densité"]}
                labelFormatter={(label, payload) =>
                  payload?.[0]?.payload?.range
                    ? `Teinte ${payload[0].payload.range}`
                    : `Teinte ${label}`
                }
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {histogram.hue.map((entry, index) => (
                  <Cell key={`hue-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : mode === "combined" ? (
          <ResponsiveContainer width="100%" height={185}>
            <AreaChart
              data={histogram.combined}
              margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
            >
              <defs>
                <linearGradient id="hueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#818cf8" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#818cf8" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="satGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34d399" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="valGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#1e293b"
                vertical={false}
              />
              <XAxis
                dataKey="bin"
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                axisLine={{ stroke: "#1e293b" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "#f8fafc",
                }}
                formatter={(value: number, name: string) => [
                  `${value.toFixed(1)}%`,
                  name === "hue"
                    ? "Teinte (H)"
                    : name === "saturation"
                      ? "Saturation (S)"
                      : "Luminosité (V)",
                ]}
              />
              <Area
                type="monotone"
                dataKey="hue"
                stroke="#818cf8"
                strokeWidth={2}
                fill="url(#hueGrad)"
              />
              <Area
                type="monotone"
                dataKey="saturation"
                stroke="#34d399"
                strokeWidth={2}
                fill="url(#satGrad)"
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#fbbf24"
                strokeWidth={2}
                fill="url(#valGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={185}>
            <AreaChart
              data={histogram.saturation.map((s, idx) => ({
                bin: s.bin,
                saturation: s.value,
                value: histogram.value[idx]?.value ?? 0,
              }))}
              margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#1e293b"
                vertical={false}
              />
              <XAxis
                dataKey="bin"
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                axisLine={{ stroke: "#1e293b" }}
                tickLine={false}
                interval={1}
              />
              <YAxis
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "#f8fafc",
                }}
                formatter={(value: number, name: string) => [
                  `${value.toFixed(1)}%`,
                  name === "saturation" ? "Saturation (S)" : "Valeur (V)",
                ]}
              />
              <Area
                type="monotone"
                dataKey="saturation"
                stroke="#22d3ee"
                strokeWidth={2}
                fill="rgba(34, 211, 238, 0.2)"
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#f59e0b"
                strokeWidth={2}
                fill="rgba(245, 158, 11, 0.18)"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Texture summary strip */}
      {textureSummary && (
        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          {[
            { label: "Contraste", val: textureSummary.contrast },
            { label: "Énergie", val: textureSummary.energy },
            { label: "Corrélation", val: textureSummary.correlation },
            { label: "Dissimilarité", val: textureSummary.dissimilarity },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-800/70 bg-slate-900/40 px-1.5 py-1.5"
            >
              <div className="text-[10px] text-slate-400">{item.label}</div>
              <div className="font-mono text-[11px] font-semibold text-slate-200">
                {item.val.toFixed(3)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
