import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw, X } from 'lucide-react';
import type { PhotoSlotMeta } from '../types';

export interface CameraCaptureModalProps {
  slot: PhotoSlotMeta;
  onCapture: (file: File) => Promise<void> | void;
  onPickFileInstead: (file: File) => Promise<void> | void;
  onClose: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  slot,
  onCapture,
  onPickFileInstead,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [errorText, setErrorText] = useState('');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [capturing, setCapturing] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (preferredDeviceId?: string) => {
      stopStream();
      setStatus('starting');
      setErrorText('');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setStatus('error');
        setErrorText(
          'This browser does not support live webcam capture. You can pick a photo file from your computer below.'
        );
        return;
      }

      const attempts: MediaStreamConstraints[] = preferredDeviceId
        ? [
            {
              video: {
                deviceId: { exact: preferredDeviceId },
                width: { ideal: 1280 },
                height: { ideal: 960 },
              },
              audio: false,
            },
            { video: { deviceId: preferredDeviceId }, audio: false },
          ]
        : [
            {
              video: {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 960 },
              },
              audio: false,
            },
            { video: true, audio: false },
          ];

      let stream: MediaStream | null = null;
      let lastErr: unknown = null;

      for (const constraints of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
          // Don't retry if user explicitly denied permission
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            break;
          }
        }
      }

      if (!stream) {
        const name = lastErr instanceof Error ? lastErr.name : '';
        setStatus('error');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorText(
            'Camera access is blocked in your browser. Click the lock/camera icon in your address bar to allow camera access, or pick a photo file below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorText(
            'No webcam was detected on this computer. You can pick a photo from your files below, or snap photos from your iPhone.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setErrorText(
            'Your webcam looks busy in another app (like Zoom or Camera). Close the other app and tap Try Again, or choose a file below.'
          );
        } else {
          setErrorText(
            'Could not open your webcam right now. Try again or choose a photo file from your computer below.'
          );
        }
        return;
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const currentId = track?.getSettings?.().deviceId || '';
      if (currentId) setActiveDeviceId(currentId);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Some browsers auto-play once metadata loads
        }
      }

      setStatus('ready');

      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
        setCameras(videoInputs);
      } catch {
        // Optional camera switcher only
      }
    },
    [stopStream]
  );

  useEffect(() => {
    void startCamera();
    return () => {
      stopStream();
    };
  }, [startCamera, stopStream]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopStream();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, stopStream]);

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const currentIdx = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    const nextCamera = cameras[(currentIdx + 1) % cameras.length];
    if (nextCamera?.deviceId) {
      void startCamera(nextCamera.deviceId);
    }
  };

  const handleTakePhoto = async () => {
    const video = videoRef.current;
    if (!video || capturing) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;

    setCapturing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not capture frame from webcam.');
      }
      ctx.drawImage(video, 0, 0, w, h);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      canvas.width = 0;
      canvas.height = 0;

      if (!blob) {
        throw new Error('Could not save webcam snapshot.');
      }

      const file = new File([blob], `slot_${slot.number}_${Date.now()}.jpg`, {
        type: 'image/jpeg',
      });
      stopStream();
      await onCapture(file);
    } catch {
      setErrorText('Could not capture that frame. Please tap Take Photo again.');
      setCapturing(false);
    }
  };

  const handleFallbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopStream();
    await onPickFileInstead(file);
  };

  const handleCloseClick = () => {
    stopStream();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseClick();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-stone-200 px-4 py-3">
          <div>
            <h3 id="camera-modal-title" className="text-sm font-bold text-stone-950">
              Camera · Slot {slot.number} ({slot.role})
            </h3>
            <p className="text-[11px] text-stone-500">{slot.tip}</p>
          </div>
          <button
            type="button"
            onClick={handleCloseClick}
            aria-label="Close camera"
            className="rounded-xl border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera viewport */}
        <div className="relative aspect-[4/3] w-full bg-stone-950 flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${status === 'ready' ? 'block' : 'hidden'}`}
          />

          {status === 'starting' && (
            <div className="px-6 text-center space-y-2 text-stone-200">
              <Camera className="mx-auto h-8 w-8 animate-pulse text-emerald-400" />
              <div className="text-xs font-semibold">Starting your camera...</div>
              <div className="text-[11px] text-stone-400">
                If your browser asks for camera permission, click Allow.
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="px-6 text-center space-y-3 text-stone-100 max-w-sm">
              <Camera className="mx-auto h-8 w-8 text-amber-400" />
              <p className="text-xs leading-relaxed text-stone-200">{errorText}</p>
              <button
                type="button"
                onClick={() => void startCamera(activeDeviceId || undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try Camera Again</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-4 py-3">
          <div className="flex items-center gap-2">
            {cameras.length > 1 && status === 'ready' && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Switch Camera</span>
              </button>
            )}
            <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Choose File Instead</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleFallbackFile(e)}
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloseClick}
              className="min-h-[38px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={status !== 'ready' || capturing}
              onClick={() => void handleTakePhoto()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-45"
            >
              <Camera className="h-4 w-4" />
              <span>{capturing ? 'Saving...' : 'Take Photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
