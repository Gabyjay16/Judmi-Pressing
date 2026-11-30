import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Smartphone,
  Trash2,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Customer, LaundrySession, SessionPhoto, UserRole } from '../types/pressing';
import {
  composeTwinPhoto,
  processCapturedBlob,
  processImageSource,
  queueFastBlobInstant,
  queueHdBlobInstant,
  subscribePendingUploads,
} from '../utils/imageProcessing';
import { playSaveBeep, unlockAudioContext } from '../utils/sound';
import { formatFCFA, formatShortDate, validateCustomerInput } from '../utils/pressingLogic';
import {
  clampScale,
  clampTranslate,
  getTouchDistance,
  getTouchMidpoint,
  MAX_ZOOM_SCALE,
  MIN_ZOOM_SCALE,
  zoomAroundPoint,
  type Point,
} from '../utils/zoomMath';
import { SmoothPhoto } from './SmoothPhoto';

interface CustomerFormModalProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialCustomer?: Customer | null;
  onClose: () => void;
  onSubmit: (name: string, phone: string) => void;
}

export function CustomerFormModal({
  isOpen,
  mode,
  initialCustomer,
  onClose,
  onSubmit,
}: CustomerFormModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  useEffect(() => {
    if (isOpen) {
      setName(mode === 'edit' && initialCustomer ? initialCustomer.name : '');
      setPhone(mode === 'edit' && initialCustomer ? initialCustomer.phone : '');
      setErrors({});
    }
  }, [isOpen, mode, initialCustomer]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCustomerInput(name, phone);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    onSubmit(name.trim(), phone.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6 animate-in fade-in duration-150">
        <div className="flex items-center justify-between mb-5">
          <h2 id="customer-modal-title" className="text-lg font-bold text-slate-900">
            {mode === 'add' ? 'Add New Customer' : 'Edit Customer'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer form"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="customer-name-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Customer Name
            </label>
            <input
              id="customer-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Esther Building"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
              autoFocus
            />
            {errors.name && <p className="mt-1.5 text-xs font-medium text-[#E11D48]">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="customer-phone-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              id="customer-phone-input"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
              }}
              placeholder="e.g. 671445419"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            {errors.phone && <p className="mt-1.5 text-xs font-medium text-[#E11D48]">{errors.phone}</p>}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
            >
              {mode === 'add' ? 'Save Customer' : 'Update Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-100 shadow-xl p-6">
        <div className="w-11 h-11 rounded-xl bg-[#FFF1F2] text-[#E11D48] flex items-center justify-center mb-4">
          <Trash2 className="w-5 h-5" />
        </div>
        <h2 id="confirm-modal-title" className="text-lg font-bold text-slate-900">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{description}</p>
        <div className="flex items-center gap-3 mt-6">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="flex-1 min-h-[44px] rounded-xl bg-[#E11D48] px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ChatModalProps {
  customer: Customer | null;
  sessions: LaundrySession[];
  onClose: () => void;
}

export function ChatModal({ customer, sessions, onClose }: ChatModalProps) {
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);

  useEffect(() => {
    if (!customer) return;
    setMessage('');
    setCopied(false);
    setSentNotice(false);
  }, [customer, sessions]);

  if (!customer) return null;

  const cleanPhone = customer.phone.replace(/[^\d]/g, '');
  const waPhone =
    cleanPhone.length === 9 && (cleanPhone.startsWith('6') || cleanPhone.startsWith('2'))
      ? `237${cleanPhone}`
      : cleanPhone;
  const whatsappUrl = `https://wa.me/${waPhone}`;
  const smsUrl = message.trim()
    ? `sms:${cleanPhone}?body=${encodeURIComponent(message)}`
    : `sms:${cleanPhone}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0D9488] text-white font-bold flex items-center justify-center">
              {customer.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 id="chat-modal-title" className="text-base font-bold text-slate-900">
                Message {customer.name}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">{customer.phone}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close message dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <label htmlFor="quick-chat-textarea" className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
          WhatsApp / SMS Message
        </label>
        <textarea
          id="quick-chat-textarea"
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
        />

        {sentNotice && (
          <div className="mt-3 rounded-xl bg-[#D1FAE5] px-3 py-2 text-xs font-medium text-[#059669] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>Message queued in your messaging app!</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-[#059669]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>
          <a
            href={smsUrl}
            onClick={() => setSentNotice(true)}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Send SMS</span>
          </a>
        </div>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setSentNotice(true)}
          className="mt-2.5 w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
        >
          <Send className="w-4 h-4" />
          <span>Open in WhatsApp</span>
          <ExternalLink className="w-3.5 h-3.5 opacity-80" />
        </a>
      </div>
    </div>
  );
}

interface LightboxModalProps {
  photos: SessionPhoto[];
  activeIndex: number | null;
  resolutionMode: 'normal' | 'hd';
  onChangeResolution: (mode: 'normal' | 'hd') => void;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
}

export function LightboxModal({
  photos,
  activeIndex,
  resolutionMode,
  onChangeResolution,
  onClose,
  onSelectIndex,
}: LightboxModalProps) {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState<Point>({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef(1);
  const translateRef = useRef<Point>({ x: 0, y: 0 });

  const gestureRef = useRef<{
    type: 'none' | 'pinch' | 'pan' | 'mouse-pan';
    startDistance: number;
    startScale: number;
    startTranslate: Point;
    startPoint: Point;
  }>({
    type: 'none',
    startDistance: 0,
    startScale: 1,
    startTranslate: { x: 0, y: 0 },
    startPoint: { x: 0, y: 0 },
  });

  const lastTapRef = useRef<number>(0);

  const applyZoomState = (nextScale: number, nextTranslate: Point) => {
    const clampedScale = clampScale(nextScale);
    const rect = stageRef.current?.getBoundingClientRect();
    const containerSize = rect
      ? { width: rect.width, height: rect.height }
      : { width: 0, height: 0 };
    const clampedPos = clampTranslate(nextTranslate, clampedScale, containerSize);
    scaleRef.current = clampedScale;
    translateRef.current = clampedPos;
    setScale(clampedScale);
    setTranslate(clampedPos);
  };

  const resetZoom = () => {
    setIsInteracting(false);
    applyZoomState(1, { x: 0, y: 0 });
  };

  useEffect(() => {
    resetZoom();
  }, [activeIndex]);

  useEffect(() => {
    const dialogEl = dialogRef.current;
    if (!dialogEl || activeIndex === null) return;

    const blockPageGesture = (e: Event) => {
      e.preventDefault();
    };

    const blockMultiTouchOnDialog = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    dialogEl.addEventListener('gesturestart', blockPageGesture, { passive: false });
    dialogEl.addEventListener('gesturechange', blockPageGesture, { passive: false });
    dialogEl.addEventListener('gestureend', blockPageGesture, { passive: false });
    dialogEl.addEventListener('touchmove', blockMultiTouchOnDialog, { passive: false });

    return () => {
      dialogEl.removeEventListener('gesturestart', blockPageGesture);
      dialogEl.removeEventListener('gesturechange', blockPageGesture);
      dialogEl.removeEventListener('gestureend', blockPageGesture);
      dialogEl.removeEventListener('touchmove', blockMultiTouchOnDialog);
    };
  }, [activeIndex]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || activeIndex === null) return;

    const getOffsetFromCenter = (clientX: number, clientY: number): Point => {
      const rect = stageEl.getBoundingClientRect();
      return {
        x: clientX - (rect.left + rect.width / 2),
        y: clientY - (rect.top + rect.height / 2),
      };
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
        const dist = getTouchDistance(p1, p2);
        const mid = getTouchMidpoint(p1, p2);
        gestureRef.current = {
          type: 'pinch',
          startDistance: Math.max(1, dist),
          startScale: scaleRef.current,
          startTranslate: translateRef.current,
          startPoint: getOffsetFromCenter(mid.x, mid.y),
        };
        setIsInteracting(true);
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapRef.current < 280) {
          e.preventDefault();
          lastTapRef.current = 0;
          setIsInteracting(false);
          if (scaleRef.current > 1.05) {
            applyZoomState(1, { x: 0, y: 0 });
          } else {
            const rect = stageEl.getBoundingClientRect();
            const focal = getOffsetFromCenter(e.touches[0].clientX, e.touches[0].clientY);
            const nextPos = zoomAroundPoint(
              translateRef.current,
              scaleRef.current,
              2.5,
              focal,
              { width: rect.width, height: rect.height }
            );
            applyZoomState(2.5, nextPos);
          }
          return;
        }
        lastTapRef.current = now;

        if (scaleRef.current > 1) {
          e.preventDefault();
          gestureRef.current = {
            type: 'pan',
            startDistance: 0,
            startScale: scaleRef.current,
            startTranslate: translateRef.current,
            startPoint: { x: e.touches[0].clientX, y: e.touches[0].clientY },
          };
          setIsInteracting(true);
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && gestureRef.current.type === 'pinch') {
        e.preventDefault();
        const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
        const dist = getTouchDistance(p1, p2);
        const mid = getTouchMidpoint(p1, p2);
        const rect = stageEl.getBoundingClientRect();
        const nextScale = clampScale(
          gestureRef.current.startScale * (dist / gestureRef.current.startDistance)
        );
        const focal = getOffsetFromCenter(mid.x, mid.y);
        const nextPos = zoomAroundPoint(
          gestureRef.current.startTranslate,
          gestureRef.current.startScale,
          nextScale,
          focal,
          { width: rect.width, height: rect.height }
        );
        applyZoomState(nextScale, nextPos);
      } else if (e.touches.length === 1 && gestureRef.current.type === 'pan' && scaleRef.current > 1) {
        e.preventDefault();
        const dx = e.touches[0].clientX - gestureRef.current.startPoint.x;
        const dy = e.touches[0].clientY - gestureRef.current.startPoint.y;
        applyZoomState(scaleRef.current, {
          x: gestureRef.current.startTranslate.x + dx,
          y: gestureRef.current.startTranslate.y + dy,
        });
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        gestureRef.current.type = 'none';
        setIsInteracting(false);
        if (scaleRef.current <= 1.02) {
          applyZoomState(1, { x: 0, y: 0 });
        }
      } else if (e.touches.length === 1 && scaleRef.current > 1) {
        gestureRef.current = {
          type: 'pan',
          startDistance: 0,
          startScale: scaleRef.current,
          startTranslate: translateRef.current,
          startPoint: { x: e.touches[0].clientX, y: e.touches[0].clientY },
        };
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || scaleRef.current > 1) {
        e.preventDefault();
        const rect = stageEl.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        const nextScale = clampScale(scaleRef.current * factor);
        const focal = getOffsetFromCenter(e.clientX, e.clientY);
        const nextPos = zoomAroundPoint(
          translateRef.current,
          scaleRef.current,
          nextScale,
          focal,
          { width: rect.width, height: rect.height }
        );
        setIsInteracting(false);
        applyZoomState(nextScale, nextPos);
      }
    };

    stageEl.addEventListener('touchstart', handleTouchStart, { passive: false });
    stageEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    stageEl.addEventListener('touchend', handleTouchEnd, { passive: false });
    stageEl.addEventListener('touchcancel', handleTouchEnd, { passive: false });
    stageEl.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      stageEl.removeEventListener('touchstart', handleTouchStart);
      stageEl.removeEventListener('touchmove', handleTouchMove);
      stageEl.removeEventListener('touchend', handleTouchEnd);
      stageEl.removeEventListener('touchcancel', handleTouchEnd);
      stageEl.removeEventListener('wheel', handleWheel);
    };
  }, [activeIndex]);

  if (activeIndex === null || !photos[activeIndex]) return null;
  const current = photos[activeIndex];
  const hasHdAvailable = Boolean(current.hasHd && current.hdUrl);
  const effectiveMode = hasHdAvailable ? resolutionMode : 'normal';
  const activeSrc =
    effectiveMode === 'hd' ? current.hdUrl || current.url : current.url;

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (scaleRef.current <= 1) return;
    gestureRef.current = {
      type: 'mouse-pan',
      startDistance: 0,
      startScale: scaleRef.current,
      startTranslate: translateRef.current,
      startPoint: { x: e.clientX, y: e.clientY },
    };
    setIsInteracting(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (gestureRef.current.type !== 'mouse-pan') return;
    const dx = e.clientX - gestureRef.current.startPoint.x;
    const dy = e.clientY - gestureRef.current.startPoint.y;
    applyZoomState(scaleRef.current, {
      x: gestureRef.current.startTranslate.x + dx,
      y: gestureRef.current.startTranslate.y + dy,
    });
  };

  const handleMouseUp = () => {
    if (gestureRef.current.type === 'mouse-pan') {
      gestureRef.current.type = 'none';
      setIsInteracting(false);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    setIsInteracting(false);
    if (scaleRef.current > 1.05) {
      applyZoomState(1, { x: 0, y: 0 });
    } else {
      const rect = stageEl.getBoundingClientRect();
      const focal = {
        x: e.clientX - (rect.left + rect.width / 2),
        y: e.clientY - (rect.top + rect.height / 2),
      };
      const nextPos = zoomAroundPoint(
        translateRef.current,
        scaleRef.current,
        2.5,
        focal,
        { width: rect.width, height: rect.height }
      );
      applyZoomState(2.5, nextPos);
    }
  };

  return (
    <div
      ref={dialogRef}
      style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Photo lightbox preview"
    >
      <div className="flex items-center justify-between gap-3 max-w-4xl w-full mx-auto py-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">
            {current.caption}
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            {activeIndex + 1} / {photos.length} ·{' '}
            {hasHdAvailable
              ? effectiveMode === 'hd'
                ? 'Full HD (100% Quality)'
                : 'Standard (75% · Fast)'
              : '75% Fast Capture'}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasHdAvailable && (
            <button
              type="button"
              onClick={() => onChangeResolution(effectiveMode === 'hd' ? 'normal' : 'hd')}
              aria-label={effectiveMode === 'hd' ? 'Switch to standard quality' : 'Switch to Full HD quality'}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold tracking-wide transition-colors ${
                effectiveMode === 'hd'
                  ? 'bg-[#0D9488] text-white'
                  : 'bg-white/15 text-slate-200 hover:bg-white/25'
              }`}
            >
              {effectiveMode === 'hd' ? 'HD 100%' : '75%'}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo preview"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center max-w-4xl w-full mx-auto my-2 overflow-hidden">
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onSelectIndex((activeIndex - 1 + photos.length) % photos.length)}
            aria-label="Previous photo"
            className="absolute left-2 z-20 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <div
          ref={stageRef}
          data-testid="lightbox-zoom-stage"
          data-zoom-scale={scale}
          style={{ touchAction: 'none' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          className={`h-[68vh] w-full flex items-center justify-center overflow-hidden rounded-2xl ${
            scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
          }`}
        >
          <div
            style={{
              transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
              transformOrigin: 'center center',
              transition: isInteracting ? 'none' : 'transform 160ms ease-out',
            }}
            className="h-full w-full flex items-center justify-center will-change-transform"
          >
            <SmoothPhoto
              src={activeSrc}
              alt={current.caption}
              className="h-full w-full object-contain rounded-2xl"
              fallbackClassName="bg-transparent"
            />
          </div>
        </div>

        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onSelectIndex((activeIndex + 1) % photos.length)}
            aria-label="Next photo"
            className="absolute right-2 z-20 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3 py-1">
        <span className="text-[11px] text-slate-400">
          Pinch or double-tap photo to zoom
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={scale <= MIN_ZOOM_SCALE}
            onClick={() => applyZoomState(scale - 0.5, translate)}
            aria-label="Zoom out"
            className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span
            data-testid="lightbox-zoom-level"
            className="min-w-[48px] text-center text-xs font-bold tabular-nums text-slate-200"
          >
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            disabled={scale >= MAX_ZOOM_SCALE}
            onClick={() => applyZoomState(scale + 0.5, translate)}
            aria-label="Zoom in"
            className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {scale > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              aria-label="Reset zoom"
              className="min-h-[36px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (photo: SessionPhoto) => void;
}

const STUDIO_PRESETS = [
  {
    label: 'Pressed Shirts',
    url: '/src/assets/images/garment_pressed_shirts_1795977054466.jpg',
  },
  {
    label: 'Tailored Suit',
    url: '/src/assets/images/garment_tailored_suit_1795977054801.jpg',
  },
  {
    label: 'Ankara Dress',
    url: '/src/assets/images/garment_ankara_dress_1795977056319.jpg',
  },
  {
    label: 'Linen Trousers',
    url: '/src/assets/images/garment_linen_trousers_1795977055021.jpg',
  },
];

interface BrowserImageCapture {
  takePhoto: (photoSettings?: { imageWidth?: number; imageHeight?: number }) => Promise<Blob>;
  getPhotoCapabilities?: () => Promise<{
    imageWidth?: { max?: number };
    imageHeight?: { max?: number };
  }>;
}

type BrowserImageCaptureCtor = new (track: MediaStreamTrack) => BrowserImageCapture;

export function CameraModal({ isOpen, onClose, onCapture }: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const reusableCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [streamActive, setStreamActive] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [caption, setCaption] = useState('Garment intake photo');
  const [saveHd, setSaveHd] = useState(false);
  const [twinMode, setTwinMode] = useState(false);
  const [twinLeft, setTwinLeft] = useState<{ source: string | Blob; previewUrl: string } | null>(null);
  const [twinRight, setTwinRight] = useState<{ source: string | Blob; previewUrl: string } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [snappedCount, setSnappedCount] = useState(0);
  const [bgPendingCount, setBgPendingCount] = useState(0);

  const clearTwinSlots = () => {
    setTwinLeft((prev) => {
      if (prev && typeof prev.source !== 'string') URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setTwinRight((prev) => {
      if (prev && typeof prev.source !== 'string') URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  useEffect(() => {
    return subscribePendingUploads(setBgPendingCount);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    videoTrackRef.current = null;
    setCameraError(false);
    setStreamActive(false);
    setSaveHd(false);
    setTwinMode(false);
    clearTwinSlots();
    setProcessing(false);
    setSnappedCount(0);

    const openBestCameraStream = async (): Promise<MediaStream> => {
      try {
        // Default fast 720p stream gives consistent <50ms frame capture without GPU readback stalls;
        // Full HD checkbox dynamically upgrades constraints + triggers ImageCapture.takePhoto().
        return await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
        } catch {
          return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }
    };

    if (navigator.mediaDevices) {
      void openBestCameraStream()
        .then((s) => {
          if (cancelled) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = s;
          videoTrackRef.current = s.getVideoTracks()[0] ?? null;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
            setStreamActive(true);
          }
        })
        .catch(() => {
          if (!cancelled) setCameraError(true);
        });
    } else {
      setCameraError(true);
    }

    return () => {
      cancelled = true;
      videoTrackRef.current = null;
      clearTwinSlots();
      if (reusableCanvasRef.current) {
        reusableCanvasRef.current.width = 0;
        reusableCanvasRef.current.height = 0;
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isOpen]);

  useEffect(() => {
    const track = videoTrackRef.current;
    if (!isOpen || !track || track.readyState !== 'live' || typeof track.applyConstraints !== 'function') {
      return;
    }
    void track
      .applyConstraints(
        saveHd
          ? { width: { ideal: 4096 }, height: { ideal: 3072 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } }
      )
      .catch(() => undefined);
  }, [isOpen, saveHd]);

  if (!isOpen) return null;

  const captureFromVideoElement = async (useFullHd: boolean): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || !streamActive) return null;
    const srcW = video.videoWidth || 1280;
    const srcH = video.videoHeight || 720;
    const maxDim = useFullHd ? Math.max(srcW, srcH) : 840;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));
    const quality = useFullHd ? 1.0 : 0.65;

    if (!useFullHd && typeof OffscreenCanvas !== 'undefined') {
      try {
        const off = new OffscreenCanvas(targetW, targetH);
        const ctx = off.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, targetW, targetH);
          return await off.convertToBlob({ type: 'image/jpeg', quality });
        }
      } catch {
        // Fallback to reusable DOM canvas below
      }
    }

    if (!reusableCanvasRef.current) {
      reusableCanvasRef.current = document.createElement('canvas');
    }
    const canvas = reusableCanvasRef.current;
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          resolve(blob);
        },
        'image/jpeg',
        quality
      );
    });
  };

  const captureBestStillBlob = async (useFullHd: boolean): Promise<Blob | null> => {
    if (useFullHd) {
      const track = videoTrackRef.current;
      const ImageCaptureApi = (
        window as unknown as { ImageCapture?: BrowserImageCaptureCtor }
      ).ImageCapture;

      if (track && track.readyState === 'live' && typeof ImageCaptureApi === 'function') {
        try {
          const ic = new ImageCaptureApi(track);
          let photoSettings: { imageWidth?: number; imageHeight?: number } | undefined;
          if (typeof ic.getPhotoCapabilities === 'function') {
            try {
              const caps = await ic.getPhotoCapabilities();
              if (caps.imageWidth?.max && caps.imageHeight?.max) {
                photoSettings = {
                  imageWidth: caps.imageWidth.max,
                  imageHeight: caps.imageHeight.max,
                };
              }
            } catch {
              // Optional capabilities query failed; fall back to default takePhoto()
            }
          }
          const stillBlob = await ic.takePhoto(photoSettings);
          if (stillBlob && stillBlob.size > 0) {
            return stillBlob;
          }
        } catch {
          // Fall back to high-res video frame capture cleanly
        }
      }
    }

    return await captureFromVideoElement(useFullHd);
  };

  const handlePhotoChosen = async (
    rawSource: string | Blob,
    fallbackLabel: string,
    useHdSnapshot = saveHd
  ) => {
    unlockAudioContext();
    if (!twinMode) {
      setProcessing(true);
      try {
        const photoId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const result =
          typeof rawSource === 'string'
            ? await processImageSource(rawSource, photoId, useHdSnapshot, { background: true })
            : await processCapturedBlob(rawSource, photoId, useHdSnapshot, { background: true });
        onCapture({
          id: photoId,
          url: result.normalUrl,
          hdUrl: result.hdUrl,
          storedInIdb: result.storedInIdb,
          hasHd: result.hasHd,
          caption: caption.trim() || fallbackLabel,
          addedAt: new Date().toISOString(),
          isTwin: false,
        });
        playSaveBeep();
        setSnappedCount((c) => c + 1);
      } finally {
        setProcessing(false);
      }
      return;
    }

    const previewUrl =
      typeof rawSource === 'string' ? rawSource : URL.createObjectURL(rawSource);
    if (!twinLeft) {
      setTwinLeft({ source: rawSource, previewUrl });
      return;
    }
    if (!twinRight) {
      setTwinRight({ source: rawSource, previewUrl });
      return;
    }
    if (typeof rawSource !== 'string') {
      URL.revokeObjectURL(previewUrl);
    }
  };

  const handleVideoSnap = async () => {
    const wantHd = saveHd;
    unlockAudioContext();
    setProcessing(true);
    try {
      const blob = await captureBestStillBlob(wantHd);
      if (!blob) return;

      if (!twinMode) {
        const photoId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const result = wantHd
          ? queueHdBlobInstant(blob, photoId)
          : queueFastBlobInstant(blob, photoId);
        onCapture({
          id: photoId,
          url: result.normalUrl,
          hdUrl: result.hdUrl,
          storedInIdb: result.storedInIdb,
          hasHd: result.hasHd,
          caption: caption.trim() || 'Captured garment photo',
          addedAt: new Date().toISOString(),
          isTwin: false,
        });
        playSaveBeep();
        setSnappedCount((c) => c + 1);
        return;
      }

      setProcessing(false);
      await handlePhotoChosen(blob, 'Captured garment photo', wantHd);
    } finally {
      setProcessing(false);
    }
  };

  const handleNativeCameraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const wantHd = saveHd;
    e.target.value = '';
    if (!file) return;
    await handlePhotoChosen(file, 'Native camera garment photo', wantHd);
  };

  const handleSaveTwinPhoto = async () => {
    if (!twinLeft || !twinRight) return;
    const wantHd = saveHd;
    unlockAudioContext();
    setProcessing(true);
    try {
      const photoId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const result = await composeTwinPhoto(twinLeft.source, twinRight.source, photoId, wantHd, {
        background: true,
      });
      onCapture({
        id: photoId,
        url: result.normalUrl,
        hdUrl: result.hdUrl,
        storedInIdb: result.storedInIdb,
        hasHd: result.hasHd,
        caption: caption.trim() || 'Twin garment photo',
        addedAt: new Date().toISOString(),
        isTwin: true,
      });
      playSaveBeep();
      clearTwinSlots();
      setSnappedCount((c) => c + 1);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 id="camera-modal-title" className="text-lg font-bold text-slate-900">
                Capture Dress Photo
              </h2>
              {snappedCount > 0 && (
                <p className="text-xs font-semibold text-[#059669] tabular-nums">
                  {snappedCount} {snappedCount === 1 ? 'photo' : 'photos'} saved to session
                  {bgPendingCount > 0 ? ` · uploading ${bgPendingCount} in background...` : ''}
                </p>
              )}
              {snappedCount === 0 && bgPendingCount > 0 && (
                <p className="text-xs font-medium text-slate-500 tabular-nums">
                  Uploading {bgPendingCount} {bgPendingCount === 1 ? 'photo' : 'photos'} in background...
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 mb-3">
          <button
            type="button"
            onClick={() => {
              setTwinMode(false);
              clearTwinSlots();
            }}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
              !twinMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Single Photo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTwinMode(true);
              clearTwinSlots();
            }}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
              twinMode
                ? 'bg-gradient-to-r from-[#0D9488] to-[#0891B2] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Twin Photo</span>
          </button>
        </div>

        {twinMode && (
          <div className="mb-3 rounded-xl border border-teal-100 bg-teal-50/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0D9488]">
              <span>
                {!twinLeft
                  ? 'Step 1 of 2: Snap first photo'
                  : !twinRight
                    ? 'Step 2 of 2: Snap second photo'
                    : 'Both photos ready to merge as one!'}
              </span>
              {(twinLeft || twinRight) && (
                <button
                  type="button"
                  onClick={clearTwinSlots}
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="aspect-square rounded-xl border border-dashed border-teal-200 bg-white overflow-hidden flex items-center justify-center">
                {twinLeft ? (
                  <img src={twinLeft.previewUrl} alt="Twin left slot" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[11px] font-medium text-slate-400">1. First Shot</span>
                )}
              </div>
              <div className="aspect-square rounded-xl border border-dashed border-teal-200 bg-white overflow-hidden flex items-center justify-center">
                {twinRight ? (
                  <img src={twinRight.previewUrl} alt="Twin right slot" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[11px] font-medium text-slate-400">2. Second Shot</span>
                )}
              </div>
            </div>

            {twinLeft && twinRight && (
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleSaveTwinPhoto()}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-60"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Combining Twin Photo...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save Twin Photo as One</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        <div className="mb-3 space-y-2.5">
          <div>
            <label htmlFor="photo-caption-input" className="block text-xs font-semibold text-slate-600 mb-1">
              Photo Label
            </label>
            <input
              id="photo-caption-input"
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g. White silk shirt"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:bg-white focus:outline-none"
            />
          </div>

          <label
            htmlFor="camera-hd-checkbox"
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
              saveHd
                ? 'border-[#0D9488] bg-teal-50/70'
                : 'border-slate-200 bg-slate-50/70 hover:bg-slate-50'
            }`}
          >
            <input
              id="camera-hd-checkbox"
              type="checkbox"
              checked={saveHd}
              onChange={(e) => setSaveHd(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900">
                Save in Full HD (100%)
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {saveHd
                  ? 'Full sensor resolution & HD badge enabled — uploads in background so you can keep snapping or uncheck HD anytime.'
                  : 'Off: saves almost instantly (~65% quality, 840px) with no HD icon.'}
              </p>
            </div>
          </label>
        </div>

        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Capture photo with native device camera"
          onChange={(e) => void handleNativeCameraFile(e)}
          className="hidden"
        />

        {!cameraError ? (
          <div className="space-y-2.5">
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-slate-900">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              {!streamActive && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-300">
                  Initializing camera...
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={!streamActive || processing || (twinMode && Boolean(twinLeft && twinRight))}
              onClick={() => void handleVideoSnap()}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {twinMode
                ? !twinLeft
                  ? 'Snap Photo 1'
                  : 'Snap Photo 2'
                : processing
                  ? saveHd
                    ? 'Saving Full HD photo...'
                    : 'Saving fast photo...'
                  : 'Take Photo'}
            </button>
            <button
              type="button"
              disabled={processing || (twinMode && Boolean(twinLeft && twinRight))}
              onClick={() => {
                unlockAudioContext();
                nativeCameraInputRef.current?.click();
              }}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-50 px-4 py-2 text-xs font-bold text-[#0D9488] transition-colors disabled:opacity-50"
            >
              <Smartphone className="w-4 h-4" />
              <span>{saveHd ? 'Use Phone Camera App (Full HD)' : 'Use Phone Camera App (Fast)'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={processing || (twinMode && Boolean(twinLeft && twinRight))}
              onClick={() => {
                unlockAudioContext();
                nativeCameraInputRef.current?.click();
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
            >
              <Smartphone className="w-4 h-4" />
              <span>{saveHd ? 'Open Phone Camera (Full HD)' : 'Open Phone Camera (Fast)'}</span>
            </button>
            <p className="text-xs text-slate-500">
              {twinMode
                ? 'Live camera preview unavailable here. Use your phone camera above or tap 2 garment presets below:'
                : 'Live camera preview is unavailable here. Use your phone camera above or tap a garment preset below:'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={processing || (twinMode && Boolean(twinLeft && twinRight))}
                  onClick={() => void handlePhotoChosen(preset.url, preset.label)}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 text-left hover:border-[#0D9488] transition-colors disabled:opacity-50"
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2.5">
                    <span className="text-xs font-semibold text-white">{preset.label}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 transition-colors"
        >
          {snappedCount > 0 ? `Done (${snappedCount} saved)` : 'Close Camera'}
        </button>
      </div>
    </div>
  );
}

interface ShiftModalProps {
  isOpen: boolean;
  role: UserRole;
  onClose: () => void;
  onSwitchRole: (role: UserRole) => void;
  onResetDemo: () => void;
  onLogout: () => void;
}

export function ShiftModal({
  isOpen,
  role,
  onClose,
  onSwitchRole,
  onResetDemo,
  onLogout,
}: ShiftModalProps) {
  if (!isOpen) return null;

  const nextRole: UserRole = role === 'Worker' ? 'Admin' : 'Worker';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-modal-title"
    >
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-100 shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="shift-modal-title" className="text-base font-bold text-slate-900">
                Shift &amp; Workspace
              </h2>
              <p className="text-xs text-slate-500">Signed in as {role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shift menu"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onSwitchRole(nextRole);
              onClose();
            }}
            className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 transition-opacity"
          >
            Switch Role to {nextRole}
          </button>

          <button
            type="button"
            onClick={() => {
              onResetDemo();
              onClose();
            }}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Reset Sample Data
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full min-h-[44px] rounded-xl border border-rose-200 bg-[#FFF1F2] px-4 py-2.5 text-sm font-semibold text-[#E11D48] hover:bg-rose-100/70 transition-colors"
          >
            Log Out
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
          >
            Stay Signed In
          </button>
        </div>
      </div>
    </div>
  );
}
