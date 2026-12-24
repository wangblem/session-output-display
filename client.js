window.__ModuleLoader__.load({
  id: 'session-output-display',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const {
      useCallback,
      useEffect,
      useMemo,
      useRef,
      useState,
      useSyncExternalStore,
    } = React;

    const STORAGE_KEY = 'session-output-display:collapsed-v1';
    const POSITION_KEY = 'session-output-display:position-v1';
    const SIZE_KEY = 'session-output-display:size-v1';
    const LEGACY_POSITION_KEY = 'dsh-deliverables-dock:position-v1';
    const LEGACY_SIZE_KEY = 'dsh-deliverables-dock:size-v1';
    const STYLE_ID = 'session-output-display-style';
    const NOOP = () => {};
    const EDGE = 8;
    const MIN_W = 248;
    const MIN_H = 102;
    const MAX_W = 760;
    const MAX_H = 1200;

    // Copy of the tiny address builder from dsh-util-workspace-path. Client
    // plugins only require host-provided modules, so we keep this local.
    function sessionFileAddress(sessionId, path) {
      const encodeSegment = (segment) => encodeURIComponent(segment).replace(/%3A/gi, ':');
      const normalized = String(path).replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
      const encodedPath = normalized.split('/').map(encodeSegment).join('/');
      return `dsh-resource://file/session/${encodeSegment(sessionId)}/${encodedPath}`;
    }

    const FILE_TYPES = [
      ['pdf', 'PDF', 'pdf'],
      ['doc', 'W', 'word'], ['docx', 'W', 'word'], ['docm', 'W', 'word'], ['dotx', 'W', 'word'], ['odt', 'W', 'word'], ['rtf', 'W', 'word'],
      ['ppt', 'P', 'slides'], ['pptx', 'P', 'slides'], ['pptm', 'P', 'slides'], ['ppsx', 'P', 'slides'], ['odp', 'P', 'slides'],
      ['xls', 'X', 'sheet'], ['xlsx', 'X', 'sheet'], ['xlsm', 'X', 'sheet'], ['xlsb', 'X', 'sheet'], ['ods', 'X', 'sheet'], ['csv', 'CSV', 'sheet'], ['tsv', 'CSV', 'sheet'],
      ['m', 'M', 'matlab'], ['m', 'M', 'matlab'], ['mlx', 'M', 'matlab'], ['mat', 'M', 'matlab'], ['slx', 'M', 'matlab'], ['fig', 'M', 'matlab'],
      ['png', 'IMG', 'image'], ['jpg', 'IMG', 'image'], ['jpeg', 'IMG', 'image'], ['gif', 'IMG', 'image'], ['webp', 'IMG', 'image'], ['svg', 'SVG', 'image'], ['bmp', 'IMG', 'image'],
      ['zip', 'ZIP', 'archive'], ['rar', 'ZIP', 'archive'], ['7z', 'ZIP', 'archive'], ['tar', 'ZIP', 'archive'], ['gz', 'ZIP', 'archive'],
      ['md', 'MD', 'text'], ['markdown', 'MD', 'text'], ['txt', 'TXT', 'text'], ['log', 'LOG', 'text'], ['json', 'JSON', 'code'], ['ipynb', 'NB', 'code'],
      ['js', '</>', 'code'], ['mjs', '</>', 'code'], ['cjs', '</>', 'code'], ['jsx', '</>', 'code'], ['ts', '</>', 'code'], ['tsx', '</>', 'code'],
      ['py', '</>', 'code'], ['java', '</>', 'code'], ['c', '</>', 'code'], ['h', '</>', 'code'], ['cpp', '</>', 'code'], ['cs', '</>', 'code'], ['go', '</>', 'code'], ['rs', '</>', 'code'],
      ['html', '</>', 'code'], ['htm', '</>', 'code'], ['css', '</>', 'code'], ['scss', '</>', 'code'], ['xml', '</>', 'code'], ['yaml', '</>', 'code'], ['yml', '</>', 'code'],
      ['sql', '</>', 'code'], ['sh', '</>', 'code'], ['ps1', '</>', 'code'], ['bat', '</>', 'code'], ['php', '</>', 'code'], ['rb', '</>', 'code'], ['lua', '</>', 'code'],
    ];
    const FILE_TYPE_MAP = new Map();
    for (const [ext, label, tone] of FILE_TYPES) {
      if (!FILE_TYPE_MAP.has(ext)) FILE_TYPE_MAP.set(ext, { label, tone });
    }

    function fileName(path) {
      const parts = String(path).split(/[\\/]/);
      return parts[parts.length - 1] || String(path);
    }

    function fileExtension(name) {
      const dot = name.lastIndexOf('.');
      return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : '';
    }

    function fileType(name) {
      const ext = fileExtension(name);
      const known = FILE_TYPE_MAP.get(ext);
      if (known) return known;
      const label = ext ? ext.slice(0, 3).toUpperCase() : 'FILE';
      return { label, tone: 'neutral' };
    }

    function shortDirectory(path) {
      const parts = String(path).replace(/\\/g, '/').split('/');
      parts.pop();
      const nonEmpty = parts.filter(Boolean);
      if (nonEmpty.length === 0) return '';
      const tail = nonEmpty.slice(-2).join('/');
      return nonEmpty.length > 2 ? `…/${tail}` : tail;
    }

    // Same source the built-in deliverables card reads: every Turn's published
    // `deliverables` data. The newest Turn and newest item come first.
    function collectDeliverables(timeline) {
      if (!timeline || !Array.isArray(timeline.turnOrder) || !timeline.turns) return [];
      const ordered = new Map();
      for (const turnNumber of timeline.turnOrder) {
        const turn = timeline.turns.get(turnNumber);
        const data = turn && turn.data ? turn.data.get('deliverables') : undefined;
        if (!data) continue;
        const items = [...(Array.isArray(data.produced) ? data.produced : []), ...(Array.isArray(data.presented) ? data.presented : [])];
        for (const item of items) {
          if (!item || typeof item.path !== 'string' || item.path.trim().length === 0) continue;
          const path = item.path;
          const key = path.toLowerCase();
          ordered.delete(key);
          ordered.set(key, { key, path, name: fileName(path), directory: shortDirectory(path) });
        }
      }
      return [...ordered.values()].reverse();
    }

    function readCollapsed() {
      try {
        const value = window.localStorage.getItem(STORAGE_KEY);
        return value === null
          ? window.localStorage.getItem('dsh-deliverables-dock:collapsed-v1') === '1'
          : value === '1';
      } catch {
        return false;
      }
    }

    function writeCollapsed(value) {
      try {
        window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
      } catch {
        // Private mode or a storage policy may reject persistence. The toggle
        // still works for this mounted component.
      }
    }

    function readPosition() {
      try {
        const value = JSON.parse(
          window.localStorage.getItem(POSITION_KEY) ?? window.localStorage.getItem(LEGACY_POSITION_KEY),
        );
        return value && Number.isFinite(value.x) && Number.isFinite(value.y) ? { x: value.x, y: value.y } : null;
      } catch {
        return null;
      }
    }

    function writePosition(value) {
      try {
        if (value) window.localStorage.setItem(POSITION_KEY, JSON.stringify(value));
        else window.localStorage.removeItem(POSITION_KEY);
      } catch {
        // Dragging still works when storage is unavailable.
      }
    }

    function readSize() {
      try {
        const value = JSON.parse(
          window.localStorage.getItem(SIZE_KEY) ?? window.localStorage.getItem(LEGACY_SIZE_KEY),
        );
        return value && Number.isFinite(value.w) && Number.isFinite(value.h) ? { w: value.w, h: value.h } : null;
      } catch {
        return null;
      }
    }

    function writeSize(value) {
      try {
        if (value) window.localStorage.setItem(SIZE_KEY, JSON.stringify(value));
        else window.localStorage.removeItem(SIZE_KEY);
      } catch {
        // Resizing still works when storage is unavailable.
      }
    }

    function markSvg(d, size, extra) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        ...extra,
      }, h('path', { d }));
    }

    const ICON_FILES = 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z M14 2v6h6 M8 13h8 M8 17h6';
    const ICON_CHEVRON_UP = 'm6 15 6-6 6 6';
    const ICON_CHEVRON_DOWN = 'm6 9 6 6 6-6';
    const ICON_OPEN = 'M7 17 17 7 M9 7h8v8';

    function FileMark({ type }) {
      return h('span', {
        className: `ddock-ftype ddock-tone-${type.tone}`,
        'aria-hidden': 'true',
        style: { fontSize: type.label.length > 2 ? '8.5px' : '11px' },
      }, type.label);
    }

    function DeliverablesDock(props) {
      const { sessionSource, panelInfo, openDeliverable, useContextMenu } = props;
      const subscribeSession = useCallback((notify) => sessionSource.subscribe(notify), [sessionSource]);
      const getSession = useCallback(() => sessionSource.getSnapshot(), [sessionSource]);
      const binding = useSyncExternalStore(subscribeSession, getSession);
      const subscribePanel = useCallback((notify) => (panelInfo ? panelInfo.subscribe(notify) : NOOP), [panelInfo]);
      const getPanel = useCallback(() => (panelInfo ? panelInfo.getSnapshot() : null), [panelInfo]);
      const panel = useSyncExternalStore(subscribePanel, getPanel);
      const chatSource = binding && binding.hooks ? binding.hooks.chat : undefined;
      const subscribeChat = useCallback((notify) => (chatSource ? chatSource.subscribe(notify) : NOOP), [chatSource]);
      const getChat = useCallback(() => (chatSource ? chatSource.getSnapshot() : null), [chatSource]);
      const chat = useSyncExternalStore(subscribeChat, getChat);
      const [collapsed, setCollapsed] = useState(readCollapsed);
      const [position, setPosition] = useState(readPosition);
      const [size, setSize] = useState(readSize);
      const layerRef = useRef(null);
      const dragRef = useRef(null);
      const resizeRef = useRef(null);
      const suppressClickUntilRef = useRef(0);
      const timeline = chat ? chat.timeline : undefined;
      const files = useMemo(() => collectDeliverables(timeline), [timeline]);

      useEffect(() => {
        if (!position && !size) return undefined;
        const fit = () => {
          const layer = layerRef.current;
          if (!layer) return;
          const rect = layer.getBoundingClientRect();
          let nextSize = size;
          if (size) {
            const maxW = Math.min(MAX_W, Math.max(160, window.innerWidth - EDGE * 2));
            const maxH = Math.min(MAX_H, Math.max(96, window.innerHeight - EDGE * 2));
            const w = Math.max(160, Math.min(size.w, maxW));
            const h = Math.max(96, Math.min(size.h, maxH));
            if (w !== size.w || h !== size.h) {
              nextSize = { w: Math.round(w), h: Math.round(h) };
              setSize(nextSize);
              writeSize(nextSize);
            }
          }
          if (position) {
            const width = !collapsed && nextSize ? nextSize.w : rect.width;
            const height = !collapsed && nextSize ? nextSize.h : rect.height;
            const x = Math.max(EDGE, Math.min(position.x, window.innerWidth - width - EDGE));
            const y = Math.max(EDGE, Math.min(position.y, window.innerHeight - height - EDGE));
            if (x !== position.x || y !== position.y) {
              const next = { x: Math.round(x), y: Math.round(y) };
              setPosition(next);
              writePosition(next);
            }
          }
        };
        fit();
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
      }, [position, size, collapsed, files.length]);

      useEffect(() => () => {
        if (dragRef.current) dragRef.current.stop();
        if (resizeRef.current) resizeRef.current.stop();
      }, []);

      const chatVisible = Boolean(panel && panel.activePanelId === null);
      const sessionFace = binding && binding.hooks ? binding.hooks.session : undefined;
      const boundSessionId = binding && binding.key;
      useEffect(() => {
        if (!chatVisible || !sessionFace || typeof sessionFace.loadOlder !== 'function' || typeof sessionFace.getSnapshot !== 'function') return undefined;
        let cancelled = false;
        const waitForChange = () => new Promise((resolve) => {
          let settled = false;
          let timer;
          let unsubscribe;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (timer !== undefined) clearTimeout(timer);
            if (unsubscribe) unsubscribe();
            resolve();
          };
          unsubscribe = sessionFace.subscribe(finish);
          if (settled) unsubscribe();
          else timer = setTimeout(finish, 250);
        });
        const loadAll = async () => {
          while (!cancelled) {
            const before = sessionFace.getSnapshot();
            if (!before || before.openState === 'error' || !before.hasMore) return;
            if (before.openState !== 'open' || before.loadingOlder || before.historyLoadStatus === 'pendingConsumption') {
              await waitForChange();
              continue;
            }
            if (before.historyLoadStatus === 'error') return;
            await sessionFace.loadOlder();
            if (cancelled) return;
            const after = sessionFace.getSnapshot();
            if (!after || after.historyLoadStatus === 'error') return;
            if (after.hasMore && after.openState === 'open' && after.historyLoadStatus === 'idle' && !after.loadingOlder && after === before) {
              await waitForChange();
            }
          }
        };
        void loadAll();
        return () => { cancelled = true; };
      }, [chatVisible, sessionFace, boundSessionId]);

      if (!sessionSource || !binding || !chatSource || typeof binding.key !== 'string' || files.length === 0) return null;
      if (!panel || panel.activePanelId !== null) return null;

      const sessionId = binding.key;
      const getTriggerProps = useContextMenu ? useContextMenu().getTriggerProps : () => ({});
      const updateCollapsed = (value) => {
        setCollapsed(value);
        writeCollapsed(value);
      };
      const resetLayout = () => {
        writePosition(null);
        writeSize(null);
        setPosition(null);
        setSize(null);
      };
      const startDrag = (event) => {
        if (dragRef.current || resizeRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
        const layer = layerRef.current;
        if (!layer) return;
        const rect = layer.getBoundingClientRect();
        const drag = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          x: rect.left,
          y: rect.top,
          moved: false,
        };
        const stop = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', end);
          window.removeEventListener('pointercancel', end);
          if (dragRef.current === drag) dragRef.current = null;
        };
        const move = (moveEvent) => {
          if (moveEvent.pointerId !== drag.pointerId) return;
          if (!drag.moved && Math.hypot(moveEvent.clientX - drag.startX, moveEvent.clientY - drag.startY) < 4) return;
          drag.moved = true;
          moveEvent.preventDefault();
          const bounds = layer.getBoundingClientRect();
          const maxX = Math.max(EDGE, window.innerWidth - bounds.width - EDGE);
          const maxY = Math.max(EDGE, window.innerHeight - bounds.height - EDGE);
          drag.x = Math.round(Math.max(EDGE, Math.min(maxX, moveEvent.clientX - drag.offsetX)));
          drag.y = Math.round(Math.max(EDGE, Math.min(maxY, moveEvent.clientY - drag.offsetY)));
          setPosition({ x: drag.x, y: drag.y });
        };
        const end = (endEvent) => {
          if (endEvent.pointerId !== drag.pointerId) return;
          stop();
          if (!drag.moved) return;
          suppressClickUntilRef.current = Date.now() + 250;
          writePosition({ x: drag.x, y: drag.y });
        };
        drag.stop = stop;
        dragRef.current = drag;
        window.addEventListener('pointermove', move, { passive: false });
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
      };
      const startResize = (side, event) => {
        if (dragRef.current || resizeRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault();
        event.stopPropagation();
        const layer = layerRef.current;
        if (!layer) return;
        const rect = layer.getBoundingClientRect();
        const resize = {
          pointerId: event.pointerId,
          side,
          startX: event.clientX,
          startY: event.clientY,
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          moved: false,
        };
        const west = side === 'w' || side === 'nw' || side === 'sw';
        const east = side === 'e' || side === 'ne' || side === 'se';
        const north = side === 'n' || side === 'nw' || side === 'ne';
        const south = side === 's' || side === 'sw' || side === 'se';
        const stop = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', end);
          window.removeEventListener('pointercancel', end);
          if (resizeRef.current === resize) resizeRef.current = null;
        };
        const move = (moveEvent) => {
          if (moveEvent.pointerId !== resize.pointerId) return;
          const dx = moveEvent.clientX - resize.startX;
          const dy = moveEvent.clientY - resize.startY;
          if (!resize.moved && Math.hypot(dx, dy) < 3) return;
          resize.moved = true;
          moveEvent.preventDefault();
          const maxW = Math.min(MAX_W, Math.max(160, window.innerWidth - EDGE * 2));
          const maxH = Math.min(MAX_H, Math.max(96, window.innerHeight - EDGE * 2));
          let x = resize.left;
          let y = resize.top;
          let w = resize.width;
          let h = resize.height;
          if (west) {
            const available = Math.max(1, Math.min(maxW, resize.right - EDGE));
            w = Math.round(Math.max(Math.min(MIN_W, available), Math.min(available, resize.width - dx)));
            x = resize.right - w;
          } else if (east) {
            const available = Math.max(1, Math.min(maxW, window.innerWidth - EDGE - resize.left));
            w = Math.round(Math.max(Math.min(MIN_W, available), Math.min(available, resize.width + dx)));
          }
          if (north) {
            const available = Math.max(1, Math.min(maxH, resize.bottom - EDGE));
            h = Math.round(Math.max(Math.min(MIN_H, available), Math.min(available, resize.height - dy)));
            y = resize.bottom - h;
          } else if (south) {
            const available = Math.max(1, Math.min(maxH, window.innerHeight - EDGE - resize.top));
            h = Math.round(Math.max(Math.min(MIN_H, available), Math.min(available, resize.height + dy)));
          }
          resize.currentX = x;
          resize.currentY = y;
          resize.currentW = w;
          resize.currentH = h;
          setPosition({ x, y });
          setSize({ w, h });
        };
        const end = (endEvent) => {
          if (endEvent.pointerId !== resize.pointerId) return;
          stop();
          if (!resize.moved) return;
          const nextPosition = { x: resize.currentX, y: resize.currentY };
          const nextSize = { w: resize.currentW, h: resize.currentH };
          writePosition(nextPosition);
          writeSize(nextSize);
        };
        resize.stop = stop;
        resizeRef.current = resize;
        window.addEventListener('pointermove', move, { passive: false });
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
      };
      const layerProps = {
        ref: layerRef,
        className: `ddock-layer${position ? ' ddock-fixed' : ''}`,
        style: position ? { left: `${position.x}px`, top: `${position.y}px` } : undefined,
      };

      if (collapsed) {
      return h('div', { ...layerProps, 'data-session-output-display': 'collapsed' },
          h('button', {
            type: 'button',
            className: 'ddock-pill',
            onPointerDown: startDrag,
            onClick: () => {
              if (Date.now() >= suppressClickUntilRef.current) updateCollapsed(false);
            },
            title: '拖动移动 · 点击展开会话产出',
            'aria-expanded': false,
          },
            h('span', { className: 'ddock-mark' }, markSvg(ICON_FILES, 15)),
            h('span', null, '会话产出'),
            h('span', { className: 'ddock-count' }, files.length),
            markSvg(ICON_CHEVRON_UP, 14),
          ),
        );
      }

      const rows = files.map((file) => {
        const type = fileType(file.name);
        const menuProps = getTriggerProps({ kind: 'file', value: { sessionId, path: file.path } });
        return h('button', {
          key: file.key,
          type: 'button',
          className: 'ddock-row',
          onClick: () => openDeliverable(sessionId, file.path),
          title: file.path,
          'aria-label': `打开 ${file.name}`,
          ...menuProps,
        },
          h(FileMark, { type }),
          h('span', { className: 'ddock-meta' },
            h('span', { className: 'ddock-name' }, file.name),
            file.directory ? h('span', { className: 'ddock-dir' }, file.directory) : null,
          ),
          h('span', { className: 'ddock-open' }, markSvg(ICON_OPEN, 13)),
        );
      });

      const cardStyle = size ? { width: `${size.w}px`, height: `${size.h}px` } : undefined;
      const resizeHandle = (side) => h('span', {
        className: `ddock-resize ddock-resize-${side}`,
        'aria-hidden': 'true',
        onPointerDown: (event) => startResize(side, event),
      });
      const resizeHandles = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map(resizeHandle);

      return h('div', { ...layerProps, 'data-session-output-display': 'expanded' },
        h('section', { className: `ddock-card${size ? ' ddock-sized' : ''}`, style: cardStyle, role: 'region', 'aria-label': '会话产出' },
          h('header', {
            className: 'ddock-head',
            title: '按住拖动移动 · 双击恢复默认',
            onPointerDown: (event) => {
              if (event.target && event.target.closest && event.target.closest('button')) return;
              startDrag(event);
            },
            onDoubleClick: (event) => {
              if (event.target && event.target.closest && event.target.closest('button')) return;
              resetLayout();
            },
          },
            h('span', { className: 'ddock-mark' }, markSvg(ICON_FILES, 15)),
            h('span', { className: 'ddock-title' }, '会话产出'),
            h('span', { className: 'ddock-count', title: `共 ${files.length} 个文件` }, files.length),
            h('span', { className: 'ddock-spacer' }),
            h('button', {
              type: 'button',
              className: 'ddock-icon-btn',
              onClick: () => updateCollapsed(true),
              title: '收起到右下角',
              'aria-label': '收起会话产出',
              'aria-expanded': true,
            }, markSvg(ICON_CHEVRON_DOWN, 16)),
          ),
          h('div', { className: 'ddock-list', role: 'list', 'aria-label': '本次会话生成或展示的文件' }, rows),
          ...resizeHandles,
        ),
      );
    }

    const CSS = `
.ddock-layer{position:fixed;right:16px;bottom:calc(166px + env(safe-area-inset-bottom,0px));z-index:9000;display:flex;justify-content:flex-end;align-items:flex-end;max-width:calc(100vw - 24px);pointer-events:none;color:var(--dsw-alias-label-primary,#1f2328);font-family:var(--dsw-font-family,inherit);line-height:1.4;text-align:left}
.ddock-layer.ddock-fixed{right:auto;bottom:auto}
.ddock-layer *,.ddock-layer *::before,.ddock-layer *::after{box-sizing:border-box}
.ddock-card{pointer-events:auto;position:relative;width:296px;max-width:calc(100vw - 24px);display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24));border-radius:14px;box-shadow:0 12px 34px color-mix(in srgb,var(--dsw-alias-label-primary,#000) 12%,transparent),0 2px 8px color-mix(in srgb,var(--dsw-alias-label-primary,#000) 5%,transparent);transform-origin:100% 100%;animation:ddock-appear .16s ease-out both}
.ddock-head{display:flex;align-items:center;flex:0 0 auto;gap:7px;min-height:42px;padding:8px 8px 8px 11px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));background:transparent;cursor:grab;user-select:none;touch-action:none}
.ddock-head:active{cursor:grabbing}
.ddock-mark{display:inline-flex;align-items:center;justify-content:center;flex:none;width:23px;height:23px;border-radius:7px;color:var(--dsw-alias-label-primary,#0f1115);background:color-mix(in srgb,var(--dsw-alias-label-primary,#0f1115) 6.5%,transparent)}
.ddock-title{font-size:13px;font-weight:400;letter-spacing:.01em;white-space:nowrap;color:var(--dsw-alias-label-primary,#1f2328)}
.ddock-count{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:18px;height:18px;padding:0 5px;border-radius:999px;font-size:11px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;color:#fff;background:#fa5151}
.ddock-spacer{flex:1 1 auto;min-width:0}
.ddock-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary,#81858c);cursor:pointer;transition:background .12s ease,color .12s ease}
.ddock-icon-btn:hover{color:var(--dsw-alias-label-primary,#1f2328);background:color-mix(in srgb,var(--dsw-alias-label-primary,#1f2328) 8%,transparent)}
.ddock-icon-btn:focus-visible,.ddock-row:focus-visible,.ddock-pill:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#3b6ef5);outline-offset:-2px}
.ddock-list{display:flex;flex-direction:column;gap:1px;min-height:0;max-height:clamp(122px,calc(100vh - 424px),276px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:5px 5px 9px;margin-right:6px}
.ddock-card.ddock-sized .ddock-list{flex:1 1 auto;min-height:0;max-height:none}
.ddock-list::-webkit-scrollbar{width:12px}
.ddock-list::-webkit-scrollbar-track{background:color-mix(in srgb,var(--dsw-alias-label-primary,#000) 6.5%,transparent);border-radius:999px;margin:2px 2px}
.ddock-list::-webkit-scrollbar-thumb{border-radius:999px;min-height:32px;background:color-mix(in srgb,var(--dsw-alias-label-primary,#000) 32%,transparent);border:2px solid transparent;background-clip:padding-box}
.ddock-list::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#000) 44%,transparent);border:2px solid transparent;background-clip:padding-box}
.ddock-list::-webkit-scrollbar-button:single-button{display:block;height:13px;background-color:transparent;background-position:center;background-repeat:no-repeat;background-size:8px 8px}
.ddock-list::-webkit-scrollbar-button:single-button:vertical:decrement{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M1.5 6.5 5 3l3.5 3.5' fill='none' stroke='%2381858c' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
.ddock-list::-webkit-scrollbar-button:single-button:vertical:increment{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M1.5 3.5 5 7l3.5-3.5' fill='none' stroke='%2381858c' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
.ddock-row{display:flex;align-items:center;gap:9px;flex:none;width:100%;min-height:45px;padding:6px 7px;border:0;border-radius:9px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .12s ease}
.ddock-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#1f2328) 5.5%,transparent)}
.ddock-row:active{background:color-mix(in srgb,var(--dsw-alias-label-primary,#1f2328) 10%,transparent)}
.ddock-ftype{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;border-radius:8px;font-weight:700;line-height:1;letter-spacing:.01em;white-space:nowrap;font-family:var(--dsw-font-family,inherit)}
.ddock-tone-word{color:var(--dsw-alias-state-business-primary,#2f6bff);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f6bff) 11%,transparent)}
.ddock-tone-pdf{color:var(--dsw-alias-state-error-primary,#d93f3f);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d93f3f) 12%,transparent)}
.ddock-tone-slides{color:var(--dsw-alias-state-warn-label,#b45309);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 13%,transparent)}
.ddock-tone-sheet,.ddock-tone-image{color:var(--dsw-alias-state-success-primary,#248a4a);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#248a4a) 12%,transparent)}
.ddock-tone-matlab{color:var(--dsw-alias-state-business-primary,#2f6bff);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f6bff) 11%,transparent)}
.ddock-tone-code{color:var(--dsw-alias-label-primary,#0f1115);background:color-mix(in srgb,var(--dsw-alias-label-primary,#0f1115) 6.5%,transparent)}
.ddock-tone-text,.ddock-tone-archive,.ddock-tone-neutral{color:var(--dsw-alias-label-primary,#0f1115);background:color-mix(in srgb,var(--dsw-alias-label-primary,#0f1115) 6.5%,transparent)}
.ddock-meta{display:flex;flex-direction:column;gap:1px;flex:1 1 auto;min-width:0}
.ddock-name{display:block;font-size:13px;font-weight:500;line-height:1.38;color:var(--dsw-alias-label-primary,#1f2328);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ddock-dir{display:block;font-size:11px;line-height:1.35;color:var(--dsw-alias-label-secondary,#667085);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ddock-open{display:inline-flex;align-items:center;justify-content:center;flex:none;width:18px;height:18px;color:var(--dsw-alias-label-secondary,#667085);opacity:.55;transition:opacity .12s ease,transform .12s ease}
.ddock-row:hover .ddock-open{opacity:.95;transform:translate(1px,-1px)}
.ddock-pill{pointer-events:auto;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 11px 0 8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24));border-radius:999px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2328);box-shadow:0 6px 20px color-mix(in srgb,var(--dsw-alias-label-primary,#000) 11%,transparent);font:inherit;font-size:12px;font-weight:400;line-height:1;cursor:grab;user-select:none;touch-action:none;white-space:nowrap;transition:transform .12s ease,border-color .12s ease}
.ddock-pill .ddock-mark{width:22px;height:22px;border-radius:999px}
.ddock-pill:hover{transform:translateY(-1px);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#3b6ef5) 40%,var(--dsw-alias-border-l2,rgba(127,127,127,.24)))}
.ddock-pill:active{transform:translateY(0);cursor:grabbing}
.ddock-resize{position:absolute;z-index:2;background:transparent;touch-action:none}
.ddock-resize-n,.ddock-resize-s{left:12px;right:18px;height:5px;cursor:ns-resize}
.ddock-resize-n{top:0}
.ddock-resize-s{bottom:0}
.ddock-resize-w{width:5px;cursor:ew-resize}
.ddock-resize-e{width:6px;cursor:ew-resize}
.ddock-resize-w{left:0;top:12px;bottom:12px}
.ddock-resize-e{right:0;top:10px;bottom:13px}
.ddock-resize-nw,.ddock-resize-ne,.ddock-resize-sw,.ddock-resize-se{width:10px;height:10px}
.ddock-resize-nw{left:0;top:0;width:12px;cursor:nwse-resize}
.ddock-resize-ne{right:0;top:0;width:8px;height:8px;cursor:nesw-resize}
.ddock-resize-sw{left:0;bottom:0;width:12px;height:12px;cursor:nesw-resize}
.ddock-resize-se{right:0;bottom:0;width:10px;height:12px;cursor:nwse-resize}
@keyframes ddock-appear{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@media (prefers-reduced-motion:reduce){.ddock-card{animation:none}.ddock-icon-btn,.ddock-row,.ddock-open,.ddock-pill{transition:none}}
@media (max-width:520px){.ddock-layer{right:12px;bottom:calc(156px + env(safe-area-inset-bottom,0px));max-width:calc(100vw - 24px)}.ddock-card{width:280px}}
`;

    return {
      inject: ['slots', 'uiSession', 'sidebarRight', 'layout'],
      apply(ctx) {
        ctx.effect(() => {
          const old = document.getElementById(STYLE_ID);
          if (old) old.remove();
          const style = document.createElement('style');
          style.id = STYLE_ID;
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => style.remove();
        }, 'deliverables-dock: styles');

        const sessionSource = ctx.uiSession.adapter.current;
        const openDeliverable = (sessionId, path) => {
          if (typeof sessionId !== 'string' || typeof path !== 'string' || path.length === 0) return;
          ctx.sidebarRight.openResourceIn(sessionId, sessionFileAddress(sessionId, path), { destination: 'sidebar' });
        };

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'deliverables-dock',
          order: 60,
          inject: () => ({ sessionSource, panelInfo: ctx.layout.panelInfo, openDeliverable }),
        }, DeliverablesDock));
      },
    };
  },
});
