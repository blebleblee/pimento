"use client";

import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";

const subscribeNever = () => () => {};

export interface UseResizableOptions {
  initialRatio?: number;
  minRatio?: number;
  maxRatio?: number;
  initialHeight?: number;
  minHeight?: number;
  maxHeight?: number;
  storageKey?: string;
}

export interface ResizableLayout {
  splitRatio: number;
  paneHeight: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  isResizingSplit: boolean;
  isResizingHeight: boolean;
  onSplitResizeStart: (e: React.MouseEvent | React.TouchEvent) => void;
  onHeightResizeStart: (e: React.MouseEvent | React.TouchEvent) => void;
  resetPanes: () => void;
}

const DEFAULT_SHARED_STORAGE_KEY = "pimento_shared_workspace_layout";

export function useResizable(options: UseResizableOptions = {}): ResizableLayout {
  const {
    initialRatio = 50,
    minRatio = 25,
    maxRatio = 75,
    initialHeight = 660,
    minHeight = 380,
    maxHeight = 1200,
    storageKey = DEFAULT_SHARED_STORAGE_KEY,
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

  // Restore persisted layout once the client has hydrated. The server and the hydration
  // render both use the initial values, so restoring here cannot cause a hydration mismatch.
  const isHydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [restoredKey, setRestoredKey] = useState<string | null>(null);
  if (isHydrated && storageKey && restoredKey !== storageKey) {
    setRestoredKey(storageKey);
    try {
      const stored = localStorage.getItem(storageKey);
      let targetHeight = initialHeight;

      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed.splitRatio === "number" && !isNaN(parsed.splitRatio)) {
          setSplitRatio(Math.min(Math.max(parsed.splitRatio, minRatio), maxRatio));
        }
        if (typeof parsed.paneHeight === "number" && !isNaN(parsed.paneHeight)) {
          targetHeight = Math.min(Math.max(parsed.paneHeight, minHeight), maxHeight);
        }
      }

      // Clamp height for mobile viewports to prevent massive scrolling in stacked mode
      if (window.innerWidth < 1024) {
        // 1024px is the Tailwind lg breakpoint where the panes switch to columns
        targetHeight = Math.min(targetHeight, window.innerHeight * 0.55);
      }

      setPaneHeight(targetHeight);
    } catch (e) {
      console.warn("Failed to read layout from localStorage", e);
    }
  }

  // Listen to shared layout synchronization events so all workspaces resize together
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSync = (e: Event) => {
      const customEvent = e as CustomEvent<{ splitRatio?: number; paneHeight?: number }>;
      if (customEvent.detail) {
        if (typeof customEvent.detail.splitRatio === "number") {
          setSplitRatio(customEvent.detail.splitRatio);
          latestValuesRef.current.splitRatio = customEvent.detail.splitRatio;
        }
        if (typeof customEvent.detail.paneHeight === "number") {
          setPaneHeight(customEvent.detail.paneHeight);
          latestValuesRef.current.paneHeight = customEvent.detail.paneHeight;
        }
      }
    };

    window.addEventListener("pimento-layout-sync", handleSync);
    return () => window.removeEventListener("pimento-layout-sync", handleSync);
  }, []);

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

          // Broadcast real-time change to all other workspaces
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("pimento-layout-sync", {
                detail: { splitRatio: clampedRatio },
              })
            );
          }
        }
      }

      if (isResizingHeight) {
        const deltaY = point.clientY - startDragInfo.current.startY;
        const newHeight = startDragInfo.current.startHeight + deltaY;
        const clampedHeight = Math.min(Math.max(newHeight, minHeight), maxHeight);
        setPaneHeight(clampedHeight);
        latestValuesRef.current.paneHeight = clampedHeight;

        // Broadcast real-time change to all other workspaces
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("pimento-layout-sync", {
              detail: { paneHeight: clampedHeight },
            })
          );
        }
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

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("pimento-layout-sync", {
          detail: { splitRatio: initialRatio, paneHeight: initialHeight },
        })
      );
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
