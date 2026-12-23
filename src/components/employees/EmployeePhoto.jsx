import { useEffect, useRef, useState } from "react";
import api from "../../api/axios";
import useCamera from "../../hooks/useCamera";
import Badge from "../ui/Badge";
import Icon from "../ui/Icon";
import Notice from "../ui/Notice";

// Same shape as the photo box in the joining kit.
const RATIO = 92 / 112;
const STATUS = { UPLOADED: "Uploaded", VERIFIED: "Verified", REJECTED: "Rejected" };

const CAMERA_ERRORS = {
  NotFoundError: "No camera found. Plug in a USB webcam and it will start by itself.",
  NotAllowedError:
    "The camera is blocked. Click the icon to the left of the page address, allow the camera, then try again.",
  NotReadableError:
    "The camera is being used by another program, such as Teams or Zoom. Close it, then try again.",
  InsecurePage: "The camera only works when this site is opened with https.",
};

// The part of the picture shown inside the frame, as a JPEG file.
const takePicture = (video) => {
  const width = Math.min(video.videoWidth, video.videoHeight * RATIO);
  const height = width / RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas
    .getContext("2d")
    .drawImage(
      video,
      (video.videoWidth - width) / 2,
      (video.videoHeight - height) / 2,
      width,
      height,
      0,
      0,
      canvas.width,
      canvas.height
    );

  return new Promise((resolve) =>
    canvas.toBlob(
      (blob) => resolve(new File([blob], "employee-photo.jpg", { type: "image/jpeg" })),
      "image/jpeg",
      0.92
    )
  );
};

// Takes the employee's photo with the computer's camera. `file` is a new photo
// that is not saved yet; `document` is the one already saved, if any.
export default function EmployeePhoto({ employeeId, document: saved, file, disabled, onChange }) {
  const [retaking, setRetaking] = useState(false);
  const [inView, setInView] = useState(false);
  const [ready, setReady] = useState(false);
  const [fileUrl, setFileUrl] = useState("");
  const [savedUrl, setSavedUrl] = useState("");
  const [message, setMessage] = useState("");
  const frame = useRef(null);
  const video = useRef(null);
  const picker = useRef(null);

  const verified = saved?.status === "VERIFIED";
  const rejected = saved?.status === "REJECTED";
  const hasPhoto = Boolean(file || (saved && !rejected));
  const showCamera = !hasPhoto || retaking;
  const { stream, cameras, error, cameraId, chooseCamera, retry } = useCamera(
    showCamera && inView
  );

  // The camera is only on while this section is on screen.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.4,
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setReady(false);
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    if (!file) return setFileUrl("");
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    setSavedUrl("");
    if (!saved || rejected) return undefined;

    let url;
    let cancelled = false;
    api
      .get(`/employees/${employeeId}/documents/${saved._id}/preview`, { responseType: "blob" })
      .then(({ data }) => {
        if (cancelled || !data.type.startsWith("image/")) return;
        url = URL.createObjectURL(data);
        setSavedUrl(url);
      })
      .catch((failure) => console.error("Photo preview error:", failure));

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [employeeId, saved?._id, rejected]);

  const acceptPhoto = (photo) => {
    setMessage("");
    setRetaking(false);
    onChange(photo);
  };

  const handlePick = (event) => {
    const picked = event.target.files[0];
    event.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png"].includes(picked.type)) {
      setMessage("Please choose a JPG or PNG photo.");
      return;
    }
    acceptPhoto(picked);
  };

  const photoUrl = fileUrl || savedUrl;

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
      <div
        ref={frame}
        className="relative mx-auto aspect-[92/112] w-60 shrink-0 overflow-hidden rounded-xl border-2 border-brand-600 bg-ink-100 dark:border-ink-600 dark:bg-ink-800 sm:mx-0"
      >
        {showCamera ? (
          <>
            <video
              ref={video}
              autoPlay
              playsInline
              muted
              aria-label="Live camera view"
              onLoadedData={() => setReady(true)}
              className={`h-full w-full object-cover ${ready ? "" : "invisible"}`}
            />
            {ready ? (
              <div className="pointer-events-none absolute left-1/2 top-[14%] h-[56%] w-[56%] -translate-x-1/2 rounded-[50%] border-2 border-dashed border-white/80" />
            ) : (
              <Icon name="camera" size={44} className="absolute inset-0 m-auto text-ink-400" />
            )}
          </>
        ) : photoUrl ? (
          <img src={photoUrl} alt="Employee" className="h-full w-full object-cover" />
        ) : (
          <p className="flex h-full items-center justify-center p-4 text-center text-xs text-ink-500 dark:text-ink-300">
            {saved?.fileName}
          </p>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-4">
        {rejected && !file && (
          <Notice>
            The last photo was rejected{saved.remarks ? `: ${saved.remarks}` : ""}. Please take a new
            one.
          </Notice>
        )}
        <Notice>{message}</Notice>

        {showCamera ? (
          <>
            {error ? (
              <Notice type="warning">
                {CAMERA_ERRORS[error] || "The camera could not be started. Please try again."}
              </Notice>
            ) : (
              <p role="status" className="text-sm text-ink-600 dark:text-ink-300">
                {ready
                  ? "Place the employee's face inside the oval, then take the photo."
                  : "Starting the camera. If the browser asks, choose Allow."}
              </p>
            )}

            {ready && cameras.length > 1 && (
              <label className="block max-w-sm">
                <span className="label">Camera</span>
                <select
                  className="input"
                  value={cameraId}
                  onChange={(event) => chooseCamera(event.target.value)}
                >
                  {cameras.map(({ deviceId, label }) => (
                    <option key={deviceId} value={deviceId}>
                      {label.replace(/ \([\da-f]{4}:[\da-f]{4}\)$/i, "")}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
            {file ? (
              "Photo ready. It is saved when you save or submit the application."
            ) : (
              <>
                Photo saved <Badge status={STATUS[saved.status] || saved.status} />
              </>
            )}
          </div>
        )}

        {!verified && (
          <div className="flex flex-wrap gap-3">
            {showCamera && !error && (
              <button
                type="button"
                disabled={disabled || !ready}
                onClick={async () => acceptPhoto(await takePicture(video.current))}
                className="btn-primary"
              >
                <Icon name="camera" /> Take Photo
              </button>
            )}
            {showCamera && error && error !== "InsecurePage" && (
              <button type="button" onClick={retry} className="btn-primary">
                <Icon name="refresh" /> Try Again
              </button>
            )}
            {!showCamera && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setRetaking(true)}
                className="btn-outline"
              >
                <Icon name="camera" /> Retake Photo
              </button>
            )}
            {retaking && (
              <button type="button" onClick={() => setRetaking(false)} className="btn-outline">
                Keep Current Photo
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => picker.current.click()}
              className="btn-ghost"
            >
              Choose a photo file instead
            </button>
            <input
              ref={picker}
              type="file"
              accept=".jpg,.jpeg,.png"
              hidden
              aria-label="Employee photo file"
              onChange={handlePick}
            />
          </div>
        )}
      </div>
    </div>
  );
}
