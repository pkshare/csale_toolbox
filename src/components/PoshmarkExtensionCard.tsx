import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Monitor,
  Puzzle,
  ShieldCheck,
} from 'lucide-react';
import { copyToClipboard } from '../lib/resaleHelpers';
import {
  CHROME_EXTENSION_ZIP_URL,
  subscribeExtensionDetected,
} from '../lib/poshmarkExtension';

interface PoshmarkExtensionCardProps {
  /** True when Poshmark is one of the user's active platforms */
  usesPoshmark?: boolean;
  /** Compact mode for embedding inside Step 3 */
  compact?: boolean;
}

export const PoshmarkExtensionCard: React.FC<PoshmarkExtensionCardProps> = ({
  usesPoshmark = true,
  compact = false,
}) => {
  const [extVersion, setExtVersion] = useState<string>('');
  const [expanded, setExpanded] = useState<boolean>(() => !compact && usesPoshmark);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    return subscribeExtensionDetected((ver) => {
      setExtVersion(ver);
      setExpanded(false);
    });
  }, []);

  const handleCopyExtensionsUrl = async () => {
    const ok = await copyToClipboard('chrome://extensions');
    if (ok) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  // TIER B: Quiet, calm green strip once installed!
  if (extVersion) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-950">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Poshmark Chrome Helper Connected (v{extVersion}) — 1-click photo &amp; text send is
              ready on Step 3!
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50"
          >
            <span>{expanded ? 'Hide Help' : 'Re-download / Help'}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {expanded && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/80 pt-2.5 text-xs text-emerald-900">
            <span>
              Need to install on another computer or update? Download the latest zip and click
              Reload on <code>chrome://extensions</code>.
            </span>
            <a
              href={CHROME_EXTENSION_ZIP_URL}
              download="csale-poshmark-helper.zip"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Latest (.zip)</span>
            </a>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
            <Puzzle className="h-5 w-5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-bold text-stone-950">
                Optional PC Speed-Up: Poshmark Chrome Helper
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                <Monitor className="h-3 w-3" />
                PC / Mac Chrome
              </span>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Send your synced photos, title, description, brand, and asking price straight into{' '}
              <strong>Poshmark.com</strong> with <strong>1 click</strong>—skipping manual
              downloads and copy-paste. Always lets you review and click <strong>List</strong>{' '}
              yourself!
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
        >
          <span>{expanded ? 'Hide 4-Step Setup' : 'See 4-Step Setup (2 min)'}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {!expanded && (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={CHROME_EXTENSION_ZIP_URL}
            download="csale-poshmark-helper.zip"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Chrome Helper (.zip)</span>
          </a>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            How to Install (4 Quick Steps)
          </button>
        </div>
      )}

      {expanded && (
        <div className="space-y-3 border-t border-stone-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={CHROME_EXTENSION_ZIP_URL}
              download="csale-poshmark-helper.zip"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              <Download className="h-4 w-4" />
              <span>1. Download Chrome Helper (.zip)</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopyExtensionsUrl()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedUrl ? 'Copied chrome://extensions!' : 'Copy chrome://extensions'}</span>
            </button>
          </div>

          <ol className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-700 list-decimal list-inside">
            <li>
              Click <strong>Download Chrome Helper (.zip)</strong> above.
            </li>
            <li>
              Open your <strong>Downloads</strong> folder and <strong>unzip</strong>{' '}
              <code>csale-poshmark-helper.zip</code> (Windows: right-click →{' '}
              <strong>Extract All</strong>; Mac: double-click the zip file).
            </li>
            <li>
              Open a new tab in <strong>Google Chrome</strong>, paste{' '}
              <code>chrome://extensions</code> into the address bar, press <strong>Enter</strong>,
              and turn on <strong>Developer mode</strong> (switch in the top-right corner).
            </li>
            <li>
              Click <strong>Load unpacked</strong> (top-left) and select the unzipped{' '}
              <strong>csale-poshmark-helper</strong> folder—then refresh this page!
            </li>
          </ol>

          <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 text-[11px] text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              <strong>Safe &amp; Private:</strong> Runs 100% locally in your Chrome browser, only
              works on Closet Sale Toolbox and Poshmark.com, and <strong>never</strong> clicks
              &ldquo;List&rdquo; automatically.
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
