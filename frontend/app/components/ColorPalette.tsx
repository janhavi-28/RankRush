"use client";
import { Check } from "lucide-react";

export const BG_PALETTE = [
  { hex: "#fafaf8", label: "Warm Off-White" },
  { hex: "#ffffff", label: "Pure White" },
  { hex: "#fff3ea", label: "Soft Peach" },
  { hex: "#eef5fd", label: "Soft Sky" },
  { hex: "#f0fdf4", label: "Soft Mint" },
  { hex: "#f5f3ff", label: "Soft Lavender" },
  { hex: "#fefce8", label: "Soft Cream" },
  { hex: "#fdf2f8", label: "Soft Blush" },
  { hex: "#17150f", label: "Near Black" },
  { hex: "#1e293b", label: "Slate Dark" },
];

export const ACCENT_PALETTE = [
  { hex: "#b64500", label: "Burnt Orange" },
  { hex: "#ea580c", label: "Vibrant Orange" },
  { hex: "#17150f", label: "Near Black" },
  { hex: "#2563eb", label: "Royal Blue" },
  { hex: "#059669", label: "Emerald" },
  { hex: "#7c3aed", label: "Violet" },
  { hex: "#db2777", label: "Pink" },
  { hex: "#dc2626", label: "Crimson" },
  { hex: "#d97706", label: "Amber" },
  { hex: "#0d9488", label: "Teal" },
];

export function isLightHex(hex: string) {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

export function ColorPalettePicker({
  label,
  colors,
  value,
  onChange,
}: {
  label: string;
  colors: { hex: string; label: string }[];
  value: string;
  onChange: (hex: string) => void;
}) {
  const normalized = (value || "").toLowerCase();
  return (
    <div className="rr-palette-group">
      <span className="rr-palette-label">{label}</span>
      <div className="rr-palette-grid" role="radiogroup" aria-label={label}>
        {colors.map((c) => {
          const active = normalized === c.hex.toLowerCase();
          const checkColor = isLightHex(c.hex) ? "#17150f" : "#ffffff";
          return (
            <button
              key={c.hex}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${c.label} (${c.hex})`}
              title={c.label}
              className={`rr-swatch ${active ? "is-active" : ""}`}
              style={{ backgroundColor: c.hex }}
              onClick={() => onChange(c.hex)}
            >
              {active && <Check size={13} strokeWidth={3} color={checkColor} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
