import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';

export function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, isMobile, dismissed, install, dismiss } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || dismissed) return null;
  if (!isInstallable && !isMobile && !isIOS) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div
        role="region"
        aria-label="Install Judmi Pressing app"
        className="bg-white border-b border-teal-100 px-4 py-2.5 shadow-2xs"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">
                Install Judmi Pressing App
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                Add to your home screen for quick one-tap access
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install banner"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <BrandLogo size="md" />
                <div>
                  <h2 id="pwa-guide-title" className="text-base font-bold text-slate-900">
                    Install Judmi Pressing
                  </h2>
                  <p className="text-xs text-slate-500">Add to your home screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 bg-slate-50 rounded-xl p-4 border border-slate-100">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#0D9488]">1.</span>
                  <span>
                    Tap the <Share className="inline w-4 h-4 text-[#0D9488] mx-0.5" />{' '}
                    <strong>Share</strong> icon in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#0D9488]">2.</span>
                  <span>
                    Scroll down and select <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#0D9488]">3.</span>
                  <span>
                    Tap <strong>Add</strong> in the top-right corner to install.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 bg-slate-50 rounded-xl p-4 border border-slate-100">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#0D9488]">1.</span>
                  <span>Open your browser menu (⋮ or address bar install icon).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#0D9488]">2.</span>
                  <span>
                    Tap <strong>Install App</strong> or <strong>Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-bold text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
