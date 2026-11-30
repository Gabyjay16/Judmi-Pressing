import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  ListChecks,
  Save,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Customer, LaundrySession, SessionPhoto } from '../types/pressing';
import { processUploadedFile, UPLOAD_CONCURRENCY, yieldToMainThread } from '../utils/imageProcessing';
import { formatFCFA, formatSessionTimestamp, sortPhotos } from '../utils/pressingLogic';
import { CameraModal, ConfirmModal, LightboxModal } from './Modals';
import { SmoothPhoto } from './SmoothPhoto';

interface SessionDetailsViewProps {
  customer: Customer;
  session: LaundrySession;
  onBackToCustomer: () => void;
  onToggleStar: (sessionId: string) => void;
  onToggleStatus: (sessionId: string) => void;
  onUpdatePrice: (sessionId: string, price: number) => void;
  onUpdateNotes: (sessionId: string, notes: string) => void;
  onAddPhotos: (sessionId: string, newPhotos: SessionPhoto[]) => void;
  onDeletePhotos: (sessionId: string, photoIds: string[]) => void;
  onSaveSortedPhotos: (sessionId: string, sortedPhotoIds: string[]) => void;
  onDeleteSession: (session: LaundrySession) => void;
}

interface UploadProgressState {
  active: boolean;
  completed: number;
  total: number;
  percent: number;
  label: string;
}

export function SessionDetailsView({
  customer,
  session,
  onBackToCustomer,
  onToggleStar,
  onToggleStatus,
  onUpdatePrice,
  onUpdateNotes,
  onAddPhotos,
  onDeletePhotos,
  onSaveSortedPhotos,
  onDeleteSession,
}: SessionDetailsViewProps) {
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState(String(session.price));
  const [notesDraft, setNotesDraft] = useState(session.notes);
  const [notesSavedToast, setNotesSavedToast] = useState(false);

  const [sortMode, setSortMode] = useState(false);
  const [sortedDraftIds, setSortedDraftIds] = useState<string[]>([]);
  const [sortSavedMessage, setSortSavedMessage] = useState<string | null>(null);
  const [multiDeleteMode, setMultiDeleteMode] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [lightboxState, setLightboxState] = useState<{
    index: number | null;
    mode: 'normal' | 'hd';
  }>({ index: null, mode: 'normal' });
  const [cameraOpen, setCameraOpen] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
  const [longPressDeletePhoto, setLongPressDeletePhoto] = useState<SessionPhoto | null>(null);
  const [holdingPhotoId, setHoldingPhotoId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(24);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPriceDraft(String(session.price));
    setEditingPrice(false);
    setNotesDraft(session.notes);
    setNotesSavedToast(false);
    setSortMode(false);
    setSortedDraftIds([]);
    setSortSavedMessage(null);
    setMultiDeleteMode(false);
    setSelectedPhotoIds([]);
    setLightboxState({ index: null, mode: 'normal' });
    setLongPressDeletePhoto(null);
    setVisibleLimit(24);
  }, [session.id]);

  useEffect(() => {
    setPriceDraft(String(session.price));
  }, [session.price]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const sortedPhotos = sortPhotos(session.photos, 'newest');
  const visiblePhotos = sortedPhotos.slice(0, visibleLimit);
  const hasMorePhotos = sortedPhotos.length > visibleLimit;
  const sortedCount = session.photos.filter((p) => p.sorted).length;
  const isOpen = session.status === 'open';

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasMorePhotos || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleLimit((prev) => prev + 24);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMorePhotos, visibleLimit]);

  const handleSavePrice = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(priceDraft);
    const safePrice = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
    onUpdatePrice(session.id, safePrice);
    setEditingPrice(false);
  };

  const handleSaveNotes = () => {
    onUpdateNotes(session.id, notesDraft);
    setNotesSavedToast(true);
    setTimeout(() => setNotesSavedToast(false), 2000);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = '';

    const total = files.length;
    setUploadProgress({
      active: true,
      completed: 0,
      total,
      percent: 4,
      label: `Uploading 0 of ${total} photo${total === 1 ? '' : 's'} in HD...`,
    });

    const batchBaseTs = Date.now();
    let totalSaved = 0;

    for (let start = 0; start < total; start += UPLOAD_CONCURRENCY) {
      const slice = files.slice(start, start + UPLOAD_CONCURRENCY);
      const chunkResults = await Promise.all(
        slice.map(async (file, offset) => {
          const idx = start + offset;
          const photoId = `ph-${batchBaseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
          try {
            const result = await processUploadedFile(file, photoId);
            const photo: SessionPhoto = {
              id: photoId,
              url: result.normalUrl,
              hdUrl: result.hdUrl,
              storedInIdb: result.storedInIdb,
              hasHd: result.hasHd,
              caption: file.name.replace(/\.[^.]+$/, '') || `Garment ${idx + 1}`,
              addedAt: new Date(batchBaseTs + idx).toISOString(),
            };
            return photo;
          } catch {
            return null;
          }
        })
      );

      const validChunk = chunkResults.filter((p): p is SessionPhoto => p !== null);
      if (validChunk.length > 0) {
        totalSaved += validChunk.length;
        onAddPhotos(session.id, validChunk);
      }

      const done = Math.min(total, start + slice.length);
      const pct = Math.round((done / total) * 100);
      setUploadProgress({
        active: true,
        completed: done,
        total,
        percent: pct,
        label: `Uploading ${done} of ${total} photo${total === 1 ? '' : 's'} in Full HD...`,
      });

      if (done < total) {
        await yieldToMainThread();
      }
    }

    if (totalSaved > 0) {
      setUploadProgress({
        active: false,
        completed: totalSaved,
        total,
        percent: 100,
        label: `Uploaded ${totalSaved} photo${totalSaved === 1 ? '' : 's'} in Full HD`,
      });
      setTimeout(() => setUploadProgress(null), 2600);
    } else {
      setUploadProgress(null);
    }
  };

  const handleCameraCapture = (photo: SessionPhoto) => {
    setUploadProgress({
      active: true,
      completed: 1,
      total: 1,
      percent: 100,
      label: photo.isTwin ? 'Twin photo saved to session' : 'Photo saved to session',
    });

    onAddPhotos(session.id, [photo]);

    setTimeout(() => setUploadProgress(null), 1800);
  };

  const togglePhotoSelection = (photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  };

  const handleConfirmMultiDelete = () => {
    if (selectedPhotoIds.length > 0) {
      onDeletePhotos(session.id, selectedPhotoIds);
    }
    setSelectedPhotoIds([]);
    setMultiDeleteMode(false);
  };

  const toggleSortedSelection = (photoId: string) => {
    setSortedDraftIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  };

  const handleSortButtonClick = () => {
    if (!sortMode) {
      setMultiDeleteMode(false);
      setSelectedPhotoIds([]);
      setSortSavedMessage(null);
      setSortedDraftIds(session.photos.filter((p) => p.sorted).map((p) => p.id));
      setSortMode(true);
      return;
    }

    onSaveSortedPhotos(session.id, sortedDraftIds);
    const savedCount = sortedDraftIds.length;
    setSortMode(false);
    setSortSavedMessage(
      savedCount === 0
        ? 'Cleared sorted dresses'
        : `Saved ${savedCount} sorted ${savedCount === 1 ? 'dress' : 'dresses'}`
    );
    window.setTimeout(() => setSortSavedMessage(null), 2600);
  };

  const startLongPress = (photo: SessionPhoto) => {
    if (multiDeleteMode || sortMode) return;
    longPressFiredRef.current = false;
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    setHoldingPhotoId(photo.id);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      setHoldingPhotoId(null);
      setLongPressDeletePhoto(photo);
      longPressTimerRef.current = null;
    }, 550);
  };

  const cancelLongPress = () => {
    setHoldingPhotoId(null);
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <section aria-labelledby="session-details-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToCustomer}
          className="min-h-[42px] inline-flex items-center gap-1.5 -ml-2 px-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Customer</span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleStar(session.id)}
            aria-label={session.starred ? 'Unstar session' : 'Star session'}
            className={`min-h-[40px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              session.starred
                ? 'border-amber-200 bg-[#FEF9C3] text-[#CA8A04]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${session.starred ? 'fill-[#CA8A04]' : ''}`} />
            <span className="hidden sm:inline">{session.starred ? 'Starred' : 'Star'}</span>
          </button>

          <button
            type="button"
            onClick={() => onDeleteSession(session)}
            className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-[#FFF1F2] px-2.5 py-1.5 text-xs font-semibold text-[#E11D48] hover:bg-rose-100/70 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Session</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-5">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                isOpen ? 'bg-[#FEF3C7] text-[#D97706]' : 'bg-[#D1FAE5] text-[#059669]'
              }`}
            >
              {isOpen ? <Clock className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 id="session-details-heading" className="text-xl font-extrabold text-slate-900">
                  {customer.name}
                </h1>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isOpen
                      ? 'bg-[#FEF3C7] text-[#D97706]'
                      : 'bg-[#D1FAE5] text-[#059669]'
                  }`}
                >
                  {session.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {formatSessionTimestamp(session.createdAt)}
              </p>
              {session.autoClosed && session.status === 'completed' && (
                <p className="text-[11px] font-medium text-[#059669] mt-0.5">
                  Automatically closed after 3 days
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleStatus(session.id)}
            className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${
              isOpen
                ? 'bg-[#059669] hover:bg-emerald-700 text-white shadow-sm'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {isOpen ? (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Mark Completed</span>
              </>
            ) : (
              <>
                <Clock className="w-4 h-4" />
                <span>Reopen Session</span>
              </>
            )}
          </button>

          <div className="rounded-xl bg-slate-50 border border-slate-100 p-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                PRICE CHARGED
              </span>
              {!editingPrice && (
                <button
                  type="button"
                  onClick={() => {
                    setPriceDraft(String(session.price));
                    setEditingPrice(true);
                  }}
                  className="text-xs font-bold text-[#0D9488] hover:underline px-1.5 py-0.5"
                >
                  Edit
                </button>
              )}
            </div>

            {editingPrice ? (
              <form onSubmit={handleSavePrice} className="flex items-center gap-2 mt-2">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min={0}
                    step={50}
                    aria-label="Price charged in FCFA"
                    value={priceDraft}
                    onChange={(e) => setPriceDraft(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white pl-3 pr-14 py-2 text-base font-bold text-slate-900 tabular-nums focus:border-[#0D9488] focus:outline-none"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    FCFA
                  </span>
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPrice(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatFCFA(session.price)}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="session-notes-textarea"
                className="text-[11px] font-bold tracking-wider uppercase text-slate-500"
              >
                SESSION NOTES
              </label>
              {notesSavedToast && (
                <span className="text-xs font-semibold text-[#059669]">Saved</span>
              )}
            </div>
            <textarea
              id="session-notes-textarea"
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Add notes about this session..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            <button
              type="button"
              onClick={handleSaveNotes}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Dress Photos</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {session.photos.length} {session.photos.length === 1 ? 'photo' : 'photos'} in this session
                {sortedCount > 0 ? ` · ${sortedCount} sorted` : ''} · Long-press to delete
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {multiDeleteMode ? (
                <>
                  <button
                    type="button"
                    disabled={selectedPhotoIds.length === 0}
                    onClick={handleConfirmMultiDelete}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete ({selectedPhotoIds.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMultiDeleteMode(false);
                      setSelectedPhotoIds([]);
                    }}
                    className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                </>
              ) : sortMode ? (
                <>
                  <button
                    type="button"
                    onClick={handleSortButtonClick}
                    aria-label="Save sorted dresses"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Save Sort ({sortedDraftIds.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortMode(false);
                      setSortedDraftIds([]);
                    }}
                    className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={session.photos.length === 0}
                    onClick={() => {
                      setSortMode(false);
                      setMultiDeleteMode(true);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Multi-Delete</span>
                  </button>

                  <button
                    type="button"
                    disabled={session.photos.length === 0}
                    onClick={handleSortButtonClick}
                    aria-label="Sort dresses"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>Sort</span>
                    {sortedCount > 0 && (
                      <span className="rounded-full bg-emerald-100 text-[#059669] px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                        {sortedCount}
                      </span>
                    )}
                  </button>
                </>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                aria-label="Upload dress photos"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Camera</span>
              </button>
            </div>
          </div>

          {sortMode && (
            <div
              role="status"
              className="rounded-xl border border-teal-100 bg-teal-50/70 px-3 py-2 text-xs font-medium text-[#0D9488] flex items-center justify-between gap-2"
            >
              <span>Tap any dress photo to tick it, then tap Save Sort to save sorted dresses.</span>
              <span className="font-bold tabular-nums shrink-0">
                {sortedDraftIds.length}/{session.photos.length}
              </span>
            </div>
          )}

          {!sortMode && sortSavedMessage && (
            <div
              role="status"
              data-testid="sort-saved-status"
              className="rounded-xl border border-emerald-200 bg-[#D1FAE5]/70 px-3 py-2 text-xs font-semibold text-[#059669] flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{sortSavedMessage}</span>
            </div>
          )}

          {uploadProgress && (
            <div
              role="status"
              aria-live="polite"
              data-testid="photo-upload-status"
              className="rounded-xl border border-teal-100 bg-teal-50/70 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0D9488]">
                <span>{uploadProgress.label}</span>
                <span className="tabular-nums">{uploadProgress.percent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-teal-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0D9488] to-[#0891B2] transition-all duration-200"
                  style={{ width: `${uploadProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {sortedPhotos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-12 px-4 text-center">
              <Camera className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No garment photos yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Use Upload or Camera above to attach intake photos of the customer&apos;s clothes.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                {visiblePhotos.map((photo, index) => {
                  const isDeleteSelected = selectedPhotoIds.includes(photo.id);
                  const isSortChecked = sortedDraftIds.includes(photo.id);
                  const isHolding = holdingPhotoId === photo.id;

                  return (
                    <div
                      key={photo.id}
                      onPointerDown={() => startLongPress(photo)}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        cancelLongPress();
                        if (!multiDeleteMode && !sortMode) {
                          setLongPressDeletePhoto(photo);
                        }
                      }}
                      className={`relative rounded-2xl overflow-hidden bg-slate-900/5 border select-none transition-all ${
                        photo.isTwin ? 'col-span-2 aspect-[16/10]' : 'aspect-square'
                      } ${
                        multiDeleteMode && isDeleteSelected
                          ? 'border-[#E11D48] ring-2 ring-[#E11D48]/30'
                          : sortMode && isSortChecked
                            ? 'border-[#059669] ring-2 ring-[#059669]/35'
                            : isHolding
                              ? 'scale-[0.97] border-rose-300 ring-2 ring-rose-300/60'
                              : photo.sorted
                                ? 'border-emerald-300'
                                : 'border-slate-100'
                      }`}
                    >
                      <SmoothPhoto
                        src={photo.url}
                        alt={photo.caption}
                        className="h-full w-full object-contain"
                        fallbackClassName="bg-slate-900/5"
                      />

                      {multiDeleteMode ? (
                        <button
                          type="button"
                          onClick={() => togglePhotoSelection(photo.id)}
                          aria-label={`Select photo ${photo.caption}`}
                          className="absolute inset-0 bg-slate-900/20 flex items-start justify-end p-2.5"
                        >
                          <span
                            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center ${
                              isDeleteSelected
                                ? 'bg-[#E11D48] border-[#E11D48] text-white'
                                : 'bg-white/90 border-white text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </span>
                        </button>
                      ) : sortMode ? (
                        <button
                          type="button"
                          onClick={() => toggleSortedSelection(photo.id)}
                          aria-pressed={isSortChecked}
                          aria-label={`Sort ${photo.caption}`}
                          className={`absolute inset-0 flex items-start justify-end p-2.5 transition-colors ${
                            isSortChecked ? 'bg-emerald-950/20' : 'bg-slate-900/10 hover:bg-slate-900/15'
                          }`}
                        >
                          <span
                            data-testid={`sort-checkbox-${photo.id}`}
                            className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shadow-sm transition-colors ${
                              isSortChecked
                                ? 'bg-[#059669] border-[#059669] text-white'
                                : 'bg-white/95 border-slate-400 text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </span>

                          {isSortChecked && (
                            <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                              <span className="w-11 h-11 rounded-full bg-[#059669]/95 text-white shadow-md flex items-center justify-center">
                                <Check className="w-6 h-6 stroke-[3]" />
                              </span>
                            </span>
                          )}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (longPressFiredRef.current) {
                                longPressFiredRef.current = false;
                                return;
                              }
                              setLightboxState({ index, mode: 'normal' });
                            }}
                            aria-label={`Open ${photo.caption}`}
                            className="absolute inset-0 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
                          />

                          {photo.sorted && (
                            <span
                              data-testid={`sorted-tick-${photo.id}`}
                              aria-label={`${photo.caption} sorted`}
                              className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
                            >
                              <span className="w-10 h-10 rounded-full bg-[#059669]/90 text-white shadow-md ring-2 ring-white/85 flex items-center justify-center">
                                <Check className="w-5 h-5 stroke-[3]" />
                              </span>
                            </span>
                          )}

                          {photo.hasHd && (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxState({ index, mode: 'hd' });
                              }}
                              aria-label={`Open ${photo.caption} in Full HD`}
                              title="Open in Full HD"
                              className="absolute top-2.5 left-2.5 z-20 h-8 px-2.5 rounded-full bg-slate-900/80 hover:bg-[#0D9488] text-white text-[11px] font-extrabold tracking-wide flex items-center justify-center backdrop-blur-xs transition-colors"
                            >
                              HD
                            </button>
                          )}
                        </>
                      )}

                      <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2 pointer-events-none flex items-center justify-between gap-1.5">
                        <p className="text-xs font-medium text-white truncate">{photo.caption}</p>
                        <div className="flex items-center gap-1 shrink-0">
                          {photo.sorted && !sortMode && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#059669] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              <Check className="w-3 h-3 stroke-[3]" />
                              <span>Sorted</span>
                            </span>
                          )}
                          {photo.isTwin && (
                            <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Twin
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {hasMorePhotos && (
                <div ref={loadMoreRef} className="pt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 24)}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 tabular-nums"
                  >
                    Show more ({sortedPhotos.length - visibleLimit} remaining)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit(sortedPhotos.length)}
                    className="min-h-[40px] rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 tabular-nums"
                  >
                    Show all ({sortedPhotos.length})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <LightboxModal
        photos={sortedPhotos}
        activeIndex={lightboxState.index}
        resolutionMode={lightboxState.mode}
        onChangeResolution={(mode) => setLightboxState((prev) => ({ ...prev, mode }))}
        onClose={() => setLightboxState({ index: null, mode: 'normal' })}
        onSelectIndex={(idx) => setLightboxState((prev) => ({ ...prev, index: idx }))}
      />

      <CameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />

      <ConfirmModal
        isOpen={Boolean(longPressDeletePhoto)}
        title="Delete Photo?"
        description={
          longPressDeletePhoto
            ? `Remove "${longPressDeletePhoto.caption}" from this laundry session?`
            : ''
        }
        confirmLabel="Delete Photo"
        onClose={() => setLongPressDeletePhoto(null)}
        onConfirm={() => {
          if (longPressDeletePhoto) {
            onDeletePhotos(session.id, [longPressDeletePhoto.id]);
          }
        }}
      />
    </section>
  );
}
