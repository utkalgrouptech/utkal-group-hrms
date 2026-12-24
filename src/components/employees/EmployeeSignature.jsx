import { useEffect, useRef, useState } from "react";
import Badge from "../ui/Badge";
import Icon from "../ui/Icon";
import Notice from "../ui/Notice";

const WIDTH = 1200;
const HEIGHT = 480;
const MARGIN = 24;
const MIN_SIZE = 60; // smaller marks are an accidental touch, not a signature
const STATUS = { UPLOADED: "Uploaded", VERIFIED: "Verified", REJECTED: "Rejected" };

const paint = (context, strokes) => {
  context.fillStyle = "#fff";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = "#0b1f6b";
  context.lineWidth = 6;
  context.lineCap = "round";
  context.lineJoin = "round";

  strokes.forEach((points) => {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    // Curves through the middle of each step, so the line is smooth.
    points.forEach((point, index) => {
      const next = points[index + 1] || point;
      context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
    });
    context.stroke();
  });
};

// The signed part of the pad as a PNG file, or null if nothing real is drawn.
const toFile = (canvas, strokes) => {
  const points = strokes.flat();
  if (points.length === 0) return Promise.resolve(null);

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = Math.max(0, Math.min(...xs) - MARGIN);
  const top = Math.max(0, Math.min(...ys) - MARGIN);
  const width = Math.min(WIDTH, Math.max(...xs) + MARGIN) - left;
  const height = Math.min(HEIGHT, Math.max(...ys) + MARGIN) - top;
  if (Math.max(width, height) < MIN_SIZE + 2 * MARGIN) return Promise.resolve(null);

  const cropped = document.createElement("canvas");
  cropped.width = width;
  cropped.height = height;
  cropped.getContext("2d").drawImage(canvas, left, top, width, height, 0, 0, cropped.width, cropped.height);

  return new Promise((resolve) =>
    cropped.toBlob((blob) =>
      resolve(new File([blob], "employee-signature.png", { type: "image/png" }))
    )
  );
};

// The employee signs with a finger, pen, mouse or USB pen tablet. `file` is a
// new signature that is not saved yet; `document` is the one already saved, if
// any. `imageUrl` shows whichever of the two is current.
export default function EmployeeSignature({ document: saved, file, imageUrl, disabled, onChange }) {
  const [signing, setSigning] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);
  const [message, setMessage] = useState("");
  const canvas = useRef(null);
  const picker = useRef(null);
  const strokes = useRef([]);
  const drawing = useRef(null); // id of the finger or pen that is signing
  const latest = useRef(0); // so a slow picture never overwrites a newer change

  const verified = saved?.status === "VERIFIED";
  const rejected = saved?.status === "REJECTED";
  const hasSaved = Boolean(saved && !rejected);
  const showPad = signing || !(file || hasSaved);

  const startOver = () => {
    strokes.current = [];
    drawing.current = null;
    latest.current += 1;
    setStrokeCount(0);
    setMessage("");
  };

  // A newly saved signature takes the place of the pad.
  useEffect(() => {
    startOver();
    setSigning(false);
  }, [saved?._id]);

  useEffect(() => {
    if (showPad) paint(canvas.current.getContext("2d"), strokes.current);
  }, [showPad, saved?._id]);

  const update = async () => {
    paint(canvas.current.getContext("2d"), strokes.current);
    const change = (latest.current += 1);
    const count = strokes.current.length;
    const signature = await toFile(canvas.current, strokes.current);
    if (change !== latest.current) return;
    setStrokeCount(count);
    onChange(signature);
  };

  const pointAt = (event) => {
    const box = canvas.current.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * WIDTH) / box.width,
      y: ((event.clientY - box.top) * HEIGHT) / box.height,
    };
  };

  const handleDown = (event) => {
    if (disabled || drawing.current !== null || event.button !== 0) return;
    event.preventDefault();
    canvas.current.setPointerCapture(event.pointerId);
    drawing.current = event.pointerId;
    strokes.current.push([pointAt(event)]);
    setSigning(true);
    setMessage("");
  };

  const handleMove = (event) => {
    if (event.pointerId !== drawing.current) return;
    // Every position since the last frame, so fast signatures stay round.
    const steps = event.nativeEvent.getCoalescedEvents?.() || [];
    strokes.current.at(-1).push(...(steps.length ? steps : [event]).map(pointAt));
    paint(canvas.current.getContext("2d"), strokes.current);
  };

  const handleUp = (event) => {
    if (event.pointerId !== drawing.current) return;
    drawing.current = null;
    update();
  };

  const handlePick = (event) => {
    const picked = event.target.files[0];
    event.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png"].includes(picked.type)) {
      setMessage("Please choose a JPG or PNG picture of the signature.");
      return;
    }
    startOver();
    setSigning(false);
    onChange(picked);
  };

  return (
    <div className="space-y-4">
      {rejected && !file && (
        <Notice>
          The last signature was rejected{saved.remarks ? `: ${saved.remarks}` : ""}. Please sign
          again.
        </Notice>
      )}
      <Notice>{message}</Notice>

      <div className="relative w-full max-w-2xl overflow-hidden rounded-xl border-2 border-brand-600 bg-white dark:border-ink-600">
        {showPad ? (
          <>
            <canvas
              ref={canvas}
              width={WIDTH}
              height={HEIGHT}
              role="img"
              aria-label="Signature pad"
              className="block aspect-[5/2] w-full cursor-crosshair touch-none select-none"
              onPointerDown={handleDown}
              onPointerMove={handleMove}
              onPointerUp={handleUp}
              onPointerCancel={handleUp}
            />
            <div className="pointer-events-none absolute inset-x-[8%] bottom-[20%] border-b border-dashed border-ink-300" />
            {!signing && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-ink-500">
                Sign here
              </p>
            )}
          </>
        ) : (
          <div className="flex aspect-[5/2] items-center justify-center p-6">
            {imageUrl ? (
              <img src={imageUrl} alt="Employee signature" className="max-h-full max-w-full object-contain" />
            ) : (
              <p className="break-all text-center text-xs text-ink-500">{saved?.fileName}</p>
            )}
          </div>
        )}
      </div>

      <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
        {file ? (
          "Signature ready. It is saved when you save or submit the application."
        ) : showPad ? (
          strokeCount > 0 ? (
            "That mark is too small. Please ask the employee to sign in full."
          ) : (
            "Ask the employee to sign in the box with a finger, pen, mouse or USB signature pad."
          )
        ) : (
          <>
            Signature saved <Badge status={STATUS[saved.status] || saved.status} />
          </>
        )}
      </div>

      {!verified && (
        <div className="flex flex-wrap gap-3">
          {showPad ? (
            <>
              <button
                type="button"
                disabled={disabled || strokeCount === 0}
                onClick={() => {
                  strokes.current.pop();
                  update();
                }}
                className="btn-outline"
              >
                Undo
              </button>
              <button
                type="button"
                disabled={disabled || strokeCount === 0}
                onClick={() => {
                  startOver();
                  update();
                }}
                className="btn-outline"
              >
                <Icon name="refresh" /> Clear
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                startOver();
                setSigning(true);
                onChange(null);
              }}
              className="btn-outline"
            >
              <Icon name="edit" /> Sign Again
            </button>
          )}
          {signing && hasSaved && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                startOver();
                setSigning(false);
                onChange(null);
              }}
              className="btn-outline"
            >
              Keep Current Signature
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => picker.current.click()}
            className="btn-ghost"
          >
            Choose a signature file instead
          </button>
          <input
            ref={picker}
            type="file"
            accept=".jpg,.jpeg,.png"
            hidden
            aria-label="Employee signature file"
            onChange={handlePick}
          />
        </div>
      )}
    </div>
  );
}
