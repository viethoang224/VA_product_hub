'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Video,
  MonitorSmartphone,
  X,
  Aperture,
  Square,
  RotateCcw,
  CheckCircle2,
  Upload,
  AlertCircle,
  BellRing,
  ClipboardPaste,
  Trash2,
} from 'lucide-react';
import type { MediaAsset, MediaCategory, MediaFolder, MediaSource } from '@/lib/types';

export type CaptureModalMode = 'camera_photo' | 'camera_video' | 'screenshot';

interface MediaCaptureModalProps {
  open: boolean;
  initialMode: CaptureModalMode;
  products: { id: string; sku: string; name: string }[];
  onClose: () => void;
  onSaveToMedia: (asset: Omit<MediaAsset, 'id' | 'uploadedAt'>) => void;
}

interface CapturedDraft {
  mediaType: 'image' | 'video';
  source: MediaSource;
  image: string;
  videoUrl?: string;
  durationLabel?: string;
  filename: string;
  formatLabel: string;
  sizeLabel: string;
  folder: MediaFolder;
  category: MediaCategory;
  tags: string;
}

const CATEGORY_LABELS: Record<MediaCategory, string> = {
  actual: 'Ảnh / Video thực tế',
  reference: 'Ảnh tham chiếu',
  commercial: 'Thương mại',
  concept_3d: 'Concept & 3D',
};

function buildStamp() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
    d.getMinutes()
  )}${pad(d.getSeconds())}`;
}

function formatSeconds(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function compressCanvas(video: HTMLVideoElement, maxEdge = 1280, quality = 0.86): string {
  let width = video.videoWidth || 1280;
  let height = video.videoHeight || 720;
  if (width > maxEdge || height > maxEdge) {
    const ratio = Math.min(maxEdge / width, maxEdge / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

function compressImageFile(file: File, maxEdge = 1280, quality = 0.86): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        resolve('');
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        let { naturalWidth: w, naturalHeight: h } = img;
        if (!w || !h || (w <= maxEdge && h <= maxEdge)) {
          resolve(raw);
          return;
        }
        const ratio = Math.min(maxEdge / w, maxEdge / h);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(raw);
        }
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export function MediaCaptureModal(props: MediaCaptureModalProps) {
  return (
    <AnimatePresence>
      {props.open && (
        <MediaCaptureModalBody key={props.initialMode} {...props} />
      )}
    </AnimatePresence>
  );
}

function MediaCaptureModalBody({
  initialMode,
  products,
  onClose,
  onSaveToMedia,
}: MediaCaptureModalProps) {
  const [mode, setMode] = useState<CaptureModalMode>(initialMode);
  const [draft, setDraft] = useState<CapturedDraft | null>(null);
  const [linkedProductId, setLinkedProductId] = useState<string>(products[0]?.id || '');
  const [cameraActive, setCameraActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [capturingScreen, setCapturingScreen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef<number>(0);
  const fallbackImageInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackVideoInputRef = useRef<HTMLInputElement | null>(null);

  const stopStreams = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setRecording(false);
    setRecordSeconds(0);
    recordSecondsRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  // Auto-open camera when in camera modes without a captured draft
  useEffect(() => {
    if (draft || (mode !== 'camera_photo' && mode !== 'camera_video')) {
      return;
    }

    let cancelled = false;
    const withAudio = mode === 'camera_video';

    const acquireCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setErrorMsg(
            'Trình duyệt không hỗ trợ mở camera trực tiếp. Bạn có thể chọn/chụp nhanh tệp từ thiết bị bên dưới.'
          );
        }
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: withAudio,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        streamRef.current = stream;
        setErrorMsg(null);
        setCameraActive(true);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'Không thể truy cập camera (chưa cấp quyền hoặc không tìm thấy thiết bị). Bạn có thể dùng nút chụp/tải tệp từ máy bên dưới.'
          );
        }
      }
    };

    void acquireCamera();

    return () => {
      cancelled = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      recorderRef.current = null;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [mode, draft]);

  // Listen to Ctrl+V / Cmd+V paste in Screenshot mode
  useEffect(() => {
    if (mode !== 'screenshot' || draft) return;
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const dataUrl = await compressImageFile(file);
            if (dataUrl) {
              const sizeKb = Math.max(120, Math.round((dataUrl.length * 0.75) / 1024));
              setDraft({
                mediaType: 'image',
                source: 'screenshot',
                image: dataUrl,
                filename: `screenshot-${buildStamp()}.jpg`,
                formatLabel: 'JPG',
                sizeLabel: sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`,
                folder: 'capture/screenshot/',
                category: 'reference',
                tags: 'chup-man-hinh, nhanh, tham-khao',
              });
            }
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [mode, draft]);

  const handleSnapCameraPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const dataUrl = compressCanvas(video);
    if (!dataUrl) return;
    const sizeKb = Math.max(100, Math.round((dataUrl.length * 0.75) / 1024));
    stopStreams();
    setDraft({
      mediaType: 'image',
      source: 'camera',
      image: dataUrl,
      filename: `camera-${buildStamp()}.jpg`,
      formatLabel: 'JPG',
      sizeLabel: sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`,
      folder: 'capture/camera/',
      category: 'actual',
      tags: 'camera, showroom, anh-thuc-te',
    });
  };

  const handleStartVideoRecording = () => {
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Trình duyệt không hỗ trợ ghi hình trực tiếp. Hãy chọn tệp video từ máy.');
      return;
    }
    setErrorMsg(null);
    chunksRef.current = [];
    const posterPreview = videoRef.current ? compressCanvas(videoRef.current, 960, 0.82) : '';

    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
        const duration = formatSeconds(Math.max(1, recordSecondsRef.current));
        const sizeMb = Math.max(0.1, blob.size / (1024 * 1024)).toFixed(2);
        const videoObjectUrl = URL.createObjectURL(blob);
        stopStreams();
        setDraft({
          mediaType: 'video',
          source: 'camera',
          image: posterPreview,
          videoUrl: videoObjectUrl,
          durationLabel: duration,
          filename: `video-mau-${buildStamp()}.webm`,
          formatLabel: 'WEBM',
          sizeLabel: `${sizeMb} MB`,
          folder: 'capture/camera/',
          category: 'actual',
          tags: 'video-mau, camera, showroom',
        });
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      recordSecondsRef.current = 0;
      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      setErrorMsg('Không thể khởi tạo trình quay video. Bạn có thể chọn video có sẵn từ thiết bị.');
    }
  };

  const handleStopVideoRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleQuickScreenshot = async () => {
    setErrorMsg(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg(
        'Trình duyệt không hỗ trợ chụp màn hình trực tiếp. Hãy nhấn Ctrl+V (Cmd+V) để dán ảnh vừa chụp hoặc chọn tệp từ máy.'
      );
      return;
    }

    setCapturingScreen(true);
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const hiddenVideo = document.createElement('video');
      hiddenVideo.srcObject = displayStream;
      hiddenVideo.muted = true;
      await hiddenVideo.play();
      await new Promise((r) => window.setTimeout(r, 180));

      const dataUrl = compressCanvas(hiddenVideo, 1440, 0.88);
      displayStream.getTracks().forEach((t) => t.stop());
      hiddenVideo.srcObject = null;

      if (dataUrl) {
        const sizeKb = Math.max(120, Math.round((dataUrl.length * 0.75) / 1024));
        setDraft({
          mediaType: 'image',
          source: 'screenshot',
          image: dataUrl,
          filename: `screenshot-${buildStamp()}.jpg`,
          formatLabel: 'JPG',
          sizeLabel: sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`,
          folder: 'capture/screenshot/',
          category: 'reference',
          tags: 'chup-man-hinh, nhanh, tham-khao',
        });
      }
    } catch {
      setErrorMsg(
        'Không thể chụp màn hình tự động (bạn đã hủy hoặc môi trường giới hạn quyền). Bạn có thể dán ảnh chụp màn hình bằng Ctrl+V hoặc tải tệp ảnh ngay bên dưới.'
      );
    } finally {
      setCapturingScreen(false);
    }
  };

  const handleFallbackImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await compressImageFile(file);
    if (!dataUrl) return;
    const isScreenshotMode = mode === 'screenshot';
    const sizeKb = Math.max(100, Math.round((dataUrl.length * 0.75) / 1024));
    stopStreams();
    setDraft({
      mediaType: 'image',
      source: isScreenshotMode ? 'screenshot' : 'camera',
      image: dataUrl,
      filename: file.name || `${isScreenshotMode ? 'screenshot' : 'camera'}-${buildStamp()}.jpg`,
      formatLabel: file.name.split('.').pop()?.toUpperCase().slice(0, 4) || 'JPG',
      sizeLabel: sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`,
      folder: isScreenshotMode ? 'capture/screenshot/' : 'capture/camera/',
      category: isScreenshotMode ? 'reference' : 'actual',
      tags: isScreenshotMode ? 'chup-man-hinh, nhanh' : 'camera, anh-thuc-te',
    });
  };

  const handleFallbackVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const sizeMb = Math.max(0.1, file.size / (1024 * 1024)).toFixed(2);
    stopStreams();
    setDraft({
      mediaType: 'video',
      source: 'camera',
      image: '',
      videoUrl: objectUrl,
      durationLabel: 'Video mẫu',
      filename: file.name || `video-mau-${buildStamp()}.mp4`,
      formatLabel: file.name.split('.').pop()?.toUpperCase().slice(0, 4) || 'MP4',
      sizeLabel: `${sizeMb} MB`,
      folder: 'capture/camera/',
      category: 'actual',
      tags: 'video-mau, camera, showroom',
    });
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const prod = products.find((p) => p.id === linkedProductId);
    onSaveToMedia({
      filename: draft.filename.trim() || `media-${buildStamp()}.jpg`,
      formatLabel: draft.formatLabel,
      formatTone: draft.mediaType === 'video' ? 'indigo' : draft.source === 'screenshot' ? 'navy' : 'penn',
      sizeLabel: draft.sizeLabel,
      mediaType: draft.mediaType,
      videoUrl: draft.videoUrl,
      durationLabel: draft.durationLabel,
      source: draft.source,
      approvalStatus: 'pending',
      syncedToProduct: false,
      category: draft.category,
      categoryLabel:
        draft.mediaType === 'video' && draft.category === 'actual'
          ? 'Video thực tế'
          : CATEGORY_LABELS[draft.category],
      folder: draft.folder,
      image: draft.image,
      linkedSku: prod?.sku,
      linkedProductName: prod?.name,
      syncedProductId: prod?.id,
      tags: draft.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    stopStreams();
    setDraft(null);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      onClick={() => {
        stopStreams();
        onClose();
      }}
      className="fixed inset-0 z-50 bg-sidebar/60 flex items-center justify-center p-4"
    >
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-surface rounded-lg border border-outline-variant shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-[17px] text-on-surface">
                  {draft ? 'Thông báo lưu vào phần mềm' : 'Ghi nhận Media trực tiếp'}
                </h2>
                <p className="text-[12px] text-on-surface-variant">
                  {draft
                    ? 'Kiểm tra lại ảnh/video vừa ghi nhận, phân loại và lưu vào kho Media Management để chờ duyệt mẫu.'
                    : 'Chụp ảnh Camera, quay Video mẫu hoặc chụp màn hình nhanh lưu thẳng vào Media Management.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopStreams();
                  onClose();
                }}
                aria-label="Đóng"
                className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hidden fallback inputs */}
            <input
              ref={fallbackImageInputRef}
              type="file"
              accept="image/*"
              capture={mode === 'camera_photo' ? 'environment' : undefined}
              className="hidden"
              onChange={handleFallbackImageFile}
            />
            <input
              ref={fallbackVideoInputRef}
              type="file"
              accept="video/*"
              capture="environment"
              className="hidden"
              onChange={handleFallbackVideoFile}
            />

            <div className="p-5 overflow-y-auto space-y-4">
              {!draft ? (
                <>
                  {/* Mode Selector Tabs */}
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-md bg-surface-container-low border border-outline-variant">
                    {[
                      { id: 'camera_photo' as const, label: 'Chụp ảnh Camera', icon: Camera },
                      { id: 'camera_video' as const, label: 'Quay Video mẫu', icon: Video },
                      { id: 'screenshot' as const, label: 'Chụp màn hình nhanh', icon: MonitorSmartphone },
                    ].map((t) => {
                      const Icon = t.icon;
                      const active = mode === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            stopStreams();
                            setErrorMsg(null);
                            setMode(t.id);
                          }}
                          className={`h-9 px-2.5 rounded flex items-center justify-center gap-1.5 text-[12px] font-semibold transition-colors ${
                            active
                              ? 'bg-primary text-on-primary'
                              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{t.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[12px] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* Mode 1 & 2: Live Camera Photo / Video */}
                  {(mode === 'camera_photo' || mode === 'camera_video') && (
                    <div className="space-y-3">
                      <div className="relative aspect-video rounded-md overflow-hidden bg-neutral-950 border border-outline-variant flex items-center justify-center">
                        {cameraActive ? (
                          <>
                            <video
                              ref={videoRef}
                              autoPlay
                              playsInline
                              muted
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-sm bg-black/70 text-white text-[12px] font-medium">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  recording ? 'bg-red-500 animate-pulse' : 'bg-emerald-400'
                                }`}
                              />
                              {recording ? (
                                <span className="font-mono tabular-nums text-red-300">
                                  REC {formatSeconds(recordSeconds)}
                                </span>
                              ) : (
                                <span>
                                  {mode === 'camera_video'
                                    ? 'Sẵn sàng quay video mẫu'
                                    : 'Camera sẵn sàng chụp'}
                                </span>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="text-center p-6 text-white/75 space-y-2">
                            {mode === 'camera_video' ? (
                              <Video className="w-8 h-8 mx-auto opacity-70" />
                            ) : (
                              <Camera className="w-8 h-8 mx-auto opacity-70" />
                            )}
                            <div className="text-[13px]">
                              Đang chờ kết nối Camera hoặc chọn tệp trực tiếp từ thiết bị
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            mode === 'camera_video'
                              ? fallbackVideoInputRef.current?.click()
                              : fallbackImageInputRef.current?.click()
                          }
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:bg-surface-container"
                        >
                          <Upload className="w-4 h-4 text-primary" />
                          {mode === 'camera_video'
                            ? 'Tải / Quay video từ thiết bị'
                            : 'Chọn / Chụp từ thiết bị'}
                        </button>

                        {cameraActive && mode === 'camera_photo' && (
                          <button
                            type="button"
                            onClick={handleSnapCameraPhoto}
                            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                          >
                            <Aperture className="w-4 h-4" />
                            Chụp ảnh ngay
                          </button>
                        )}

                        {cameraActive && mode === 'camera_video' && !recording && (
                          <button
                            type="button"
                            onClick={handleStartVideoRecording}
                            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700"
                          >
                            <Video className="w-4 h-4" />
                            Bắt đầu quay Video
                          </button>
                        )}

                        {cameraActive && mode === 'camera_video' && recording && (
                          <button
                            type="button"
                            onClick={handleStopVideoRecording}
                            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md bg-neutral-900 text-white text-[13px] font-semibold hover:bg-neutral-800"
                          >
                            <Square className="w-3.5 h-3.5 fill-current text-red-400" />
                            Dừng &amp; Lưu Video ({formatSeconds(recordSeconds)})
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Mode 3: Quick Screenshot */}
                  {mode === 'screenshot' && (
                    <div className="border-2 border-dashed border-outline rounded-md bg-surface-container-low/60 p-8 text-center space-y-4">
                      <div className="w-12 h-12 mx-auto rounded-md bg-primary-container text-primary flex items-center justify-center">
                        <MonitorSmartphone className="w-6 h-6" />
                      </div>
                      <div className="space-y-1 max-w-md mx-auto">
                        <h3 className="font-display font-bold text-[15px] text-on-surface">
                          Chụp ảnh màn hình nhanh lưu vào Media Management
                        </h3>
                        <p className="text-[12px] text-on-surface-variant">
                          Chụp ngay cửa sổ catalogue, Zalo khách gửi hoặc bảng thiết kế — sau khi chụp sẽ hiện thông báo xác nhận lưu vào phần mềm.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={capturingScreen}
                          onClick={handleQuickScreenshot}
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary disabled:opacity-60"
                        >
                          <MonitorSmartphone className="w-4 h-4" />
                          {capturingScreen ? 'Đang chụp màn hình...' : 'Chụp màn hình ngay'}
                        </button>
                        <button
                          type="button"
                          onClick={() => fallbackImageInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container"
                        >
                          <Upload className="w-4 h-4" />
                          Chọn ảnh chụp màn hình
                        </button>
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-on-surface-variant bg-surface px-3 py-1.5 rounded border border-outline-variant">
                        <ClipboardPaste className="w-3.5 h-3.5 text-primary" />
                        Mẹo nhanh: Nhấn <span className="font-mono font-semibold">Ctrl+V</span> /{' '}
                        <span className="font-mono font-semibold">Cmd+V</span> ngay tại đây để dán ảnh vừa chụp màn hình.
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* Step 2: Save Notification & Classification Form */
                <form onSubmit={handleConfirmSave} className="space-y-4">
                  {/* Save Notification Callout */}
                  <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
                    <BellRing className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="text-[12px] text-emerald-900">
                      <div className="font-semibold">
                        Thông báo: Đã ghi nhận {draft.mediaType === 'video' ? 'video mẫu' : 'hình ảnh'} mới!
                      </div>
                      <p className="text-emerald-800/90 mt-0.5">
                        Nhấn <strong>Lưu vào Media Management</strong> để lưu trữ vào thư mục{' '}
                        <span className="font-mono font-semibold">{draft.folder}</span> và đưa vào hàng chờ duyệt mẫu.
                      </p>
                    </div>
                  </div>

                  {/* Preview */}
                  <div className="rounded-md overflow-hidden border border-outline-variant bg-neutral-950 max-h-64 flex items-center justify-center">
                    {draft.mediaType === 'video' && draft.videoUrl ? (
                      <video
                        src={draft.videoUrl}
                        poster={draft.image || undefined}
                        controls
                        className="max-h-64 w-full object-contain"
                      />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={draft.image}
                        alt={draft.filename}
                        className="max-h-64 w-auto object-contain"
                      />
                    )}
                  </div>

                  {/* Classification Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                        Tên tệp lưu trữ
                      </span>
                      <input
                        required
                        value={draft.filename}
                        onChange={(e) => setDraft({ ...draft, filename: e.target.value })}
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[12px] focus:outline-none focus:border-primary"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                        Phân loại Media
                      </span>
                      <select
                        value={draft.category}
                        onChange={(e) =>
                          setDraft({ ...draft, category: e.target.value as MediaCategory })
                        }
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                      >
                        <option value="actual">Ảnh / Video thực tế</option>
                        <option value="reference">Ảnh tham chiếu</option>
                        <option value="commercial">Thương mại</option>
                        <option value="concept_3d">Concept &amp; 3D</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                        Thư mục lưu trữ
                      </span>
                      <select
                        value={draft.folder}
                        onChange={(e) =>
                          setDraft({ ...draft, folder: e.target.value as MediaFolder })
                        }
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface font-mono text-[12px] focus:outline-none focus:border-primary"
                      >
                        <option value="capture/camera/">capture/camera/</option>
                        <option value="capture/screenshot/">capture/screenshot/</option>
                        <option value="products/">products/</option>
                        <option value="capture/internet/">capture/internet/</option>
                        <option value="projects/dalat/">projects/dalat/</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                        Gắn sẵn sản phẩm (tùy chọn)
                      </span>
                      <select
                        value={linkedProductId}
                        onChange={(e) => setLinkedProductId(e.target.value)}
                        className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                      >
                        <option value="">-- Chọn sau khi duyệt --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                      Nhãn phân loại (phẩy phân cách)
                    </span>
                    <input
                      value={draft.tags}
                      onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                      className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px] focus:outline-none focus:border-primary"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (draft.videoUrl?.startsWith('blob:')) {
                            URL.revokeObjectURL(draft.videoUrl);
                          }
                          setDraft(null);
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium hover:bg-surface-container"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Chụp / Quay lại
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (draft.videoUrl?.startsWith('blob:')) {
                            URL.revokeObjectURL(draft.videoUrl);
                          }
                          stopStreams();
                          setDraft(null);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-red-300 bg-surface text-red-700 text-[13px] font-medium hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {draft.mediaType === 'video' ? 'Xóa video này' : 'Xóa ảnh này'}
                      </button>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md bg-emerald-700 text-white text-[13px] font-semibold hover:bg-emerald-800 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Lưu vào Media Management
                    </button>
                  </div>
                </form>
              )}
            </div>
        </motion.div>
      </motion.div>
  );
}
