import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveNavTab } from '../types';

interface ScriptLine {
  caption: string;
  spoken: string;
}

interface GuideChunk {
  kind: 'overview' | 'detail';
  label: string;
  duration: string;
  title: string;
  takeaway: string;
  lines: ScriptLine[];
  prompt: {
    spoken: string;
    question: string;
    primaryLabel: string;
    primaryAction: 'nextChunk' | 'nextSection' | 'goStart';
    secondaryLabel: string;
    secondaryAction: 'nextSection' | 'replaySection' | 'goStart';
  };
}

interface GuideSection {
  short: string;
  fullTitle: string;
  chunks: GuideChunk[];
}

const STORAGE_COLLAPSE_KEY = 'csale_coach_bar_state_v1';

const SECTIONS: GuideSection[] = [
  {
    short: '1. How It Works',
    fullTitle: 'How Your Closet Sale Toolbox Works',
    chunks: [
      {
        kind: 'overview',
        label: '20s Overview',
        duration: '~20 sec',
        title: 'Everything You Need to Sell Clothes — Synced on iPhone & PC',
        takeaway:
          'Start on your iPhone in front of your closet, pause anytime, and pick up right where you left off on your PC (or vice versa).',
        lines: [
          {
            caption:
              'Welcome! This toolbox turns selling your clothes online into a calm, step-by-step routine—with zero coding, zero installs, and your progress automatically saved between your iPhone and your PC.',
            spoken:
              'Welcome! This toolbox turns selling your clothes online into a calm, step-by-step routine, with zero coding, zero installs, and your progress automatically saved between your iPhone and your computer.',
          },
          {
            caption:
              'You stay 100% in charge of your prices, photos, and what gets posted—nothing ever posts live or messages a buyer without you tapping Send yourself.',
            spoken:
              'You stay one hundred percent in charge of your prices, your photos, and what gets posted. Nothing ever posts live or messages a buyer without you tapping send yourself.',
          },
        ],
        prompt: {
          spoken:
            'Would you like more details on how PC and iPhone work together, or should we move on to your First Batch?',
          question:
            'Do you want more details on how PC & iPhone work together, or move on to First Batch?',
          primaryLabel: 'Yes — Give Me More Details',
          primaryAction: 'nextChunk',
          secondaryLabel: 'Move On →',
          secondaryAction: 'nextSection',
        },
      },
      {
        kind: 'detail',
        label: 'Detail · PC vs iPhone',
        duration: '~30 sec',
        title: 'Using Your iPhone in the Closet & Your PC at the Desk',
        takeaway:
          'Use iPhone for snapping photos and 1-tap pasting into Poshmark, eBay, Depop, or Mercari apps; use PC whenever you want a bigger screen for pricing or CSV exports.',
        lines: [
          {
            caption:
              'On your iPhone, tap "+ Add Item" to snap up to 4 quick reference photos straight from your camera or photo library, check off the 6-shot Photo Coach list, and use big 1-tap Copy buttons to paste titles and descriptions directly into your selling apps.',
            spoken:
              'On your iPhone, tap add item to snap up to four quick reference photos straight from your camera, check off the quick six-shot photo list, and use big one-tap copy buttons to paste titles and descriptions directly into your selling apps.',
          },
          {
            caption:
              'On your PC, you get a roomy closet dashboard to compare prices, spot smart bundles, download a spreadsheet CSV, and install our optional 1-click Poshmark & Vinted Chrome Helpers from the Platforms tab to send photos and text straight into your listing pages.',
            spoken:
              'On your computer, you get a roomy closet dashboard to compare prices, spot smart bundles, download a spreadsheet, and install our optional one-click Poshmark and Vinted Chrome Helpers from the Platforms tab to send photos and text straight into your listing pages.',
          },
          {
            caption:
              'Because every edit saves and syncs automatically when you sign in with Google, you can snap photos on your phone while typing measurements on your laptop without overwriting each other.',
            spoken:
              'Because every edit saves and syncs automatically when you sign in with Google, you can snap photos on your phone while typing measurements on your laptop without overwriting each other.',
          },
        ],
        prompt: {
          spoken: 'That wraps up How It Works! Ready to move on to Section 2: Your First Batch?',
          question: 'Ready to move on to Section 2: Selling Your First 5–10 Items?',
          primaryLabel: 'Move On →',
          primaryAction: 'nextSection',
          secondaryLabel: '↺ Replay Section 1',
          secondaryAction: 'replaySection',
        },
      },
    ],
  },
  {
    short: '2. First Batch',
    fullTitle: 'First Usage (Your First 5–10 Items)',
    chunks: [
      {
        kind: 'overview',
        label: '20s Overview',
        duration: '~20 sec',
        title: 'Start Small — Just Pick 5 to 10 Pieces First!',
        takeaway:
          'Don’t tackle your whole closet on Day 1. Getting your first 5 items prepped and listed builds instant momentum!',
        lines: [
          {
            caption:
              'For your very first session, skip the whole closet and pick just 5 to 10 pieces you’d love to sell first.',
            spoken:
              'For your very first session, skip the whole closet and pick just five to ten pieces you would love to sell first.',
          },
          {
            caption:
              'Pick your best 1–2 platforms in the Platforms tab (hard cap of 3 ever), add your clothes in My Closet, set your prices and private floor price, and copy-paste your ready listings into your selling app!',
            spoken:
              'Pick your best one or two platforms in the Platforms tab, add your clothes in My Closet, set your prices and your private floor price, and copy-paste your ready listings right into your selling app.',
          },
        ],
        prompt: {
          spoken:
            'Would you like step-by-step details for your First Batch, or should we move on to Free AI Prompts and the optional AI Key?',
          question:
            'Want step-by-step details for your First Batch, or move on to AI Prompts & Key?',
          primaryLabel: 'Yes — Give Me More Details',
          primaryAction: 'nextChunk',
          secondaryLabel: 'Move On →',
          secondaryAction: 'nextSection',
        },
      },
      {
        kind: 'detail',
        label: 'Detail · Step by Step',
        duration: '~30 sec',
        title: 'From Closet Hanger to Live Listing in 3 Calm Steps',
        takeaway:
          'Tap any amber chip in "Check Before Posting" to jump straight to a missing size, measurement, or price before you copy into your selling app.',
        lines: [
          {
            caption:
              'Step 1: Open Platforms and pick just 1 or 2 selling apps (like Poshmark for easiest flat-rate shipping, or eBay for lower fees and high brand search demand).',
            spoken:
              'Step one: open the Platforms tab and pick just one or two selling apps, like Poshmark for the easiest flat-rate shipping, or eBay for lower fees and strong brand search demand.',
          },
          {
            caption:
              'Step 2: In My Closet, tap "+ Add Item" and snap bright daylight photos—especially the brand tag and fabric care tag, since real linen, wool, or cashmere boosts value fast.',
            spoken:
              'Step two: in My Closet, tap add item and snap bright daylight photos, especially the brand tag and fabric care tag, since natural fabrics like linen, wool, or cashmere boost value fast.',
          },
          {
            caption:
              'Step 3: Check the live fee calculator to approve your asking price and private floor price, then open Step 3 ("Copy & Post") and tap 1-Tap Copy to paste into your iPhone selling app!',
            spoken:
              'Step three: check the live fee calculator to approve your asking price and private floor price, then open Step three, Copy and Post, and tap one-tap copy to paste right into your iPhone selling app!',
          },
        ],
        prompt: {
          spoken:
            'Ready to move on to Section 3: Free AI Prompts and the optional Personal AI Key?',
          question: 'Ready for Section 3: Free AI Prompts & Optional Personal AI Key?',
          primaryLabel: 'Move On →',
          primaryAction: 'nextSection',
          secondaryLabel: '↺ Replay Section 2',
          secondaryAction: 'replaySection',
        },
      },
    ],
  },
  {
    short: '3. AI Prompts & Key',
    fullTitle: 'Free AI Prompts + Optional 1-Tap AI Key',
    chunks: [
      {
        kind: 'overview',
        label: '20s Overview',
        duration: '~20 sec',
        title: 'Two Ways to Use AI — 100% Free Prompts or 1-Tap Auto-Fill',
        takeaway:
          'You never have to pay for AI or set up a key unless you want to! Free copy-paste prompts are built into every step.',
        lines: [
          {
            caption:
              'Every step in this toolbox includes a ready-made "Copy Free AI Prompt" button that already fills in your item details—just paste it into Gemini, ChatGPT, or Claude for free!',
            spoken:
              'Every step in this toolbox includes a ready-made Copy Free AI Prompt button that already fills in your item details. Just paste it into Gemini, ChatGPT, or Claude for free!',
          },
          {
            caption:
              'And if you ever want to streamline even further with 1-tap automatic photo reading and listing drafting right inside this app, the AI & Prompts tab walks you through adding your own free Google Gemini API key in two minutes.',
            spoken:
              'And if you ever want to streamline even further with one-tap automatic photo reading and listing drafting right inside this app, the AI and Prompts tab walks you through adding your own free Google Gemini API key in two minutes.',
          },
        ],
        prompt: {
          spoken:
            'Would you like details on how your optional AI key stays private, or move on to Offers and Everyday Selling?',
          question:
            'Want details on how the optional AI key stays private, or move on to Everyday Selling?',
          primaryLabel: 'Yes — Give Me More Details',
          primaryAction: 'nextChunk',
          secondaryLabel: 'Move On →',
          secondaryAction: 'nextSection',
        },
      },
      {
        kind: 'detail',
        label: 'Detail · Key Privacy',
        duration: '~30 sec',
        title: 'How Your Optional Personal AI Key Works Safely',
        takeaway:
          'Your personal AI key stays strictly on this device—never stored on our servers and never shared with anyone else.',
        lines: [
          {
            caption:
              'In the AI & Prompts tab, tap "Open Google AI Studio", click Create API Key, copy the code starting with AIza, and paste it into the Test & Save box.',
            spoken:
              'In the AI and Prompts tab, tap Open Google AI Studio, click Create API Key, copy the key, and paste it into the Test and Save box.',
          },
          {
            caption:
              'Once saved, tapping "Auto-Fill With AI" on any item sends your photos directly from your browser to Google Gemini—filling in brand, color, realistic price bands, title, description, and keywords in seconds!',
            spoken:
              'Once saved, tapping Auto-Fill With AI on any item sends your photos directly from your browser to Google Gemini, filling in brand, color, realistic price bands, title, description, and keywords in seconds.',
          },
          {
            caption:
              'Your key stays private on this device only (tap Copy My Saved Key if you also want it on your other device), you can remove it in one click anytime, and nothing is ever posted live until you review it yourself.',
            spoken:
              'Your key stays private on this device only, you can remove it in one click anytime, and nothing is ever posted live until you review it yourself.',
          },
        ],
        prompt: {
          spoken:
            'Ready for the final section: Handling Buyer Offers, Shipping, and Repeat Batches?',
          question: 'Ready for Section 4: Offers, Shipping & Repeat Batches?',
          primaryLabel: 'Move On →',
          primaryAction: 'nextSection',
          secondaryLabel: '↺ Replay Section 3',
          secondaryAction: 'replaySection',
        },
      },
    ],
  },
  {
    short: '4. Offers & Repeat',
    fullTitle: 'Subsequent Usages (Offers, Shipping & Fast Batches)',
    chunks: [
      {
        kind: 'overview',
        label: '20s Overview',
        duration: '~20 sec',
        title: 'Your Fast Everyday Selling Routine',
        takeaway:
          'After Batch 1, your platforms and defaults are remembered—so repeat batches and buyer offers take seconds!',
        lines: [
          {
            caption:
              'Once your first batch is live, repeat batches are super quick: drop in 5 new items, check your smart bundle spotter for low-dollar basics, and copy-paste straight into your apps.',
            spoken:
              'Once your first batch is live, repeat batches are super quick. Add five new items, check the bundle spotter for everyday basics, and copy-paste straight into your apps.',
          },
          {
            caption:
              'Whenever a buyer sends an offer on your iPhone, open Offers & Sold to see your net payout against your private floor price, copy a polite reply, and log the sale when it closes!',
            spoken:
              'Whenever a buyer sends an offer on your iPhone, open Offers and Sold to see your real take-home payout against your private floor price, copy a polite reply, and log the sale when it closes!',
          },
        ],
        prompt: {
          spoken:
            'You are all set! Would you like to replay from Section 1 or jump straight into your closet?',
          question: '🎉 You’re all set! Replay from the beginning or explore any section above.',
          primaryLabel: '↺ Replay From Section 1',
          primaryAction: 'goStart',
          secondaryLabel: '↺ Replay Section 4',
          secondaryAction: 'replaySection',
        },
      },
    ],
  },
];

const AVOID_ROBOTIC_RE =
  /(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox|eSpeak|Microsoft David|Microsoft Zira|Microsoft Mark)/i;

function scoreVoice(v: SpeechSynthesisVoice): number {
  const name = v.name || '';
  const lang = v.lang || '';
  if (!/^en/i.test(lang)) return -500;
  if (AVOID_ROBOTIC_RE.test(name)) return -100;
  let score = /en[-_]US/i.test(lang) ? 20 : 10;
  if (/Online \(Natural\)|Natural|Neural/i.test(name)) score += 105;
  else if (/\(Premium\)|Siri/i.test(name)) score += 95;
  else if (/Google US English|Google UK English/i.test(name)) score += 88;
  else if (/\(Enhanced\)/i.test(name)) score += 82;
  else if (/(Samantha|Karen|Moira|Tessa|Serena|Daniel|Nicky|Allison|Ava|Zoe)/i.test(name))
    score += 45;
  if (v.localService === false) score += 8;
  return score;
}

function readStoredExpanded(): boolean | null {
  try {
    const v = window.localStorage.getItem(STORAGE_COLLAPSE_KEY);
    if (v === 'collapsed') return false;
    if (v === 'expanded') return true;
    return null;
  } catch {
    return null;
  }
}

function writeStoredExpanded(expanded: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_COLLAPSE_KEY, expanded ? 'expanded' : 'collapsed');
  } catch {
    // ignore storage quota / private mode errors
  }
}

function isLikelyTouchMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  );
}

interface NarratedCoachBarProps {
  defaultExpanded: boolean;
  activeTab: ActiveNavTab;
}

export const NarratedCoachBar: React.FC<NarratedCoachBarProps> = ({
  defaultExpanded,
  activeTab,
}) => {
  const [hasStoredPref, setHasStoredPref] = useState<boolean>(() => readStoredExpanded() !== null);
  const [expanded, setExpanded] = useState<boolean>(() => {
    const stored = readStoredExpanded();
    return stored !== null ? stored : defaultExpanded;
  });
  const [showIphoneTip, setShowIphoneTip] = useState<boolean>(() => isLikelyTouchMobile());

  const [secIdx, setSecIdx] = useState(0);
  const [chunkIdx, setChunkIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState(-1);
  const [awaitingChoice, setAwaitingChoice] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedURI, setSelectedURI] = useState('');
  const [statusText, setStatusText] = useState('');

  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const stallGuardRef = useRef<number | null>(null);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Refs prevent stale closures inside onvoiceschanged, timers, and speech callbacks
  const selectedURIRef = useRef(selectedURI);
  selectedURIRef.current = selectedURI;
  const voicesRef = useRef<SpeechSynthesisVoice[]>(voices);
  voicesRef.current = voices;
  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;

  const section = SECTIONS[secIdx];
  const chunk = section.chunks[chunkIdx];

  // If the user has not explicitly saved a preference yet and items load (>0), collapse quietly
  useEffect(() => {
    if (!hasStoredPref && !isPlaying && !defaultExpanded) {
      setExpanded(false);
    }
  }, [defaultExpanded, hasStoredPref, isPlaying]);

  const stopAll = () => {
    seqRef.current += 1;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    if (stallGuardRef.current !== null) {
      window.clearTimeout(stallGuardRef.current);
      stallGuardRef.current = null;
    }
    utterRef.current = null;
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (synth && (synth.speaking || synth.pending)) {
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    }
    setStatusText('');
  };

  useEffect(() => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    const load = () => {
      if (!synth) return;
      const en = (synth.getVoices() || [])
        .filter((v) => /^en/i.test(v.lang || ''))
        .sort((a, b) => scoreVoice(b) - scoreVoice(a));
      voicesRef.current = en;
      setVoices(en);
      // Use ref so user-selected voices are never overwritten when onvoiceschanged fires later
      if (en.length && !selectedURIRef.current) {
        selectedURIRef.current = en[0].voiceURI;
        setSelectedURI(en[0].voiceURI);
      }
    };

    if (synth) {
      load();
      synth.onvoiceschanged = load;
    }
    const t = window.setTimeout(load, 350);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopAll();
        setIsPlaying(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (synth && synth.onvoiceschanged === load) {
        synth.onvoiceschanged = null;
      }
      stopAll();
    };
  }, []);

  const toggleExpanded = (next: boolean) => {
    setExpanded(next);
    setHasStoredPref(true);
    writeStoredExpanded(next);
  };

  const speakOne = (text: string, onDone: () => void, fromUserGesture = false) => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    const seq = ++seqRef.current;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    if (stallGuardRef.current !== null) {
      window.clearTimeout(stallGuardRef.current);
      stallGuardRef.current = null;
    }

    if (!voiceOnRef.current || !synth) {
      setStatusText('Captions mode');
      const ms = Math.max(2500, Math.round((text.split(/\s+/).length / 2.6) * 1000));
      timerRef.current = window.setTimeout(() => {
        if (seq === seqRef.current) onDone();
      }, ms);
      return;
    }

    const needsCancel = synth.speaking || synth.pending;
    if (needsCancel) {
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    }

    const startNow = (chosen: SpeechSynthesisVoice | undefined, isFallback: boolean) => {
      if (seq !== seqRef.current) return;
      const u = new SpeechSynthesisUtterance(text);
      utterRef.current = u;
      if (chosen) {
        u.voice = chosen;
        u.lang = chosen.lang || 'en-US';
      } else {
        u.lang = 'en-US';
      }
      u.rate = 0.98;

      let started = false;
      let done = false;

      const clearGuards = () => {
        if (watchdogRef.current !== null) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
        if (stallGuardRef.current !== null) {
          window.clearTimeout(stallGuardRef.current);
          stallGuardRef.current = null;
        }
      };

      const finish = () => {
        if (done || seq !== seqRef.current) return;
        done = true;
        clearGuards();
        utterRef.current = null;
        onDone();
      };

      const fallbackOrTimer = () => {
        if (done || seq !== seqRef.current) return;
        clearGuards();
        if (!isFallback) {
          const local = voicesRef.current.find(
            (v) => v.localService && v.voiceURI !== chosen?.voiceURI
          );
          if (local) {
            try {
              synth.cancel();
            } catch {
              // ignore
            }
            selectedURIRef.current = local.voiceURI;
            setSelectedURI(local.voiceURI);
            timerRef.current = window.setTimeout(() => startNow(local, true), 90);
            return;
          }
        }
        done = true;
        setStatusText('Captions mode');
        const ms = Math.max(2600, Math.round((text.split(/\s+/).length / 2.6) * 1000));
        timerRef.current = window.setTimeout(() => {
          if (seq === seqRef.current) onDone();
        }, ms);
      };

      // Guard if speech engine never fires onstart
      watchdogRef.current = window.setTimeout(() => {
        if (!started && !done && seq === seqRef.current) fallbackOrTimer();
      }, 1700);

      u.onstart = () => {
        if (seq !== seqRef.current) return;
        started = true;
        if (watchdogRef.current !== null) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
        setStatusText(`Speaking (${(chosen?.name || 'Voice').slice(0, 20)})`);
        // Guard against Chrome's ~15s speech synthesis stall where onend never fires
        const maxMs = Math.max(10000, Math.round((text.split(/\s+/).length / 1.35) * 1000) + 4500);
        stallGuardRef.current = window.setTimeout(() => {
          if (!done && seq === seqRef.current) {
            try {
              synth.cancel();
            } catch {
              // ignore
            }
            finish();
          }
        }, maxMs);
      };

      u.onend = () => {
        finish();
      };

      u.onerror = (ev) => {
        if (done || seq !== seqRef.current) return;
        if (ev.error === 'canceled' || ev.error === 'interrupted') return;
        fallbackOrTimer();
      };

      try {
        if (synth.paused) synth.resume();
        synth.speak(u);
      } catch {
        fallbackOrTimer();
      }
    };

    const currentVoices = voicesRef.current;
    const chosen =
      currentVoices.find((v) => v.voiceURI === selectedURIRef.current) || currentVoices[0];

    // CRITICAL for iOS Safari: always speak synchronously on direct user click or when idle!
    if (fromUserGesture || !needsCancel) {
      startNow(chosen, false);
    } else {
      timerRef.current = window.setTimeout(() => startNow(chosen, false), 60);
    }
  };

  const playChunkFrom = (sIdx: number, cIdx: number, lIdx: number, fromUserGesture = true) => {
    const ch = SECTIONS[sIdx].chunks[cIdx];
    setAwaitingChoice(false);
    setIsPlaying(true);

    const step = (idx: number, isGesture: boolean) => {
      if (idx >= ch.lines.length) {
        setIsPlaying(false);
        setActiveLineIdx(-1);
        setAwaitingChoice(true);
        speakOne(
          ch.prompt.spoken,
          () => setStatusText('Waiting for your choice'),
          false
        );
        return;
      }
      setActiveLineIdx(idx);
      speakOne(
        ch.lines[idx].spoken,
        () => {
          const expectedSeq = seqRef.current;
          timerRef.current = window.setTimeout(() => {
            if (expectedSeq !== seqRef.current) return;
            step(idx + 1, false);
          }, 220);
        },
        isGesture
      );
    };

    step(lIdx, fromUserGesture);
  };

  const goTo = (sIdx: number, cIdx: number, autoPlay: boolean) => {
    stopAll();
    setSecIdx(sIdx);
    setChunkIdx(cIdx);
    setAwaitingChoice(false);
    setActiveLineIdx(autoPlay ? 0 : -1);
    setIsPlaying(autoPlay);
    if (autoPlay) playChunkFrom(sIdx, cIdx, 0, true);
  };

  const handleAction = (action: 'nextChunk' | 'nextSection' | 'replaySection' | 'goStart') => {
    if (action === 'nextChunk' && chunkIdx < section.chunks.length - 1) {
      goTo(secIdx, chunkIdx + 1, true);
    } else if (action === 'nextSection' && secIdx < SECTIONS.length - 1) {
      goTo(secIdx + 1, 0, true);
    } else if (action === 'replaySection') {
      goTo(secIdx, 0, true);
    } else {
      goTo(0, 0, true);
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      stopAll();
    } else {
      playChunkFrom(secIdx, chunkIdx, activeLineIdx >= 0 ? activeLineIdx : 0, true);
    }
  };

  const handleToggleVoice = (nextOn: boolean) => {
    voiceOnRef.current = nextOn;
    setVoiceOn(nextOn);
    if (!nextOn) {
      stopAll();
      setIsPlaying(false);
      setActiveLineIdx(-1);
    }
  };

  const collapsedPrompt = isPlaying
    ? `${statusText || 'Playing'}: ${section.short} — ${chunk.title}`
    : awaitingChoice
      ? `Waiting for your choice in ${section.short} — tap Open Guide`
      : activeTab === 'platforms'
        ? 'Need help picking 1–2 platforms? Play the 20s coach.'
        : activeTab === 'offers'
          ? 'Got a buyer offer? Listen to the 20s selling & reply routine.'
          : activeTab === 'prompts'
            ? 'Free copy-paste prompts vs. optional AI key — 20s overview.'
            : 'New here? Listen to the 20s overview anytime without leaving your closet.';

  if (!expanded) {
    return (
      <section
        aria-label="Narrated Quick Guide"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-2xs"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              isPlaying
                ? 'bg-emerald-800 text-white hover:bg-emerald-900'
                : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : '20s Guide'}</span>
          </button>
          <p className="truncate text-xs text-stone-600">{collapsedPrompt}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isPlaying && (
            <button
              type="button"
              onClick={() => handleToggleVoice(!voiceOn)}
              title={voiceOn ? 'Mute voice' : 'Turn voice on'}
              aria-label={voiceOn ? 'Mute voice' : 'Turn voice on'}
              className="rounded-lg border border-stone-200 bg-stone-50 p-1.5 text-stone-600 hover:bg-stone-100"
            >
              {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleExpanded(true)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <span>Open Guide</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Narrated Quick Guide"
      className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            <Headphones className="h-3.5 w-3.5" />
            <span>Narrated Quick Coach</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-stone-950">
            Interactive 20-Second Walkthrough
          </h2>
          <p className="text-xs text-stone-600">
            Starts with a <strong>20-second overview</strong> of each section and pauses to ask if you want more details or want to move on.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {statusText && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
              ● {statusText}
            </span>
          )}
          <button
            type="button"
            onClick={() => toggleExpanded(false)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <span>Collapse</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-y border-stone-100 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pause' : `Play ${chunk.label}`}
          </button>
          <button
            type="button"
            onClick={() => goTo(0, 0, true)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={voiceOn}
              onChange={(e) => handleToggleVoice(e.target.checked)}
            />
            <span>Voice</span>
          </label>
          {voices.length > 0 && (
            <select
              aria-label="Choose narrator voice"
              value={selectedURI}
              onChange={(e) => {
                selectedURIRef.current = e.target.value;
                setSelectedURI(e.target.value);
              }}
              className="max-w-[190px] truncate rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
            >
              {voices.slice(0, 15).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {scoreVoice(v) >= 85 ? '★ ' : ''}
                  {v.name.replace(/Microsoft | Online \(Natural\)/g, '')}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveLineIdx(-1);
              speakOne(
                'Hi! Welcome to your Closet Sale Toolbox. Let us take a quick tour at your own pace.',
                () => setStatusText(''),
                true
              );
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Test
          </button>
        </div>
      </div>

      {/* 4 Section Selector Pills */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SECTIONS.map((s, idx) => (
          <button
            key={s.short}
            type="button"
            onClick={() => goTo(idx, 0, true)}
            className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
              idx === secIdx
                ? 'border-emerald-800 bg-emerald-800 text-white'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
            }`}
          >
            {s.short}
          </button>
        ))}
      </div>

      {/* Active Script */}
      <div className="rounded-xl border border-stone-200 bg-[#faf8f5] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-900">{chunk.title}</h3>
          <span className="shrink-0 font-mono text-[11px] text-stone-500">{chunk.duration}</span>
        </div>
        <div className="space-y-1.5">
          {chunk.lines.map((line, i) => (
            <button
              key={i}
              type="button"
              onClick={() => playChunkFrom(secIdx, chunkIdx, i, true)}
              className={`block w-full text-left rounded-lg px-3 py-2 text-xs sm:text-sm leading-relaxed transition ${
                i === activeLineIdx
                  ? 'border-l-4 border-emerald-700 bg-emerald-50 font-medium text-stone-900'
                  : 'text-stone-600 hover:bg-white'
              }`}
            >
              {line.caption}
            </button>
          ))}
        </div>
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700">
          <strong className="text-emerald-900">Key takeaway:</strong> {chunk.takeaway}
        </div>
      </div>

      {/* Interactive Checkpoint Prompt */}
      {awaitingChoice && (
        <div className="rounded-xl border-2 border-emerald-700 bg-emerald-50/70 p-4 space-y-3">
          <div className="text-sm font-bold text-emerald-950">💬 {chunk.prompt.question}</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleAction(chunk.prompt.primaryAction)}
              className="min-h-[40px] rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              {chunk.prompt.primaryLabel}
            </button>
            <button
              type="button"
              onClick={() => handleAction(chunk.prompt.secondaryAction)}
              className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              {chunk.prompt.secondaryLabel}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible iPhone Home Screen Tip */}
      <div className="rounded-xl border border-stone-200 bg-stone-50/80 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setShowIphoneTip((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-stone-700"
        >
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-emerald-800" />
            <span>iPhone Tip: Add this to your Home Screen next to Poshmark &amp; eBay</span>
          </span>
          {showIphoneTip ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-stone-500" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-stone-500" />
          )}
        </button>
        {showIphoneTip && (
          <p className="mt-2 text-xs leading-relaxed text-stone-600">
            Open this site in <strong>Safari on your iPhone</strong> → tap the{' '}
            <strong>Share</strong> button (square with an arrow pointing up) → tap{' '}
            <strong>"Add to Home Screen"</strong>. It sits on your iPhone like a regular app so
            switching between here and Poshmark/eBay/Depop/Mercari takes one swipe!
          </p>
        )}
      </div>
    </section>
  );
};
