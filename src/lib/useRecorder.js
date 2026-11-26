import { useCallback, useEffect, useRef, useState } from "react";

// Voice recording. The server converts whatever it gets to MP3, so the
// browser's best format is fine: m4a on Safari, webm/ogg elsewhere. (The old
// instructions screen only allowed m4a and refused to record in Chrome.)
const TYPES = [
  ["audio/mp4", "m4a"],
  ["audio/webm;codecs=opus", "webm"],
  ["audio/webm", "webm"],
  ["audio/ogg;codecs=opus", "ogg"],
  ["audio/ogg", "ogg"],
];

const pickType = () => {
  if (typeof MediaRecorder === "undefined") return null;
  return TYPES.find(([t]) => MediaRecorder.isTypeSupported?.(t)) || null;
};

export function useRecorder() {
  const [state, setState] = useState("idle"); // idle | recording | paused | done
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  const rec = useRef(null);
  const chunks = useRef([]);
  const stream = useRef(null);
  const timer = useRef(null);
  const cancelled = useRef(false);
  const type = useRef(null);

  const supported = !!pickType() && !!navigator.mediaDevices?.getUserMedia;

  const stopTracks = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    clearInterval(timer.current);
  };

  const reset = useCallback(() => {
    if (url) URL.revokeObjectURL(url);
    setBlob(null);
    setUrl(null);
    setSeconds(0);
    setState("idle");
  }, [url]);

  const start = useCallback(async () => {
    setError(null);
    const picked = pickType();
    if (!picked) {
      setError("This browser can't record audio.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      setError(e?.name === "NotAllowedError" ? "Microphone access was blocked." : e?.name === "NotFoundError" ? "No microphone found." : "Couldn't start the microphone.");
      return;
    }
    type.current = picked;
    chunks.current = [];
    cancelled.current = false;
    const r = new MediaRecorder(stream.current, { mimeType: picked[0] });
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      stopTracks();
      // A cancel must not bring the recording back when stop() lands later.
      if (cancelled.current) return;
      const b = new Blob(chunks.current, { type: picked[0] });
      setBlob(b);
      setUrl(URL.createObjectURL(b));
      setState("done");
    };
    rec.current = r;
    r.start(200);
    setSeconds(0);
    setState("recording");
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }, []);

  const stop = useCallback(() => rec.current?.state !== "inactive" && rec.current?.stop(), []);

  const pause = useCallback(() => {
    if (rec.current?.state === "recording") {
      rec.current.pause();
      clearInterval(timer.current);
      setState("paused");
    }
  }, []);

  const resume = useCallback(() => {
    if (rec.current?.state === "paused") {
      rec.current.resume();
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      setState("recording");
    }
  }, []);

  const cancel = useCallback(() => {
    cancelled.current = true;
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
    stopTracks();
    reset();
  }, [reset]);

  // The finished recording as a file ready to upload.
  const toFile = useCallback(
    () => (blob ? new File([blob], `recording_${Date.now()}.${type.current?.[1] || "webm"}`, { type: blob.type }) : null),
    [blob]
  );

  useEffect(
    () => () => {
      cancelled.current = true;
      if (rec.current && rec.current.state !== "inactive") rec.current.stop();
      stopTracks();
    },
    []
  );

  return { supported, state, seconds, blob, url, error, start, stop, pause, resume, cancel, reset, toFile };
}

export const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
