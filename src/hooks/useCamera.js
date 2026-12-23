import { useEffect, useRef, useState } from "react";

const CAMERA_KEY = "utkal_camera";

const stop = (stream) => stream.getTracks().forEach((track) => track.stop());

const listCameras = async () =>
  (await navigator.mediaDevices.enumerateDevices()).filter(
    (device) => device.kind === "videoinput"
  );

// Opens a camera while `active` and closes it afterwards. A camera that is
// plugged in takes over by itself; if it is unplugged, another one is used.
// The browser only offers cameras on https or localhost.
export default function useCamera(active) {
  const [stream, setStream] = useState(null);
  const [cameras, setCameras] = useState([]);
  const [error, setError] = useState("");
  const [cameraId, setCameraId] = useState(localStorage.getItem(CAMERA_KEY) || "");
  const [attempt, setAttempt] = useState(0);
  const live = useRef(false);
  const known = useRef([]);

  const chooseCamera = (id) => {
    localStorage.setItem(CAMERA_KEY, id);
    setCameraId(id);
  };
  const retry = () => setAttempt((count) => count + 1);

  const refreshCameras = async () => {
    const found = await listCameras();
    const added = found.find(({ deviceId }) => !known.current.includes(deviceId));
    known.current = found.map(({ deviceId }) => deviceId);
    setCameras(found);
    return added;
  };

  useEffect(() => {
    const devices = navigator.mediaDevices;
    if (!devices) return undefined;

    const handleChange = async () => {
      const added = await refreshCameras();
      // Camera names and ids stay hidden until the browser has allowed access.
      if (added?.deviceId) chooseCamera(added.deviceId);
      if (added || !live.current) retry();
    };

    refreshCameras();
    devices.addEventListener("devicechange", handleChange);
    return () => devices.removeEventListener("devicechange", handleChange);
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    if (!navigator.mediaDevices) {
      setError("InsecurePage");
      return undefined;
    }

    let cancelled = false;
    let opened;

    const open = async () => {
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 960 },
            ...(cameraId && { deviceId: { ideal: cameraId } }),
          },
        });
        if (cancelled) {
          stop(next);
          return;
        }
        opened = next;
        live.current = true;
        // Fires when the camera is unplugged, not when it is closed here.
        next.getVideoTracks()[0].onended = () => {
          live.current = false;
          retry();
        };
        setError("");
        setStream(next);
        await refreshCameras();
      } catch (failure) {
        if (!cancelled) setError(failure.name);
      }
    };
    open();

    return () => {
      cancelled = true;
      live.current = false;
      if (opened) stop(opened);
      setStream(null);
    };
  }, [active, cameraId, attempt]);

  return {
    stream,
    cameras,
    error,
    cameraId: stream?.getVideoTracks()[0].getSettings().deviceId || cameraId,
    chooseCamera,
    retry,
  };
}
