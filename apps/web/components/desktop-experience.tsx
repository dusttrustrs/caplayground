"use client";

import { useEffect } from "react";
import { isTauri } from "@/lib/tauri";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'input, textarea, [contenteditable="true"], [contenteditable=""], .allow-native-contextmenu'
    )
  );
}

export function DesktopExperience() {
  useEffect(() => {
    const runningInTauri = isTauri();
    const docEl = document.documentElement;

    if (runningInTauri) {
      docEl.classList.add("desktop-app");
    }

    const handleContextMenu = (event: MouseEvent) => {
      if (!runningInTauri) return;
      if (event.defaultPrevented) return;
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
    };

    const handleDragStart = (event: DragEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest('[draggable="true"]')) return;
      if (target.tagName === "IMG" || target.closest("a")) {
        event.preventDefault();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!runningInTauri) return;
      if (process.env.NODE_ENV !== "production") return;

      const key = event.key;
      const hasPrimaryMod = event.ctrlKey || event.metaKey;

      if (key === "F5" || key === "F3") {
        event.preventDefault();
        return;
      }

      if (hasPrimaryMod && (key === "p" || key === "P" || key === "g" || key === "G")) {
        event.preventDefault();
        return;
      }

      if (event.altKey && (key === "ArrowLeft" || key === "ArrowRight")) {
        event.preventDefault();
      }
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("dragstart", handleDragStart);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      if (runningInTauri) {
        docEl.classList.remove("desktop-app");
      }
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("dragstart", handleDragStart);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return null;
}
