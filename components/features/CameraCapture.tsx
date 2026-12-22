'use client';
import * as React from 'react';
import { Camera, RefreshCw, X, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CameraCaptureProps {
  workplaceName: string;
  memberName: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  onCapture: (blob: Blob, previewUrl: string) => void;
  onCancel: () => void;
}

export function CameraCapture({
  workplaceName,
  memberName,
  lat,
  lng,
  accuracyM,
  onCapture,
  onCancel,
}: CameraCaptureProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const [facing, setFacing] = React.useState<'user' | 'environment'>('user');
  const [preview, setPreview] = React.useState<{ url: string; blob: Blob } | null>(null);
  const [cameraError, setCameraError] = React.useState<string | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  React.useEffect(() => {
    let active = true;
    setCameraError(null);

    async function start() {
      stopStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('In-app camera is not available in this browser.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError(
          'Camera permission denied. Enable camera access in browser/site settings to continue.',
        );
      }
    }

    void start();
    return () => {
      active = false;
      stopStream();
    };
  }, [facing]);

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const w = Math.min(1280, video.videoWidth || 720);
    const h = Math.round((w / (video.videoWidth || 720)) * (video.videoHeight || 960));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, w, h);

    // Burn-in self-describing watermark
    ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
    ctx.fillRect(0, h - 84, w, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${workplaceName} · ${memberName}`, 16, h - 50);
    ctx.font = '16px monospace';
    const stamp = new Date().toLocaleString('en-GB');
    const coords =
      lat !== undefined && lng !== undefined
        ? `${lat.toFixed(5)}, ${lng.toFixed(5)} (±${Math.round(accuracyM ?? 0)}m)`
        : 'GPS unavailable';
    ctx.fillText(`${stamp} · ${coords}`, 16, h - 22);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setPreview({ url, blob });
      },
      'image/webp',
      0.82,
    );
  };

  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-[480px] flex-col bg-black text-white">
      <div className="flex items-center justify-between px-4 py-4 safe-top">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onCancel();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
          aria-label="Close camera"
        >
          <X className="h-5 w-5" />
        </button>
        <span className="text-sm font-bold">Photo Check-in (Live Camera Only)</span>
        <button
          type="button"
          onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
          aria-label="Switch camera"
        >
          <RefreshCw className="h-5 w-5" />
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden flex items-center justify-center">
        {cameraError ? (
          <div className="px-6 text-center space-y-3">
            <Camera className="mx-auto h-12 w-12 text-white/50" />
            <p className="text-sm text-white/80">{cameraError}</p>
          </div>
        ) : preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.url} alt="Captured check-in" className="h-full w-full object-cover" />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="h-full w-full object-cover"
          />
        )}
      </div>

      <div className="flex items-center justify-center gap-4 px-6 py-6 safe-bottom bg-black/80">
        {preview ? (
          <>
            <Button
              variant="outline"
              className="flex-1 border-white/30 bg-transparent text-white hover:bg-white/10"
              onClick={() => setPreview(null)}
            >
              Retake
            </Button>
            <Button
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                stopStream();
                onCapture(preview.blob, preview.url);
              }}
            >
              <Check className="h-4 w-4" />
              Use Photo
            </Button>
          </>
        ) : (
          <button
            type="button"
            disabled={Boolean(cameraError)}
            onClick={takePhoto}
            className="flex h-18 w-18 items-center justify-center rounded-full border-4 border-white bg-white/20 active:scale-95 disabled:opacity-40"
            aria-label="Take photo"
          >
            <div className="h-14 w-14 rounded-full bg-white" />
          </button>
        )}
      </div>
    </div>
  );
}
