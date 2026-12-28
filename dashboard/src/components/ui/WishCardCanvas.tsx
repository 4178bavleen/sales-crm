import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { PhotoShape } from "../../types/calendar";

export interface WishCardLayoutConfig {
  photoX: number;
  photoY: number;
  photoSize: number;
  photoShape: PhotoShape;
  photoBorderColor: string;
  photoBorderWidth: number;
  nameX: number;
  nameY: number;
  nameColor: string;
  nameFontSize: number;
  messageX: number;
  messageY: number;
  messageColor: string;
  messageFontSize: number;
}

export interface WishCardCanvasProps {
  templateSrc: string | null;
  photoSrc: string | null;
  employeeName: string;
  wishMessage: string;
  layout: WishCardLayoutConfig;
  photoZoom?: number;
  photoPanX?: number;
  photoPanY?: number;
  interactive?: boolean;
  selectedLayer?: "photo" | "name" | "message" | null;
  onSelectLayer?: (layer: "photo" | "name" | "message") => void;
  onMoveLayer?: (layer: "photo" | "name" | "message", xPct: number, yPct: number) => void;
  className?: string;
}

export interface WishCardCanvasHandle {
  toPngBlob: () => Promise<Blob>;
  downloadPng: (filename: string) => Promise<void>;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith("blob:") && !src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

const WishCardCanvas = forwardRef<WishCardCanvasHandle, WishCardCanvasProps>(
  function WishCardCanvas(
    {
      templateSrc,
      photoSrc,
      employeeName,
      wishMessage,
      layout,
      photoZoom = 1,
      photoPanX = 0,
      photoPanY = 0,
      interactive = false,
      selectedLayer = null,
      onSelectLayer,
      onMoveLayer,
      className = "",
    },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
    const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const draggingRef = useRef<"photo" | "name" | "message" | null>(null);

    useEffect(() => {
      let cancelled = false;
      if (!templateSrc) {
        setTemplateImg(null);
        return;
      }
      setLoadError(null);
      loadImageElement(templateSrc)
        .then((img) => {
          if (!cancelled) setTemplateImg(img);
        })
        .catch(() => {
          if (!cancelled) {
            setTemplateImg(null);
            setLoadError("Could not load template image.");
          }
        });
      return () => {
        cancelled = true;
      };
    }, [templateSrc]);

    useEffect(() => {
      let cancelled = false;
      if (!photoSrc) {
        setPhotoImg(null);
        return;
      }
      loadImageElement(photoSrc)
        .then((img) => {
          if (!cancelled) setPhotoImg(img);
        })
        .catch(() => {
          if (!cancelled) setPhotoImg(null);
        });
      return () => {
        cancelled = true;
      };
    }, [photoSrc]);

    const renderPoster = useCallback(
      (showGuides: boolean) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const width = templateImg?.naturalWidth || 1080;
        const height = templateImg?.naturalHeight || 1080;

        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;

        ctx.clearRect(0, 0, width, height);

        // 1. Background Template
        if (templateImg) {
          ctx.drawImage(templateImg, 0, 0, width, height);
        } else {
          const grad = ctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, "#f8fafc");
          grad.addColorStop(1, "#e2e8f0");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }

        // 2. Employee Photo
        const frameSize = (Math.max(10, Math.min(80, layout.photoSize)) / 100) * width;
        const photoCx = (layout.photoX / 100) * width;
        const photoCy = (layout.photoY / 100) * height;
        const frameX = photoCx - frameSize / 2;
        const frameY = photoCy - frameSize / 2;

        const clipShape = () => {
          if (layout.photoShape === "CIRCLE") {
            ctx.beginPath();
            ctx.arc(photoCx, photoCy, frameSize / 2, 0, Math.PI * 2);
            ctx.closePath();
          } else if (layout.photoShape === "ROUNDED") {
            drawRoundedRectPath(ctx, frameX, frameY, frameSize, frameSize, frameSize * 0.16);
          } else {
            ctx.beginPath();
            ctx.rect(frameX, frameY, frameSize, frameSize);
            ctx.closePath();
          }
        };

        ctx.save();
        ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
        ctx.shadowBlur = Math.max(8, width * 0.018);
        ctx.shadowOffsetY = Math.max(4, width * 0.006);
        clipShape();
        ctx.fillStyle = "#e2e8f0";
        ctx.fill();
        ctx.restore();

        ctx.save();
        clipShape();
        ctx.clip();

        if (photoImg && photoImg.naturalWidth > 0 && photoImg.naturalHeight > 0) {
          const imgRatio = photoImg.naturalWidth / photoImg.naturalHeight;
          const baseDrawW = imgRatio >= 1 ? frameSize * imgRatio : frameSize;
          const baseDrawH = imgRatio >= 1 ? frameSize : frameSize / imgRatio;
          const drawW = baseDrawW * Math.max(1, photoZoom);
          const drawH = baseDrawH * Math.max(1, photoZoom);
          const maxShiftX = (drawW - frameSize) / 2 + frameSize * 0.25;
          const maxShiftY = (drawH - frameSize) / 2 + frameSize * 0.25;
          const offsetX = (photoPanX / 50) * maxShiftX;
          const offsetY = (photoPanY / 50) * maxShiftY;
          ctx.drawImage(
            photoImg,
            photoCx - drawW / 2 + offsetX,
            photoCy - drawH / 2 + offsetY,
            drawW,
            drawH,
          );
        } else {
          // Clean initials placeholder inside photo frame
          const phGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameSize, frameY + frameSize);
          phGrad.addColorStop(0, "#ffe4e6");
          phGrad.addColorStop(1, "#fef3c7");
          ctx.fillStyle = phGrad;
          ctx.fillRect(frameX, frameY, frameSize, frameSize);

          const initials = employeeName
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((p) => p[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "?";
          ctx.fillStyle = "#9f1239";
          ctx.font = `700 ${Math.round(frameSize * 0.34)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(initials, photoCx, photoCy);
        }
        ctx.restore();

        // Photo border stroke
        if (layout.photoBorderWidth > 0) {
          ctx.save();
          clipShape();
          ctx.lineWidth = (layout.photoBorderWidth / 1080) * width * 2;
          ctx.strokeStyle = layout.photoBorderColor || "#ffffff";
          ctx.stroke();
          ctx.restore();
        }

        // 3. Employee Name
        const nameCx = (layout.nameX / 100) * width;
        const nameCy = (layout.nameY / 100) * height;
        const namePx = Math.max(14, (layout.nameFontSize / 100) * width);

        if (employeeName.trim()) {
          ctx.save();
          ctx.fillStyle = layout.nameColor || "#0f172a";
          ctx.font = `800 ${Math.round(namePx)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(employeeName.trim(), nameCx, nameCy, width * 0.88);
          ctx.restore();
        }

        // 4. Wish / Milestone Message (word-wrapped)
        const msgCx = (layout.messageX / 100) * width;
        const msgCy = (layout.messageY / 100) * height;
        const msgPx = Math.max(12, (layout.messageFontSize / 100) * width);
        const lineHeight = msgPx * 1.35;

        if (wishMessage.trim()) {
          ctx.save();
          ctx.fillStyle = layout.messageColor || "#475569";
          ctx.font = `600 ${Math.round(msgPx)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const lines = wrapTextLines(ctx, wishMessage.trim(), width * 0.82);
          const startY = msgCy - ((lines.length - 1) * lineHeight) / 2;
          lines.forEach((line, idx) => {
            ctx.fillText(line, msgCx, startY + idx * lineHeight, width * 0.86);
          });
          ctx.restore();
        }

        // 5. Interactive designer selection guides (never included in PNG export)
        if (showGuides && interactive) {
          const drawGuide = (
            layer: "photo" | "name" | "message",
            cx: number,
            cy: number,
            boxW: number,
            boxH: number,
          ) => {
            const isSelected = selectedLayer === layer;
            ctx.save();
            ctx.strokeStyle = isSelected ? "#2563eb" : "rgba(37, 99, 235, 0.45)";
            ctx.lineWidth = Math.max(2, width * 0.003);
            ctx.setLineDash([width * 0.01, width * 0.006]);
            ctx.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
            ctx.restore();
          };

          drawGuide("photo", photoCx, photoCy, frameSize + 12, frameSize + 12);
          drawGuide("name", nameCx, nameCy, width * 0.65, namePx * 1.5);
          drawGuide("message", msgCx, msgCy, width * 0.72, msgPx * 2.4);
        }
      },
      [
        templateImg,
        photoImg,
        employeeName,
        wishMessage,
        layout,
        photoZoom,
        photoPanX,
        photoPanY,
        interactive,
        selectedLayer,
      ],
    );

    useEffect(() => {
      renderPoster(true);
    }, [renderPoster]);

    useImperativeHandle(
      ref,
      () => ({
        toPngBlob: async () => {
          const canvas = canvasRef.current;
          if (!canvas) throw new Error("Poster canvas is not ready.");
          renderPoster(false);
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error("Could not export PNG."))),
              "image/png",
            );
          });
          renderPoster(true);
          return blob;
        },
        downloadPng: async (filename: string) => {
          const canvas = canvasRef.current;
          if (!canvas) throw new Error("Poster canvas is not ready.");
          renderPoster(false);
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error("Could not export PNG."))),
              "image/png",
            );
          });
          renderPoster(true);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename.endsWith(".png") ? filename : `${filename}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
      }),
      [renderPoster],
    );

    const getPointerPercentages = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      return { xPct: Math.round(xPct * 10) / 10, yPct: Math.round(yPct * 10) / 10 };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!interactive) return;
      const pt = getPointerPercentages(e);
      if (!pt) return;

      // Pick nearest layer center
      const distances: Array<{ layer: "photo" | "name" | "message"; dist: number }> = [
        {
          layer: "photo",
          dist: Math.hypot(pt.xPct - layout.photoX, pt.yPct - layout.photoY),
        },
        {
          layer: "name",
          dist: Math.hypot(pt.xPct - layout.nameX, pt.yPct - layout.nameY),
        },
        {
          layer: "message",
          dist: Math.hypot(pt.xPct - layout.messageX, pt.yPct - layout.messageY),
        },
      ];
      distances.sort((a, b) => a.dist - b.dist);
      const nearest = distances[0].layer;
      draggingRef.current = nearest;
      onSelectLayer?.(nearest);
      e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!interactive || !draggingRef.current) return;
      const pt = getPointerPercentages(e);
      if (!pt) return;
      onMoveLayer?.(draggingRef.current, pt.xPct, pt.yPct);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!interactive) return;
      draggingRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    };

    return (
      <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${className}`}>
        {loadError && (
          <div className="p-4 text-center text-xs font-semibold text-rose-600">
            {loadError}
          </div>
        )}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block w-full h-auto ${interactive ? "cursor-move touch-none" : ""}`}
        />
      </div>
    );
  },
);

export default WishCardCanvas;
