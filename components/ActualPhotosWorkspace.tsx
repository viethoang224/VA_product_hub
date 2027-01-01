'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Star,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  Aperture,
  Loader2,
  ImagePlus,
  Video,
  Play,
  ArrowUpRight,
  Clock,
  XCircle,
} from 'lucide-react';
import { FallbackImage } from './FallbackImage';
import { MediaApprovalStatusText, PhotoReviewStatusText } from './StatusBadge';
import type { MediaAsset, Product, VerificationStatus } from '@/lib/types';

interface ActualPhotosWorkspaceProps {
  productName: string;
  photos: string[];
  syncedVideos?: NonNullable<Product['actualVideos']>;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  linkedMedia?: MediaAsset[];
  onChangePhotos: (
    nextPhotos: string[],
    toastMessage?: string,
    meta?: { source?: 'camera' | 'upload' | 'manage'; addedPhotos?: string[] }
  ) => void;
}

const MAX_EDGE = 1024;
const JPEG_QUALITY = 0.85;

function compressFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Dữ liệu ảnh trống'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > MAX_EDGE || height > MAX_EDGE) {
            const ratio = Math.min(MAX_EDGE / width, MAX_EDGE / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ActualPhotosWorkspace({
  productName,
  photos,
  syncedVideos = [],
  verificationStatus,
  verificationNote,
  verifiedBy,
  verifiedAt,
  linkedMedia = [],
  onChangePhotos,
}: ActualPhotosWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCaptureRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photosRef = useRef<string[]>(photos);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [sessionCaptures, setSessionCaptures] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
  }, []);

  // Ensure camera stream always stops on unmount / tab switch
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Bind active MediaStream once the <video> element mounts
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      const video = videoRef.current;
      video.srcObject = streamRef.current;
      video.play().catch(() => {
        // autoplay handled by playsInline + muted attributes
      });
    }
  }, [cameraOpen]);

  // Lightbox keyboard navigation
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight' && photosRef.current.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % photosRef.current.length
        );
      } else if (e.key === 'ArrowLeft' && photosRef.current.length > 1) {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + photosRef.current.length) % photosRef.current.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      nativeCaptureRef.current?.click();
      return;
    }

    setCameraStarting(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      streamRef.current = stream;
      setSessionCaptures(0);
      setCameraOpen(true);
    } catch {
      setCameraError(
        'Không thể mở camera trực tiếp trên thiết bị này. Bạn có thể chụp qua camera hệ thống hoặc tải ảnh từ máy.'
      );
    } finally {
      setCameraStarting(false);
    }
  }, []);

  const handleCaptureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > MAX_EDGE || height > MAX_EDGE) {
      const ratio = Math.min(MAX_EDGE / width, MAX_EDGE / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 150);

    const next = [...photosRef.current, dataUrl];
    setSessionCaptures((prev) => prev + 1);
    onChangePhotos(
      next,
      `Đã chụp góc #${next.length} và gửi quản lý duyệt`,
      { source: 'camera', addedPhotos: [dataUrl] }
    );
  }, [onChangePhotos]);

  const processFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const imageFiles = Array.from(fileList).filter((f) =>
        f.type.startsWith('image/')
      );
      if (imageFiles.length === 0) return;

      setIsProcessing(true);
      setCameraError(null);
      try {
        const compressed = await Promise.all(
          imageFiles.map((file) => compressFileToDataUrl(file))
        );
        const valid = compressed.filter(Boolean);
        if (valid.length === 0) return;

        const next = [...photosRef.current, ...valid];
        onChangePhotos(
          next,
          valid.length === 1
            ? 'Đã upload ảnh mẫu thực tế và gửi quản lý duyệt'
            : `Đã upload ${valid.length} ảnh mẫu thực tế và gửi quản lý duyệt`,
          { source: 'upload', addedPhotos: valid }
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [onChangePhotos]
  );

  const handleSetPrimary = (index: number) => {
    if (index <= 0 || index >= photos.length) return;
    const chosen = photos[index];
    const reordered = [chosen, ...photos.filter((_, i) => i !== index)];
    onChangePhotos(reordered, 'Đã đặt góc chụp này làm ảnh thực tế chính', { source: 'manage' });
    if (lightboxIndex === index) {
      setLightboxIndex(0);
    }
  };

  const handleRemovePhoto = (index: number) => {
    const next = photos.filter((_, i) => i !== index);
    onChangePhotos(
      next,
      next.length > 0
        ? `Đã xóa 1 góc chụp không phù hợp (còn ${next.length} ảnh thực tế)`
        : 'Đã gỡ toàn bộ ảnh thực tế — sản phẩm chuyển sang trạng thái chờ ảnh',
      { source: 'manage' }
    );
    setConfirmDeleteIdx(null);
    if (lightboxIndex !== null) {
      if (next.length === 0) {
        setLightboxIndex(null);
      } else if (lightboxIndex >= next.length) {
        setLightboxIndex(next.length - 1);
      }
    }
  };

  const hasPhotos = photos.length > 0;
  const activeLightboxSrc =
    lightboxIndex !== null && lightboxIndex < photos.length
      ? photos[lightboxIndex]
      : null;

  return (
    <div className="space-y-4">
      {/* Hidden file & native camera inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void processFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={nativeCaptureRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void processFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Product Photo Approval / Rejection Status Banner for Staff */}
      <div
        className={`rounded-md border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          verificationStatus === 'revision'
            ? 'bg-red-50/80 border-red-200'
            : verificationStatus === 'pending'
            ? 'bg-amber-50/80 border-amber-200'
            : 'bg-emerald-50/80 border-emerald-200'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          {verificationStatus === 'revision' ? (
            <XCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
          ) : verificationStatus === 'pending' ? (
            <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="font-display font-bold text-[14px] text-on-surface">
                {verificationStatus === 'revision'
                  ? 'Hình ảnh sản phẩm bị từ chối — Cần chụp / tải lại'
                  : verificationStatus === 'pending'
                  ? 'Ảnh thực tế đang chờ quản lý duyệt'
                  : 'Hình ảnh sản phẩm đã được duyệt'}
              </h3>
              {(verifiedBy || verifiedAt) && (
                <span className="text-[11px] text-on-surface-variant font-mono tabular-nums">
                  {verifiedBy ? `· ${verifiedBy}` : ''}
                  {verifiedAt ? ` · ${verifiedAt}` : ''}
                </span>
              )}
            </div>
            <p className="text-[12px] text-on-surface-variant leading-relaxed">
              {verificationNote ||
                (verificationStatus === 'revision'
                  ? 'Quản lý yêu cầu bổ sung ảnh sắc nét hơn, đúng ánh sáng và rõ chi tiết chất liệu trước khi đồng bộ kinh doanh.'
                  : verificationStatus === 'pending'
                  ? 'Ảnh bạn chụp hoặc tải lên đã được ghi nhận vào Hoạt động gần đây và hàng chờ Duyệt & Đồng bộ mẫu để quản lý kiểm duyệt.'
                  : 'Hình ảnh thực tế đã đạt chuẩn và được đồng bộ vào hồ sơ kinh doanh sản phẩm.')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {verificationStatus === 'revision' ? (
            <>
              <button
                type="button"
                onClick={startCamera}
                disabled={cameraStarting || isProcessing}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-error text-on-error text-[12px] font-semibold hover:opacity-90 transition-opacity"
              >
                <Camera className="w-3.5 h-3.5" />
                Chụp lại ngay
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-outline bg-surface text-on-surface text-[12px] font-semibold hover:bg-surface-container transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Tải ảnh mới
              </button>
            </>
          ) : (
            <Link
              href="/media/review"
              className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold text-on-surface hover:text-primary hover:bg-surface-container transition-colors whitespace-nowrap"
            >
              <span>Mở trang duyệt mẫu</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Single-Focus Actual Photos Surface */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            void processFiles(e.dataTransfer.files);
          }
        }}
        className={`bg-surface border rounded-md transition-colors ${
          isDragging
            ? 'border-primary bg-primary-container/20'
            : 'border-outline-variant'
        }`}
      >
        {/* Top Action Bar */}
        <div className="px-5 py-4 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display font-bold text-[16px] text-on-surface">
                Ảnh thực tế sản phẩm
              </h2>
              <span className="text-[12px] font-mono text-on-surface-variant tabular-nums">
                {photos.length} ảnh
              </span>
              <span className="text-on-surface-variant" aria-hidden="true">·</span>
              <PhotoReviewStatusText status={verificationStatus} note={verificationNote} />
            </div>
            <p className="text-[12px] text-on-surface-variant">
              Khi nhân viên chụp trực tiếp hoặc tải ảnh mẫu tại đây, hệ thống tự động gửi quản lý duyệt và hiển thị trong Hoạt động gần đây.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cameraOpen ? stopCamera : startCamera}
              disabled={cameraStarting || isProcessing}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors disabled:opacity-60"
            >
              {cameraStarting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
              {cameraOpen ? 'Đóng Camera' : 'Chụp từ Camera'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-on-surface text-[13px] font-semibold hover:bg-surface-container transition-colors disabled:opacity-60"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Tải ảnh từ máy
            </button>
          </div>
        </div>

        {/* Camera Fallback Notice if Browser Blocked Live Stream */}
        {cameraError && (
          <div className="mx-5 mt-4 p-3.5 rounded-md bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-[13px] text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => nativeCaptureRef.current?.click()}
                className="h-8 px-3 rounded-md bg-amber-700 text-white text-[12px] font-semibold hover:bg-amber-800 transition-colors"
              >
                Mở camera thiết bị
              </button>
              <button
                type="button"
                onClick={() => setCameraError(null)}
                aria-label="Đóng thông báo"
                className="w-8 h-8 rounded-md flex items-center justify-center text-amber-800 hover:bg-amber-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Live Camera Viewfinder */}
        <AnimatePresence initial={false}>
          {cameraOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden border-b border-outline-variant bg-surface-container-low"
            >
              <div className="p-5 space-y-3">
                <div className="relative max-w-2xl mx-auto rounded-md overflow-hidden bg-neutral-950 border border-outline-variant aspect-[4/3]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Subtle Corner Framing Guides */}
                  <div className="pointer-events-none absolute inset-4 border border-white/25 rounded-sm" />
                  {/* Shutter Flash */}
                  {shutterFlash && (
                    <div className="pointer-events-none absolute inset-0 bg-white/80" />
                  )}
                  <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-sm bg-black/65 text-white text-[12px] font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Camera đang bật</span>
                    {sessionCaptures > 0 && (
                      <span className="font-mono tabular-nums text-emerald-300">
                        • Đã chụp {sessionCaptures} góc
                      </span>
                    )}
                  </div>
                </div>

                <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[12px] text-on-surface-variant">
                    Có thể bấm chụp liên tiếp nhiều góc trước khi nhấn Hoàn tất.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="h-9 px-3.5 rounded-md border border-outline bg-surface text-on-surface text-[13px] font-semibold hover:bg-surface-container transition-colors"
                    >
                      Hoàn tất
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors"
                    >
                      <Aperture className="w-4 h-4" />
                      Chụp góc này
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Body: Empty State or Multi-Angle Gallery */}
        <div className="p-5">
          {!hasPhotos ? (
            <div className="border border-dashed border-outline rounded-md bg-surface-container-low/60 py-14 px-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-md bg-surface border border-outline-variant flex items-center justify-center text-on-surface-variant">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="font-display font-bold text-[15px] text-on-surface">
                  Chưa có ảnh thực tế cho sản phẩm này
                </h3>
                <p className="text-[13px] text-on-surface-variant">
                  Chụp nhanh nhiều góc thực tế bằng camera hoặc kéo thả / chọn ảnh từ máy để lưu vào hồ sơ sản phẩm.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={cameraStarting || isProcessing}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Chụp ảnh ngay
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md border border-outline bg-surface text-on-surface text-[13px] font-semibold hover:bg-surface-container transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Chọn ảnh từ máy
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map((src, index) => {
                const isPrimary = index === 0;
                return (
                  <div
                    key={`${index}-${src.slice(0, 32)}`}
                    className={`group bg-surface border rounded-md overflow-hidden flex flex-col transition-colors ${
                      isPrimary
                        ? 'border-primary/60'
                        : 'border-outline-variant hover:border-outline'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(index)}
                      className="relative aspect-[4/3] w-full bg-surface-container overflow-hidden text-left focus:outline-none"
                    >
                      <FallbackImage
                        src={src}
                        alt={`Ảnh thực tế góc ${index + 1} - ${productName}`}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {isPrimary && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-primary text-on-primary text-[11px] font-semibold">
                            <Star className="w-3 h-3 fill-current" />
                            Ảnh chính
                          </span>
                        )}
                      </div>
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-sm bg-black/60 text-white font-mono text-[11px] tabular-nums">
                        Góc {index + 1}
                      </span>
                      <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-md bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </button>

                    <div className="px-3 py-2.5 border-t border-outline-variant bg-surface-container-low/50 flex items-center justify-between gap-2">
                      {isPrimary ? (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Ảnh đại diện thực tế
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(index)}
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-on-surface-variant hover:text-primary transition-colors"
                        >
                          <Star className="w-3.5 h-3.5" />
                          Đặt làm ảnh chính
                        </button>
                      )}

                      <div className="flex items-center gap-1">
                        {confirmDeleteIdx === index ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(index)}
                              className="h-7 px-2 rounded bg-error text-on-error text-[11px] font-semibold hover:opacity-90"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteIdx(null)}
                              className="h-7 px-2 rounded border border-outline bg-surface text-[11px] font-medium text-on-surface hover:bg-surface-container"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setLightboxIndex(index)}
                              aria-label={`Phóng to góc ${index + 1}`}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteIdx(index)}
                              aria-label={`Xóa ảnh góc ${index + 1}`}
                              title="Xóa ảnh không phù hợp"
                              className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:text-red-700 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Quick Add More Angles Card */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="min-h-[220px] border border-dashed border-outline rounded-md bg-surface-container-low/40 hover:bg-surface-container-low hover:border-primary/60 transition-colors flex flex-col items-center justify-center gap-2 p-5 text-on-surface-variant hover:text-on-surface"
              >
                <div className="w-10 h-10 rounded-md bg-surface border border-outline-variant flex items-center justify-center">
                  {isProcessing ? (
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  ) : (
                    <ImagePlus className="w-5 h-5" />
                  )}
                </div>
                <span className="text-[13px] font-semibold">Thêm góc chụp khác</span>
                <span className="text-[11px] text-on-surface-variant">
                  Chọn nhiều ảnh hoặc kéo thả vào đây
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Linked Media Submissions & Manager Review History */}
      {linkedMedia.length > 0 && (
        <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
          <div className="px-5 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2 bg-surface-container-low/60">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              <h3 className="font-display font-bold text-[15px] text-on-surface">
                Lịch sử gửi ảnh &amp; kết quả duyệt từ Media Management
              </h3>
              <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                ({linkedMedia.length} tệp)
              </span>
            </div>
            <Link
              href="/media/review"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
            >
              Mở Duyệt &amp; Đồng bộ mẫu
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-outline-variant">
            {linkedMedia.map((m) => {
              const status =
                m.approvalStatus || (m.syncedToProduct ? 'approved' : 'pending');
              return (
                <div
                  key={m.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded overflow-hidden border border-outline-variant bg-surface-container shrink-0">
                      <FallbackImage
                        src={m.image}
                        alt={m.filename}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-[12px] font-semibold text-on-surface truncate">
                        {m.filename}
                      </div>
                      <div className="text-[11px] text-on-surface-variant mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        {m.uploadedBy && (
                          <>
                            <span>Gửi bởi: {m.uploadedBy}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono tabular-nums">{m.uploadedAt}</span>
                        {m.reviewedBy && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Người duyệt: {m.reviewedBy}</span>
                          </>
                        )}
                      </div>
                      {m.reviewNote && (
                        <p
                          className={`text-[12px] mt-0.5 ${
                            status === 'rejected' ? 'text-error font-medium' : 'text-on-surface-variant'
                          }`}
                        >
                          {status === 'rejected' ? `Lý do từ chối: ${m.reviewNote}` : m.reviewNote}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <MediaApprovalStatusText status={status} note={m.reviewNote} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Synced Approved Sample Videos from Media Management */}
      {syncedVideos.length > 0 && (
        <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
          <div className="px-5 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2 bg-surface-container-low/60">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-primary" />
              <h3 className="font-display font-bold text-[15px] text-on-surface">
                Video mẫu đã duyệt &amp; đồng bộ từ Media Management
              </h3>
              <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-sm bg-emerald-50 border border-emerald-200 text-emerald-800 tabular-nums">
                {syncedVideos.length} video
              </span>
            </div>
            <Link
              href="/media"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
            >
              Mở Media Management
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {syncedVideos.map((vid) => (
              <div
                key={vid.id}
                className="border border-outline-variant rounded-md overflow-hidden bg-surface flex flex-col"
              >
                <div className="relative aspect-video bg-neutral-950 flex items-center justify-center">
                  {vid.videoUrl ? (
                    <video
                      src={vid.videoUrl}
                      poster={vid.poster || undefined}
                      controls
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <>
                      <FallbackImage
                        src={vid.poster}
                        alt={vid.filename}
                        className="w-full h-full object-cover opacity-85"
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-black/70 border border-white/40 text-white flex items-center justify-center">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>
                    </>
                  )}
                  {vid.durationLabel && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/75 text-white font-mono text-[10px] tabular-nums">
                      {vid.durationLabel}
                    </span>
                  )}
                </div>
                <div className="px-3.5 py-2.5 border-t border-outline-variant bg-surface-container-low/40 flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-mono font-semibold text-on-surface truncate">
                    {vid.filename}
                  </span>
                  <span className="text-[11px] text-emerald-700 font-medium shrink-0">
                    Đồng bộ: {vid.syncedAt}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox Full-Size Preview */}
      <AnimatePresence>
        {activeLightboxSrc !== null && lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl bg-surface border border-outline-variant rounded-md overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-outline-variant bg-surface flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
                    Góc {lightboxIndex + 1} / {photos.length}
                  </span>
                  {lightboxIndex === 0 && (
                    <span className="px-2 py-0.5 rounded-sm bg-primary/10 text-primary text-[11px] font-semibold">
                      Ảnh chính
                    </span>
                  )}
                  <span className="text-[13px] font-medium text-on-surface truncate">
                    {productName}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {lightboxIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSetPrimary(lightboxIndex)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-outline bg-surface text-[12px] font-semibold hover:bg-surface-container"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Đặt làm ảnh chính
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(null)}
                    aria-label="Đóng xem lớn"
                    className="w-8 h-8 rounded-md border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative bg-neutral-950 flex items-center justify-center max-h-[72vh] min-h-[320px]">
                <FallbackImage
                  src={activeLightboxSrc}
                  alt={`Ảnh thực tế góc ${lightboxIndex + 1} - ${productName}`}
                  className="max-h-[72vh] w-auto max-w-full object-contain"
                />

                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex(
                          (lightboxIndex - 1 + photos.length) % photos.length
                        )
                      }
                      aria-label="Góc chụp trước"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-md bg-black/65 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((lightboxIndex + 1) % photos.length)
                      }
                      aria-label="Góc chụp tiếp theo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-md bg-black/65 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
