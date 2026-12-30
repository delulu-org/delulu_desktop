import React, {
  memo,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
} from "react";
import { Check, ChevronRight } from "lucide-react";
import { createPortal } from "react-dom";
import { delulu, type PresenceStatus } from "@delulu/shell";
import { useSettingsStore } from "../../store/useSettingsStore";
import "./PlayerContextMenu.css";

export interface ContextMenuItem {
  id: string;
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  statusTone?: "online" | "paused" | "offline" | "off";
  divider?: boolean;
  onClick?: () => void;
  items?: ContextMenuItem[];
}

export interface PlayerContextMenuState {
  paused: boolean;
  speed: number;
  muted: boolean;
  aspectRatio: string;
  rotate: number;
  deinterlace: boolean;
}

export interface PlayerContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  state: PlayerContextMenuState;
  controls: {
    togglePlay: () => Promise<void>;
    setSpeed: (speed: number) => Promise<void>;
    toggleAudioNormalization: () => Promise<boolean | void>;
    toggleMute: () => void;
    setAspectRatio: (ratio: string) => Promise<void>;
    setVideoRotate: (degrees: number) => Promise<void>;
    toggleCurvedDisplay: () => Promise<void>;
    setDeinterlace: (enable: boolean) => Promise<void>;
    takeScreenshot: (includeSubtitles?: boolean) => Promise<void>;
  };
  shader: {
    enabled: boolean;
    isNormalizingAudio: boolean;
  };
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  resetZoom: () => void;
  setZoomScale: (scale: number) => void;
  currentZoomScale?: number;
  showToast?: (message: string) => void;
}

function normalizeAspect(val?: string | null): string {
  if (!val || val === "-1" || val === "auto" || val === "no" || val === "-1.000000") return "-1";
  const num = parseFloat(val);
  if (!isNaN(num)) {
    if (num <= 0) return "-1";
    if (Math.abs(num - 16 / 9) < 0.04) return "16:9";
    if (Math.abs(num - 4 / 3) < 0.04) return "4:3";
    if (Math.abs(num - 21 / 9) < 0.04) return "21:9";
    if (Math.abs(num - 2.35) < 0.04) return "2.35:1";
  }
  const clean = val.replace(/\s+/g, "").replace("/", ":");
  if (clean === "16:9" || clean === "4:3" || clean === "21:9" || clean === "2.35:1") return clean;
  return clean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Nested SubMenu Component with Boundary Clamping, Portal Escape, and Hover Continuity
// ─────────────────────────────────────────────────────────────────────────────
interface SubMenuProps {
  items: ContextMenuItem[];
  parentItemRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  depth?: number;
  parentOpenLeft?: boolean;
}

const SubMenu: React.FC<SubMenuProps> = memo(function SubMenu({
  items,
  parentItemRef,
  onClose,
  depth = 1,
  parentOpenLeft = false,
}) {
  const submenuRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<{
    left: number;
    top: number;
    openLeft: boolean;
    isReady: boolean;
  }>(() => {
    if (!parentItemRef.current) {
      return { left: 0, top: 0, openLeft: Boolean(parentOpenLeft), isReady: false };
    }
    const pr = parentItemRef.current.getBoundingClientRect();
    const estWidth = 242;
    const openLeft = Boolean(parentOpenLeft || pr.right + estWidth + 14 > window.innerWidth);
    const left = openLeft ? pr.left - estWidth - 5 : pr.right + 5;
    return {
      left: Math.max(9, left),
      top: Math.max(9, pr.top - 5),
      openLeft,
      isReady: true,
    };
  });
  const [canScroll, setCanScroll] = useState(false);

  const updatePosition = useCallback(() => {
    if (!submenuRef.current || !parentItemRef.current) return;
    const parentRect = parentItemRef.current.getBoundingClientRect();
    const subRect = submenuRef.current.getBoundingClientRect();
    const pad = 12;
    const subWidth = subRect.width || 242;
    const subHeight = subRect.height || 184;

    let openLeft = Boolean(parentOpenLeft);
    if (!openLeft) {
      if (parentRect.right + subWidth + pad > window.innerWidth) {
        openLeft = true;
      }
    } else if (parentRect.left - subWidth < pad) {
      openLeft = false;
    }

    let left = openLeft ? parentRect.left - subWidth - 5 : parentRect.right + 5;
    if (left < pad) left = pad;
    if (left + subWidth > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - pad - subWidth);
    }

    let top = parentRect.top - 5;
    if (top + subHeight > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - pad - subHeight);
    }
    if (top < pad) {
      top = pad;
    }

    setPlacement({ left, top, openLeft, isReady: true });

    const el = submenuRef.current;
    setCanScroll(el.scrollHeight > el.clientHeight + 2);
  }, [parentItemRef, parentOpenLeft]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, items]);

  useEffect(() => {
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, [updatePosition]);

  return createPortal(
    <div
      ref={submenuRef}
      className={`frame-context-submenu ${
        placement.openLeft ? "open-left" : "open-right"
      } ${canScroll ? "can-scroll" : "no-scroll"} ${
        placement.isReady ? "is-ready" : ""
      }`}
      style={{
        left: `${placement.left}px`,
        top: `${placement.top}px`,
        zIndex: 10000 + depth,
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onWheel={(e) => {
        if (!canScroll) {
          e.preventDefault();
        }
        e.stopPropagation();
      }}
    >
      <MenuList
        items={items}
        onClose={onClose}
        depth={depth + 1}
        parentOpenLeft={placement.openLeft}
      />
    </div>,
    document.body
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Menu List Component (Handles rows, items, checkable alignment & debounced hovers)
// ─────────────────────────────────────────────────────────────────────────────
interface MenuListProps {
  items: ContextMenuItem[];
  onClose: () => void;
  depth?: number;
  parentOpenLeft?: boolean;
}

const MenuList: React.FC<MenuListProps> = memo(function MenuList({
  items,
  onClose,
  depth = 1,
  parentOpenLeft = false,
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // If any item has checked !== undefined, reserve check placeholder for clean column alignment
  const hasAnyCheckable = useMemo(() => {
    return items.some((item) => item.checked !== undefined);
  }, [items]);

  const clearTimer = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const handleItemMouseEnter = useCallback(
    (key: string, hasChildren: boolean) => {
      clearTimer();
      if (hasChildren) {
        // Soft hover intent: 120ms debounce prevents snappy flashing when passing across rows
        hoverTimerRef.current = setTimeout(() => {
          setActiveKey(key);
        }, 120);
      } else if (activeKey) {
        // Hovering an item with NO children: graceful delay before closing open submenu
        hoverTimerRef.current = setTimeout(() => {
          setActiveKey(null);
        }, 150);
      }
    },
    [activeKey, clearTimer]
  );

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  return (
    <div className="frame-menu-list">
      {items.map((item, index) => {
        if (item.divider) {
          return <div key={`divider-${index}`} className="frame-menu-divider" />;
        }

        const hasChildren = Boolean(item.items && item.items.length > 0);
        const isSubmenuOpen = activeKey === item.id;

        return (
          <div
            key={item.id}
            ref={(el) => {
              itemRefs.current[item.id] = el;
            }}
            className="frame-menu-item-row"
            onMouseEnter={() => handleItemMouseEnter(item.id, hasChildren)}
          >
            <button
              type="button"
              className={`frame-menu-item ${isSubmenuOpen ? "is-submenu-open" : ""} ${
                item.disabled ? "is-disabled" : ""
              } ${item.statusTone && item.disabled ? "is-status" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                if (hasChildren) {
                  clearTimer();
                  setActiveKey((prev) => (prev === item.id ? null : item.id));
                  return;
                }
                if (item.onClick) {
                  item.onClick();
                  onClose();
                }
              }}
            >
              <div className="frame-menu-left">
                {item.statusTone ? (
                  <span
                    className={`frame-menu-status-dot is-${item.statusTone}`}
                    aria-hidden="true"
                  />
                ) : (
                  hasAnyCheckable &&
                  (item.checked ? (
                    <span className="frame-menu-check">
                      <Check size={15} strokeWidth={2.5} />
                    </span>
                  ) : (
                    <span className="frame-menu-check-placeholder" />
                  ))
                )}
                <span className="frame-menu-label">{item.label}</span>
              </div>

              <div className="frame-menu-right">
                {item.shortcut && <span className="frame-menu-shortcut">{item.shortcut}</span>}
                {hasChildren && (
                  <span className="frame-menu-arrow">
                    <ChevronRight size={15} strokeWidth={2} />
                  </span>
                )}
              </div>
            </button>

            {hasChildren && isSubmenuOpen && item.items && (
              <SubMenu
                items={item.items}
                parentItemRef={{ current: itemRefs.current[item.id] }}
                onClose={onClose}
                depth={depth + 1}
                parentOpenLeft={parentOpenLeft}
              />
            )}
          </div>
        );
      })}
    </div>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Root PlayerContextMenu Component
// ─────────────────────────────────────────────────────────────────────────────
export const PlayerContextMenu: React.FC<PlayerContextMenuProps> = memo(
  function PlayerContextMenu({
    x,
    y,
    onClose,
    state,
    controls,
    shader,
    isFullscreen,
    toggleFullscreen,
    resetZoom,
    setZoomScale,
    currentZoomScale = 1.0,
    showToast,
  }) {
    const menuRef = useRef<HTMLDivElement>(null);
    const updateProfilePreferences = useSettingsStore((s) => s.updateProfilePreferences);
    const showDiscordActivity = useSettingsStore(
      (s) => s.preferences?.show_discord_activity ?? true
    );
    const [presenceStatus, setPresenceStatus] = useState<PresenceStatus | null>(null);

    const refreshPresenceStatus = useCallback(() => {
      void delulu.player
        .getPresenceStatus()
        .then(setPresenceStatus)
        .catch(() => {});
    }, []);

    useEffect(() => {
      refreshPresenceStatus();
    }, [refreshPresenceStatus]);

    const setDiscordEnabled = useCallback(
      async (enabled: boolean) => {
        try {
          await delulu.player.setPresenceEnabled(enabled);
          await updateProfilePreferences({ show_discord_activity: enabled });
          refreshPresenceStatus();
          showToast?.(`Discord Presence: ${enabled ? "On" : "Off"}`);
        } catch {
          showToast?.("Failed to update Discord Presence");
        }
      },
      [updateProfilePreferences, refreshPresenceStatus, showToast]
    );

    const [adjustedPos, setAdjustedPos] = useState(() => ({
      x: Math.max(12, Math.min(x, window.innerWidth - 265)),
      y: Math.max(12, Math.min(y, window.innerHeight - 360)),
    }));

    // Inactivity Auto-Dismiss: automatically closes when user is not using it (4.5s idle timeout)
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
      let idleTimer: ReturnType<typeof setTimeout> | null = null;

      const resetTimer = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          onCloseRef.current();
        }, 4500);
      };

      resetTimer();

      let lastX = -1;
      let lastY = -1;

      const onMouseMove = (e: MouseEvent) => {
        // Filter out micro-jitters (< 4px)
        if (lastX >= 0 && Math.hypot(e.clientX - lastX, e.clientY - lastY) < 4) {
          return;
        }
        lastX = e.clientX;
        lastY = e.clientY;
        resetTimer();
      };

      const onUserActivity = () => {
        resetTimer();
      };

      window.addEventListener("mousemove", onMouseMove, { passive: true });
      window.addEventListener("keydown", onUserActivity, { passive: true });
      window.addEventListener("wheel", onUserActivity, { passive: true });

      return () => {
        if (idleTimer) clearTimeout(idleTimer);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("keydown", onUserActivity);
        window.removeEventListener("wheel", onUserActivity);
      };
    }, []);

    // Fine-tune root menu position after layout measurement
    useLayoutEffect(() => {
      if (!menuRef.current) return;
      const rect = menuRef.current.getBoundingClientRect();
      const pad = 12;
      let newX = x;
      let newY = y;

      if (newX + rect.width > window.innerWidth - pad) {
        newX = Math.max(pad, window.innerWidth - rect.width - pad);
      }
      if (newY + rect.height > window.innerHeight - pad) {
        newY = Math.max(pad, window.innerHeight - rect.height - pad);
      }

      setAdjustedPos({ x: newX, y: newY });
    }, [x, y]);

    // Outside click, keydown, and scroll dismiss handlers
    useEffect(() => {
      const handleMouseDown = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          (menuRef.current && menuRef.current.contains(target)) ||
          (target && target.closest(".frame-context-menu, .frame-context-submenu"))
        ) {
          return;
        }

        // 1. Dismiss context menu
        onCloseRef.current();

        // 2. Consume event so it doesn't click-through to pause/play video
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        // 3. Intercept trailing 'click' event
        const swallowClick = (clickEvent: MouseEvent) => {
          clickEvent.preventDefault();
          clickEvent.stopPropagation();
          clickEvent.stopImmediatePropagation();
        };
        window.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => {
          window.removeEventListener("click", swallowClick, { capture: true });
        }, 300);
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          onCloseRef.current();
        }
      };

      const handleWheel = (e: WheelEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          (menuRef.current && menuRef.current.contains(target)) ||
          (target && target.closest(".frame-context-menu, .frame-context-submenu"))
        ) {
          return;
        }
        onCloseRef.current();
      };

      window.addEventListener("mousedown", handleMouseDown, true);
      window.addEventListener("keydown", handleKeyDown, true);
      window.addEventListener("wheel", handleWheel, { capture: true, passive: true });

      return () => {
        window.removeEventListener("mousedown", handleMouseDown, true);
        window.removeEventListener("keydown", handleKeyDown, true);
        window.removeEventListener("wheel", handleWheel, true);
      };
    }, []);

    // ── Build Menu Items Declaratively ──
    const menuItems = useMemo<ContextMenuItem[]>(() => {
      const currentAspect = normalizeAspect(state.aspectRatio);
      const zoomScale = currentZoomScale ?? 1.0;
      const isFitActive = zoomScale <= 1.03;
      const is125 = !isFitActive && Math.abs(zoomScale - 1.25) < 0.06;
      const is150 = !isFitActive && Math.abs(zoomScale - 1.5) < 0.06;
      const is200 = !isFitActive && Math.abs(zoomScale - 2.0) < 0.06;
      const isCustom = !isFitActive && !is125 && !is150 && !is200;

      return [
        // ── 1. Playback ──
        {
          id: "playback-toggle",
          label: state.paused ? "Play" : "Pause",
          shortcut: "Space",
          onClick: () => controls.togglePlay(),
        },
        {
          id: "playback-speed",
          label: "Speed",
          items: [
            {
              id: "speed-0.25",
              label: "0.25x",
              checked: Math.abs(state.speed - 0.25) < 0.05,
              onClick: () => controls.setSpeed(0.25),
            },
            {
              id: "speed-0.5",
              label: "0.5x",
              checked: Math.abs(state.speed - 0.5) < 0.05,
              onClick: () => controls.setSpeed(0.5),
            },
            {
              id: "speed-0.75",
              label: "0.75x",
              checked: Math.abs(state.speed - 0.75) < 0.05,
              onClick: () => controls.setSpeed(0.75),
            },
            {
              id: "speed-1.0",
              label: "1.0x (Normal)",
              checked: Math.abs(state.speed - 1.0) < 0.05,
              onClick: () => controls.setSpeed(1.0),
            },
            {
              id: "speed-1.25",
              label: "1.25x",
              checked: Math.abs(state.speed - 1.25) < 0.05,
              onClick: () => controls.setSpeed(1.25),
            },
            {
              id: "speed-1.5",
              label: "1.5x",
              checked: Math.abs(state.speed - 1.5) < 0.05,
              onClick: () => controls.setSpeed(1.5),
            },
            {
              id: "speed-2.0",
              label: "2.0x",
              checked: Math.abs(state.speed - 2.0) < 0.05,
              onClick: () => controls.setSpeed(2.0),
            },
          ],
        },
        {
          id: "menu-audio",
          label: "Audio",
          items: [
            {
              id: "audio-norm",
              label: "Normalize Audio",
              checked: shader.isNormalizingAudio,
              onClick: () => controls.toggleAudioNormalization(),
            },
            {
              id: "audio-mute",
              label: state.muted ? "Unmute" : "Mute",
              shortcut: "M",
              checked: state.muted,
              onClick: () => controls.toggleMute(),
            },
          ],
        },
        {
          id: "menu-video",
          label: "Video",
          items: [
            {
              id: "video-aspect",
              label: "Aspect Ratio",
              items: [
                {
                  id: "ar-auto",
                  label: "Auto",
                  checked: currentAspect === "-1",
                  onClick: () => {
                    controls.setAspectRatio("-1");
                    showToast?.("Aspect Ratio: Auto");
                  },
                },
                {
                  id: "ar-16-9",
                  label: "16:9",
                  checked: currentAspect === "16:9",
                  onClick: () => {
                    controls.setAspectRatio("16:9");
                    showToast?.("Aspect Ratio: 16:9");
                  },
                },
                {
                  id: "ar-4-3",
                  label: "4:3",
                  checked: currentAspect === "4:3",
                  onClick: () => {
                    controls.setAspectRatio("4:3");
                    showToast?.("Aspect Ratio: 4:3");
                  },
                },
                {
                  id: "ar-21-9",
                  label: "21:9",
                  checked: currentAspect === "21:9",
                  onClick: () => {
                    controls.setAspectRatio("21:9");
                    showToast?.("Aspect Ratio: 21:9");
                  },
                },
                {
                  id: "ar-2.35",
                  label: "2.35:1",
                  checked: currentAspect === "2.35:1",
                  onClick: () => {
                    controls.setAspectRatio("2.35:1");
                    showToast?.("Aspect Ratio: 2.35:1");
                  },
                },
              ],
            },
            {
              id: "video-rotate",
              label: "Rotate",
              items: [
                {
                  id: "rot-0",
                  label: "0° (Normal)",
                  checked: (state.rotate % 360) === 0,
                  onClick: () => controls.setVideoRotate(0),
                },
                {
                  id: "rot-90",
                  label: "90°",
                  checked: (state.rotate % 360) === 90,
                  onClick: () => controls.setVideoRotate(90),
                },
                {
                  id: "rot-180",
                  label: "180°",
                  checked: (state.rotate % 360) === 180,
                  onClick: () => controls.setVideoRotate(180),
                },
                {
                  id: "rot-270",
                  label: "270°",
                  checked: (state.rotate % 360) === 270,
                  onClick: () => controls.setVideoRotate(270),
                },
              ],
            },
            { id: "video-div-1", divider: true },
            {
              id: "video-curved",
              label: "Virtual Curved Display",
              checked: shader.enabled,
              onClick: () => {
                controls.toggleCurvedDisplay();
                showToast?.(shader.enabled ? "Virtual Curve: Off" : "Virtual Curve: On");
              },
            },
            {
              id: "video-deinterlace",
              label: "Deinterlace",
              items: [
                {
                  id: "deint-off",
                  label: "Off",
                  checked: !state.deinterlace,
                  onClick: () => {
                    controls.setDeinterlace(false);
                    showToast?.("Deinterlace: Off");
                  },
                },
                {
                  id: "deint-on",
                  label: "On",
                  checked: Boolean(state.deinterlace),
                  onClick: () => {
                    controls.setDeinterlace(true);
                    showToast?.("Deinterlace: On");
                  },
                },
              ],
            },
            {
              id: "video-zoom",
              label: "Zoom & Pan",
              items: [
                {
                  id: "zoom-100",
                  label: "100% (Fit Window)",
                  checked: isFitActive,
                  onClick: () => {
                    resetZoom();
                    showToast?.("Zoom: 100% (Fit Window)");
                  },
                },
                {
                  id: "zoom-125",
                  label: "125%",
                  checked: is125,
                  onClick: () => {
                    setZoomScale(1.25);
                    showToast?.("Zoom: 125%");
                  },
                },
                {
                  id: "zoom-150",
                  label: "150%",
                  checked: is150,
                  onClick: () => {
                    setZoomScale(1.5);
                    showToast?.("Zoom: 150%");
                  },
                },
                {
                  id: "zoom-200",
                  label: "200%",
                  checked: is200,
                  onClick: () => {
                    setZoomScale(2.0);
                    showToast?.("Zoom: 200%");
                  },
                },
                ...(isCustom
                  ? [
                      {
                        id: "zoom-custom",
                        label: `${Math.round(zoomScale * 100)}% (Custom)`,
                        checked: true,
                        onClick: () => {},
                      },
                    ]
                  : []),
                { id: "zoom-div-1", divider: true },
                {
                  id: "zoom-reset",
                  label: "Reset Zoom & Pan",
                  onClick: () => {
                    resetZoom();
                    showToast?.("Zoom & Pan reset");
                  },
                },
              ],
            },
          ],
        },
        { id: "div-main-1", divider: true },
        {
          id: "discord-presence",
          label: "Discord Presence",
          statusTone: !showDiscordActivity
            ? "off"
            : presenceStatus?.showing
            ? "online"
            : presenceStatus?.connected
            ? "paused"
            : "offline",
          items: [
            {
              id: "discord-status",
              label: !showDiscordActivity
                ? "Status: Off"
                : presenceStatus === null
                ? "Status: Checking..."
                : presenceStatus.showing
                ? "Status: Connected"
                : presenceStatus.connected
                ? "Status: Paused"
                : "Status: Not connected",
              statusTone: !showDiscordActivity
                ? "off"
                : presenceStatus?.showing
                ? "online"
                : presenceStatus?.connected
                ? "paused"
                : "offline",
              disabled: true,
            },
            { id: "discord-div-1", divider: true },
            {
              id: "discord-on",
              label: "On",
              checked: showDiscordActivity,
              onClick: () => {
                void setDiscordEnabled(true);
              },
            },
            {
              id: "discord-off",
              label: "Off",
              checked: !showDiscordActivity,
              onClick: () => {
                void setDiscordEnabled(false);
              },
            },
          ],
        },
        {
          id: "action-screenshot",
          label: "Take Screenshot",
          shortcut: "S",
          onClick: async () => {
            await controls.takeScreenshot(true);
            showToast?.("Screenshot saved");
          },
        },
        {
          id: "action-fullscreen",
          label: isFullscreen ? "Exit Fullscreen" : "Fullscreen",
          shortcut: "F",
          onClick: () => toggleFullscreen(),
        },
      ];
    }, [
      state.paused,
      state.speed,
      state.muted,
      state.aspectRatio,
      state.rotate,
      state.deinterlace,
      shader.isNormalizingAudio,
      shader.enabled,
      isFullscreen,
      controls,
      resetZoom,
      setZoomScale,
      currentZoomScale,
      toggleFullscreen,
      showToast,
      showDiscordActivity,
      presenceStatus,
      setDiscordEnabled,
    ]);

    return (
      <div
        ref={menuRef}
        className="frame-context-menu"
        style={{
          left: adjustedPos.x,
          top: adjustedPos.y,
        }}
        onWheel={(e) => {
          e.stopPropagation();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <MenuList items={menuItems} onClose={onClose} />
      </div>
    );
  }
);

export default PlayerContextMenu;
