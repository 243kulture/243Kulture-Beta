// @ts-check
import { useEffect, useRef } from "react";

/**
 * Capture signature manuscrite / à l'écran (canvas). Pas eIDAS.
 *
 * @param {{
 *   onChange?: (dataUrl: string | null) => void,
 *   height?: number,
 *   className?: string,
 *   "data-testid"?: string,
 * }} props
 */
export function QuoteSignaturePad({
  onChange,
  height = 160,
  className = "",
  "data-testid": testId = "quote-signature-pad",
}) {
  const canvasRef = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const drawing = useRef(false);
  const hasInk = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#14161f";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, height);
    hasInk.current = false;
    onChangeRef.current?.(null);
  }, [height]);

  const emit = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk.current) {
      onChangeRef.current?.(null);
      return;
    }
    onChangeRef.current?.(canvas.toDataURL("image/png"));
  };

  const point = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const src = "touches" in e && e.touches[0] ? e.touches[0] : e;
    return { x: src.clientX - rect.left, y: src.clientY - rect.top };
  };

  const start = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    drawing.current = true;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };

  const move = (e) => {
    if (!drawing.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    hasInk.current = true;
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    emit();
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, height);
    hasInk.current = false;
    onChangeRef.current?.(null);
  };

  return (
    <div className={className} data-testid={testId}>
      <canvas
        ref={canvasRef}
        className="w-full touch-none rounded-xl border"
        style={{ height, borderColor: "rgba(20,22,31,0.12)", background: "#fff", cursor: "crosshair" }}
        data-testid={`${testId}-canvas`}
        onMouseDown={start}
        onMouseMove={move}
        onMouseUp={end}
        onMouseLeave={end}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
      />
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={clear}
          className="text-sm min-h-[40px] px-3 rounded-lg"
          style={{ color: "#5c6478" }}
          data-testid={`${testId}-clear`}
        >
          Effacer
        </button>
      </div>
    </div>
  );
}
