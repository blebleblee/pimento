"use client";

import { useState, useRef, useEffect, useCallback } from "react";

interface UseResizableOptions {
  initialRatio?: number;
  minRatio?: number;
  maxRatio?: number;
  initialHeight?: number;
  minHeight?: number;
  maxHeight?: number;
  storageKey?: string;
}

export function useResizable(options: UseResizableOptions = {}) {
  const {
    initialRatio = 50,
    minRatio = 20,
    maxRatio = 80,
    initialHeight = 660,
    minHeight = 360,
    maxHeight = 1400,
    storageKey,
  } = options;

  const [splitRatio, setSplitRatio] = useState(initialRatio);
  const [paneHeight, setPaneHeight] = useState(initialHeight);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const [isResizingHeight, setIsResizingHeight] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const latestValuesRef = useRef({ splitRatio, paneHeight });

  useEffect(() => {
    latestValuesRef.current = { splitRatio, paneHeight };
  }, [splitRatio, paneHeight]);

  // Load persisted layout preferences from localStorage on mount
  useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed.splitRatio === "number" && !isNaN(parsed.splitRatio)) {
          setSplitRatio(Math.min(Math.max(parsed.splitRatio, minRatio), maxRatio));
        }
        if (typeof parsed.paneHeight === "number" && !isNaN(parsed.paneHeight)) {
          setPaneHeight(Math.min(Math.max(parsed.paneHeight, minHeight), maxHeight));
        }
      }
    } catch (e) {
      console.warn("Failed to read layout from localStorage", e);
    }
  }, [storageKey, minRatio, maxRatio, minHeight, maxHeight]);

  const startDragInfo = useRef<{
    startX: number;
    startY: number;
    startRatio: number;
    startHeight: number;
  }>({ startX: 0, startY: 0, startRatio: initialRatio, startHeight: initialHeight });

  // Handle Split resizing (horizontal)
  const onSplitResizeStart = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      const clientX = "touches" in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
      startDragInfo.current.startX = clientX;
      startDragInfo.current.startRatio = splitRatio;
      setIsResizingSplit(true);
    },
    [splitRatio]
  );

  // Handle Height resizing (vertical)
  const onHeightResizeStart = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      const clientY = "touches" in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
      startDragInfo.current.startY = clientY;
      startDragInfo.current.startHeight = paneHeight;
      setIsResizingHeight(true);
    },
    [paneHeight]
  );

  useEffect(() => {
    if (!isResizingSplit && !isResizingHeight) return;

    const handleMouseMove = (e: MouseEvent | TouchEvent) => {
      const point = "touches" in e ? e.touches[0] : e;
      if (!point) return;
      if (e.cancelable) e.preventDefault();
      if (isResizingSplit && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          const newRatio = ((point.clientX - rect.left) / rect.width) * 100;
          const clampedRatio = Math.min(Math.max(newRatio, minRatio), maxRatio);
          setSplitRatio(clampedRatio);
          latestValuesRef.current.splitRatio = clampedRatio;
        }
      }

      if (isResizingHeight) {
        const deltaY = point.clientY - startDragInfo.current.startY;
        const newHeight = startDragInfo.current.startHeight + deltaY;
        const clampedHeight = Math.min(Math.max(newHeight, minHeight), maxHeight);
        setPaneHeight(clampedHeight);
        latestValuesRef.current.paneHeight = clampedHeight;
      }
    };

    const handleMouseUp = () => {
      setIsResizingSplit(false);
      setIsResizingHeight(false);
      // Persist latest dimensions to localStorage
      if (storageKey && typeof window !== "undefined") {
        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              splitRatio: latestValuesRef.current.splitRatio,
              paneHeight: latestValuesRef.current.paneHeight,
            })
          );
        } catch (e) {
          console.warn("Failed to persist layout to localStorage", e);
        }
      }
    };

    const { userSelect, cursor } = document.body.style;
    document.body.style.userSelect = "none";
    if (isResizingSplit) document.body.style.cursor = "col-resize";
    if (isResizingHeight) document.body.style.cursor = "row-resize";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("touchmove", handleMouseMove, { passive: false });
    window.addEventListener("touchend", handleMouseUp);
    window.addEventListener("touchcancel", handleMouseUp);
    window.addEventListener("blur", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("touchmove", handleMouseMove);
      window.removeEventListener("touchend", handleMouseUp);
      window.removeEventListener("touchcancel", handleMouseUp);
      window.removeEventListener("blur", handleMouseUp);
      document.body.style.userSelect = userSelect;
      document.body.style.cursor = cursor;
    };
  }, [isResizingSplit, isResizingHeight, minRatio, maxRatio, minHeight, maxHeight, storageKey]);

  const resetPanes = useCallback(() => {
    setSplitRatio(initialRatio);
    setPaneHeight(initialHeight);
    latestValuesRef.current = { splitRatio: initialRatio, paneHeight: initialHeight };

    if (storageKey && typeof window !== "undefined") {
      try {
        localStorage.removeItem(storageKey);
      } catch (e) {
        console.warn("Failed to clear layout from localStorage", e);
      }
    }
  }, [initialRatio, initialHeight, storageKey]);

  return {
    splitRatio,
    paneHeight,
    containerRef,
    isResizingSplit,
    isResizingHeight,
    onSplitResizeStart,
    onHeightResizeStart,
    resetPanes,
  };
}
