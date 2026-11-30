import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Loader2,
  MapPin,
  Package,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SessionLocation, SessionPhoto } from '../types/pressing';
import { processUploadedFile } from '../utils/imageProcessing';
import { CameraModal } from './Modals';
import { SmoothPhoto } from './SmoothPhoto';

interface CustomerNewSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitSession: (payload: {
    photos: SessionPhoto[];
    notes: string;
    location?: SessionLocation;
  }) => void;
}

type ModalStep = 'choose' | 'with-photos' | 'without-photos';

export function CustomerNewSessionModal({
  isOpen,
  onClose,
  onSubmitSession,
}: CustomerNewSessionModalProps) {
  const [step, setStep] = useState<ModalStep>('choose');
  const [photos, setPhotos] = useState<SessionPhoto[]>([]);
  const [notes, setNotes] = useState('');
  const [includeLocation, setIncludeLocation] = useState(false);
  const [locationLabel, setLocationLabel] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; label: string } | null>(
    null
  );
  const [photoError, setPhotoError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep('choose');
      setPhotos([]);
      setNotes('');
      setIncludeLocation(false);
      setLocationLabel('');
      setCoords(null);
      setLocating(false);
      setUploadProgress(null);
      setPhotoError('');
      setCameraOpen(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleLocation = (checked: boolean) => {
    setIncludeLocation(checked);
    if (!checked) {
      setCoords(null);
      return;
    }

    if (navigator.geolocation) {
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          });
          setLocationLabel((prev) =>
            prev.trim()
              ? prev
              : `GPS ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`
          );
          setLocating(false);
        },
        () => {
          setLocating(false);
          setLocationLabel((prev) => prev || 'Pickup address shared by customer');
        },
        { timeout: 6000 }
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;
    e.target.value = '';

    setPhotoError('');
    setUploadProgress({
      percent: 5,
      label: `Uploading 0 of ${fileList.length} dress photo(s) in Full HD...`,
    });

    const added: SessionPhoto[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const photoId = `ph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const processed = await processUploadedFile(file, photoId);
      added.push({
        id: photoId,
        url: processed.normalUrl,
        hdUrl: processed.hdUrl,
        storedInIdb: processed.storedInIdb,
        hasHd: processed.hasHd,
        caption: file.name.replace(/\.[^/.]+$/, '') || 'Uploaded garment',
        addedAt: new Date().toISOString(),
      });
      const pct = Math.round(((i + 1) / fileList.length) * 100);
      setUploadProgress({
        percent: pct,
        label: `Uploading ${i + 1} of ${fileList.length} dress photo(s) in Full HD...`,
      });
    }

    setPhotos((prev) => [...prev, ...added]);
    setUploadProgress({
      percent: 100,
      label: `Uploaded ${added.length} dress photo(s) in Full HD`,
    });
    window.setTimeout(() => setUploadProgress(null), 2000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'with-photos' && photos.length === 0) {
      setPhotoError('Please add at least one dress photo, or go back and choose Without Photos.');
      return;
    }

    onSubmitSession({
      photos: step === 'with-photos' ? photos : [],
      notes: notes.trim(),
      location: includeLocation
        ? {
            label: locationLabel.trim() || 'Shared pickup location',
            ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
          }
        : undefined,
    });
    onClose();
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-new-session-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      >
        <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              {step !== 'choose' && (
                <button
                  type="button"
                  onClick={() => setStep('choose')}
                  aria-label="Back to session options"
                  className="min-h-[38px] min-w-[38px] -ml-1.5 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <h2 id="customer-new-session-title" className="text-lg font-extrabold text-slate-900">
                {step === 'choose'
                  ? 'New Laundry Session'
                  : step === 'with-photos'
                    ? 'New Session — With Photos'
                    : 'New Session — Without Photos'}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close new session modal"
              className="min-h-[42px] min-w-[42px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {step === 'choose' ? (
            <div className="space-y-3.5">
              <p className="text-sm text-slate-600">
                How would you like to start your laundry session?
              </p>

              <button
                type="button"
                onClick={() => setStep('with-photos')}
                className="w-full text-left rounded-2xl border border-slate-200 hover:border-[#0D9488] bg-white hover:bg-teal-50/30 p-4 flex items-start gap-3.5 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">With Photos</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    Upload or snap photos of your dresses now so the laundry service can see them.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStep('without-photos')}
                className="w-full text-left rounded-2xl border border-slate-200 hover:border-amber-400 bg-white hover:bg-amber-50/30 p-4 flex items-start gap-3.5 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">Without Photos</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    Skip photos for now. Your laundry service will add them when they collect your
                    dresses.
                  </p>
                </div>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {step === 'with-photos' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">Dress Photos</span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {photos.length} selected
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    aria-label="Upload customer dress photos"
                    onChange={(e) => void handleFileUpload(e)}
                    className="hidden"
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload Photos</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCameraOpen(true)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-3 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:opacity-95"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Snap Photo</span>
                    </button>
                  </div>

                  {uploadProgress && (
                    <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#0D9488]">
                        <span>{uploadProgress.label}</span>
                        <span className="tabular-nums">{uploadProgress.percent}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-teal-100 overflow-hidden">
                        <div
                          className="h-full bg-[#0D9488] transition-all"
                          style={{ width: `${uploadProgress.percent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {photos.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                      {photos.map((photo) => (
                        <div
                          key={photo.id}
                          className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                        >
                          <SmoothPhoto
                            src={photo.url}
                            alt={photo.caption}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                            }
                            aria-label={`Remove ${photo.caption}`}
                            className="absolute top-1 right-1 w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-[#E11D48]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {photoError && (
                    <p className="text-xs font-medium text-[#E11D48]">{photoError}</p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-[#FEF3C7]/70 p-4 text-xs sm:text-sm text-amber-900 leading-relaxed">
                  No photos needed. Your laundry service will photograph your dresses when they
                  collect them. You can add notes and your location below.
                </div>
              )}

              <div>
                <label
                  htmlFor="customer-session-notes"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Notes (Optional)
                </label>
                <textarea
                  id="customer-session-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any special instructions for your laundry..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                    <MapPin className="w-4 h-4 text-[#0D9488]" />
                    <span>Share Your Location (Optional)</span>
                  </span>
                  {locating && <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" />}
                </div>

                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLocation}
                    onChange={(e) => handleToggleLocation(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                  />
                  <span>Include my location</span>
                </label>

                {includeLocation && (
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="Neighborhood, room, or pickup details..."
                    aria-label="Pickup location details"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none"
                  />
                )}
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => (step === 'with-photos' ? setStep('choose') : onClose())}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {step === 'with-photos' ? 'Back' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95"
                >
                  Submit Session
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <CameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(photo) => {
          setPhotoError('');
          setPhotos((prev) => [...prev, photo]);
        }}
      />
    </>
  );
}
