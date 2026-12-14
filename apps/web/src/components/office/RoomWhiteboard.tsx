'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Eraser, Highlighter, Pen, Trash2, Undo2 } from 'lucide-react';
import type { WhiteboardStrokeDTO } from '@vo/shared';
import { cn } from '@/lib/cn';

interface RoomWhiteboardProps {
  roomId: string;
  roomName: string;
  incomingStroke: WhiteboardStrokeDTO | null;
  incomingUndo?: { roomId: string; strokeId: string } | null;
  clearSignal: number;
  demoMode?: boolean;
  initialDemoStrokes?: WhiteboardStrokeDTO[];
  onDemoStrokeAdded?: (roomId: string, stroke: WhiteboardStrokeDTO) => void;
  onDemoCleared?: (roomId: string) => void;
}

const COLORS = ['#1A1917', '#2B5B84', '#2F8F5B', '#B8423A', '#C9822B', '#6D547E'];

export function RoomWhiteboard({
  roomId,
  roomName,
  incomingStroke,
  incomingUndo = null,
  clearSignal,
  demoMode = false,
  initialDemoStrokes,
  onDemoStrokeAdded,
  onDemoCleared,
}: RoomWhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<WhiteboardStrokeDTO[]>([]);
  const ownStrokeIdsRef = useRef<string[]>([]);
  const activePointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const drawingRef = useRef(false);

  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [color, setColor] = useState('#1A1917');
  const [width, setWidth] = useState(3);
  const [canUndo, setCanUndo] = useState(false);

  const drawStroke = useCallback((ctx: CanvasRenderingContext2D, s: WhiteboardStrokeDTO, w: number, h: number) => {
    if (s.points.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.tool === 'eraser') {
      ctx.strokeStyle = '#FDFCF9';
      ctx.lineWidth = Math.max(14, s.width * 4);
      ctx.globalAlpha = 1;
    } else if (s.tool === 'highlighter') {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(12, s.width * 3.5);
      ctx.globalAlpha = 0.28;
    } else {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    const first = s.points[0]!;
    ctx.moveTo(first.x * w, first.y * h);
    if (s.points.length === 1) {
      ctx.lineTo(first.x * w + 0.5, first.y * h + 0.5);
    } else {
      for (let i = 1; i < s.points.length; i += 1) {
        const pt = s.points[i]!;
        ctx.lineTo(pt.x * w, pt.y * h);
      }
    }
    ctx.stroke();
    ctx.restore();
  }, []);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FDFCF9';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle dot grid
    ctx.fillStyle = '#E5DFD5';
    for (let x = 24; x < canvas.width; x += 28) {
      for (let y = 24; y < canvas.height; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    for (const s of strokesRef.current) {
      drawStroke(ctx, s, canvas.width, canvas.height);
    }
  }, [drawStroke]);

  useEffect(() => {
    let active = true;
    strokesRef.current = demoMode ? [...(initialDemoStrokes ?? [])] : [];
    ownStrokeIdsRef.current = [];
    setCanUndo(false);
    redrawAll();

    if (demoMode) {
      return () => {
        active = false;
      };
    }

    fetch(`/api/realtime/whiteboard?roomId=${encodeURIComponent(roomId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.strokes) return;
        strokesRef.current = data.strokes as WhiteboardStrokeDTO[];
        redrawAll();
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [roomId, redrawAll, demoMode, initialDemoStrokes]);

  useEffect(() => {
    if (!incomingStroke || incomingStroke.roomId !== roomId) return;
    if (strokesRef.current.some((s) => s.id === incomingStroke.id)) return;
    strokesRef.current.push(incomingStroke);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      drawStroke(ctx, incomingStroke, canvas.width, canvas.height);
    }
  }, [incomingStroke, roomId, drawStroke]);

  useEffect(() => {
    if (!incomingUndo || incomingUndo.roomId !== roomId) return;
    const before = strokesRef.current.length;
    strokesRef.current = strokesRef.current.filter((s) => s.id !== incomingUndo.strokeId);
    ownStrokeIdsRef.current = ownStrokeIdsRef.current.filter((id) => id !== incomingUndo.strokeId);
    setCanUndo(ownStrokeIdsRef.current.length > 0);
    if (strokesRef.current.length !== before) {
      redrawAll();
    }
  }, [incomingUndo, roomId, redrawAll]);

  useEffect(() => {
    if (clearSignal === 0) return;
    strokesRef.current = [];
    ownStrokeIdsRef.current = [];
    setCanUndo(false);
    redrawAll();
  }, [clearSignal, redrawAll]);

  function getNormPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormPoint(e);
    activePointsRef.current = [pt];
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const pt = getNormPoint(e);
    const pts = activePointsRef.current;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.002) return;
    pts.push(pt);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx && prev) {
      drawStroke(
        ctx,
        {
          id: 'live',
          roomId,
          authorMembershipId: 'self',
          color,
          width,
          tool,
          points: [prev, pt],
        },
        canvas.width,
        canvas.height,
      );
    }
  }

  async function handlePointerUp() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const points = activePointsRef.current;
    activePointsRef.current = [];
    if (points.length === 0) return;

    const optimisticId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const localStroke: WhiteboardStrokeDTO = {
      id: optimisticId,
      roomId,
      authorMembershipId: 'self',
      color,
      width,
      tool,
      points,
    };
    strokesRef.current.push(localStroke);
    ownStrokeIdsRef.current.push(optimisticId);
    setCanUndo(true);

    if (demoMode) {
      onDemoStrokeAdded?.(roomId, localStroke);
      return;
    }

    try {
      const res = await fetch('/api/realtime/whiteboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, color, width, tool, points }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.stroke) {
          const saved = data.stroke as WhiteboardStrokeDTO;
          strokesRef.current = strokesRef.current.map((s) => (s.id === optimisticId ? saved : s));
          ownStrokeIdsRef.current = ownStrokeIdsRef.current.map((id) =>
            id === optimisticId ? saved.id : id,
          );
        }
      }
    } catch {
      // non-fatal
    }
  }

  const handleUndo = useCallback(async () => {
    const targetId = ownStrokeIdsRef.current.pop();
    setCanUndo(ownStrokeIdsRef.current.length > 0);
    if (!targetId) return;

    strokesRef.current = strokesRef.current.filter((s) => s.id !== targetId);
    redrawAll();

    if (demoMode) return;

    await fetch('/api/realtime/whiteboard', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, strokeId: targetId }),
    }).catch(() => {});
  }, [demoMode, redrawAll, roomId]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (ownStrokeIdsRef.current.length > 0) {
          e.preventDefault();
          void handleUndo();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  async function handleClear() {
    strokesRef.current = [];
    ownStrokeIdsRef.current = [];
    setCanUndo(false);
    redrawAll();
    if (demoMode) {
      onDemoCleared?.(roomId);
      return;
    }
    await fetch(`/api/realtime/whiteboard?roomId=${encodeURIComponent(roomId)}`, {
      method: 'DELETE',
    }).catch(() => {});
  }

  function handleDownloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `whiteboard-${roomName.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
  }

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col rounded-lg border-2 border-[#38332D] bg-[#FDFCF9] overflow-hidden shadow-room">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-paper-300 bg-paper-50 px-2.5 sm:px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('pen')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium',
              tool === 'pen' ? 'bg-ink-900 text-paper-50' : 'text-ink-600 hover:bg-paper-200',
            )}
          >
            <Pen className="h-3.5 w-3.5" /> Pen
          </button>
          <button
            type="button"
            onClick={() => setTool('highlighter')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium',
              tool === 'highlighter'
                ? 'bg-ink-900 text-paper-50'
                : 'text-ink-600 hover:bg-paper-200',
            )}
          >
            <Highlighter className="h-3.5 w-3.5" /> Highlight
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium',
              tool === 'eraser' ? 'bg-ink-900 text-paper-50' : 'text-ink-600 hover:bg-paper-200',
            )}
          >
            <Eraser className="h-3.5 w-3.5" /> Eraser
          </button>

          <div className="h-4 w-px bg-paper-300 mx-1" />

          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  if (tool === 'eraser') setTool('pen');
                }}
                style={{ backgroundColor: c }}
                className={cn(
                  'h-5 w-5 rounded-full border-2 transition-transform',
                  color === c && tool !== 'eraser'
                    ? 'border-ink-900 scale-110'
                    : 'border-white shadow-sm',
                )}
              />
            ))}
          </div>

          <input
            type="range"
            min={2}
            max={10}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
            title="Stroke thickness"
            className="w-16 ml-1 accent-ink-900"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline font-mono text-[10px] text-ink-400 mr-1">
            LIVE ROOM BOARD · {roomName.toUpperCase()}
          </span>
          <button
            type="button"
            onClick={() => void handleUndo()}
            disabled={!canUndo}
            title="Undo last stroke (Ctrl/Cmd+Z)"
            className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2 py-1 text-xs text-ink-700 hover:bg-paper-100 disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" /> Undo
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2 py-1 text-xs text-ink-700 hover:bg-paper-100"
          >
            <Download className="h-3 w-3" /> Export
          </button>
          <button
            type="button"
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1 rounded border border-[#E5B8B3] bg-[#FBEFED] px-2 py-1 text-xs text-studio-brick hover:bg-[#F7E0DC]"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-[220px] w-full">
        <canvas
          ref={canvasRef}
          width={1200}
          height={640}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => void handlePointerUp()}
          onPointerCancel={() => void handlePointerUp()}
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair block"
        />
      </div>
    </div>
  );
}
