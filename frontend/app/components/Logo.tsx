"use client";
import type { Product } from "../types";

export function Logo({
  p,
  size = "md",
}: {
  p: Pick<Product, "logo" | "name">;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <img
      className={`rr-logo rr-logo-${size}`}
      alt={`${p.name} logo`}
      src={p.logo}
    />
  );
}
