import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mic, Square, Sparkles, ThumbsUp, AlertTriangle, Check, RotateCcw, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, PhotoUpload } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const ISSUE_TYPES = [
  'Waterlogging',
  'Overflowing Bin',
  'Odor',
  'Supplies',
  'Plumbing',
  'Unclean Surface',
  'Hazardous',
  'Litter',
];

const VOICE_LANGS = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'gu-IN', label: 'ગુજરાતી' },
];

function analyzePhotoDemo(dataUrl, callback) {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 64, 64);
    const { data } = ctx.getImageData(0, 0, 64, 64);
    let totalLum = 0;
    let sumSq = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      totalLum += lum;
      sumSq += lum * lum;
    }
    const n = data.length / 4;
    const mean = totalLum / n;
    const variance = sumSq / n - mean * mean;
    const isDark = mean < 45;
    const isBlurry = variance < 180;
    callback({
      isDark,
      isBlurry,
      suggestedCategory: isDark ? 'Plumbing' : 'Waterlogging',
    });
  };
  img.src = dataUrl;
}

export function CampusReport() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const zones = dataService.getZones();
  const initialZone = searchParams.get('zoneId') || localStorage.getItem('iswachh_last_zone') || zones[0]?.id || '';

  const [zoneId, setZoneId] = useState(initialZone);
  const [category, setCategory] = useState(ISSUE_TYPES[0]);
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState('');
  const [aiCheck, setAiCheck] = useState(null);

  // Voice state
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [showReview, setShowReview] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const recognitionRef = useRef(null);
  const timerRef = useRef(null);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const duplicate = dataService.findOpenDuplicate(zoneId, category);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      recognitionRef.current?.stop?.();
    };
  }, []);

  const handlePhotoChange = (dataUrl) => {
    setPhoto(dataUrl);
    if (!dataUrl) {
      setAiCheck(null);
      return;
    }
    analyzePhotoDemo(dataUrl, (res) => setAiCheck(res));
  };

  const startRecording = () => {
    if (!SpeechRecognition) {
      setVoiceError('Voice input is not supported in this browser. Please type your description.');
      return;
    }
    setVoiceError('');
    setLiveTranscript('');
    setReviewText('');
    setShowReview(false);
    setSeconds(0);

    const rec = new SpeechRecognition();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = true;

    let finalAcc = '';
    rec.onstart = () => {
      setRecording(true);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    };

    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          finalAcc += `${text} `;
        } else {
          interim += text;
        }
      }
      const combined = `${finalAcc}${interim}`.trim();
      setLiveTranscript(combined);
      setReviewText(combined);
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed') setVoiceError('Microphone permission denied. Please allow mic access.');
      else if (e.error === 'no-speech') setVoiceError('No speech detected. Please try again.');
      else if (e.error === 'network') setVoiceError('No internet connection for voice recognition.');
      else setVoiceError('Voice recording stopped unexpectedly.');
      stopRecording();
    };

    rec.onend = () => {
      clearInterval(timerRef.current);
      setRecording(false);
      if (finalAcc.trim() || liveTranscript.trim()) {
        setShowReview(true);
      }
    };

    recognitionRef.current = rec;
    rec.start();
  };

  const stopRecording = () => {
    clearInterval(timerRef.current);
    recognitionRef.current?.stop?.();
    setRecording(false);
    if (liveTranscript.trim() || reviewText.trim()) {
      setShowReview(true);
    }
  };

  const handleUpvote = () => {
    if (!duplicate) return;
    dataService.upvoteComplaint(duplicate.id, user);
    showToast('Added +1 to existing complaint!', 'success');
    navigate('/campus/complaints');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (duplicate) return;
    const zone = zones.find((z) => z.id === zoneId);
    dataService.createComplaint(
      {
        title: `${category} at ${zone?.name || zoneId}`,
        zoneId,
        block: zone?.block || 'Block A',
        category,
        description,
        photo,
        voiceLanguage: voiceLang,
      },
      user
    );
    showToast('Complaint submitted successfully!', 'success');
    navigate('/campus/complaints');
  };

  const formatTimer = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <AppShell title={t('nav.report')}>
      <div className="max-w-xl mx-auto space-y-5">
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Location</label>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.block} • {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Issue Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {ISSUE_TYPES.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {duplicate && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                <div className="flex items-start gap-2 text-[#D97706]">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold">Already reported ({duplicate.id})</p>
                    <p className="text-xs text-slate-700">
                      {duplicate.title} is currently <strong>{duplicate.status}</strong>.
                    </p>
                  </div>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={handleUpvote}>
                  <ThumbsUp className="w-4 h-4 text-[#047857]" /> +1 Support ({duplicate.upvotes || 1})
                </Button>
              </div>
            )}

            <PhotoUpload value={photo} onChange={handlePhotoChange} label="Photo (Optional)" />

            {aiCheck && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                    <Sparkles className="w-4 h-4" /> AI check (demo)
                  </span>
                  <Badge tone={aiCheck.isDark || aiCheck.isBlurry ? 'warning' : 'success'}>
                    {aiCheck.isDark ? 'Very dark image' : aiCheck.isBlurry ? 'Blurry image' : 'Clear photo'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600">
                  Suggested category: <strong>{aiCheck.suggestedCategory}</strong>
                </p>
              </div>
            )}

            {/* Voice Input Section */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">Voice Input Language</span>
                <div className="flex gap-1.5">
                  {VOICE_LANGS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      disabled={recording}
                      onClick={() => setVoiceLang(l.code)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                        voiceLang === l.code ? 'bg-[#047857] text-white' : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {!recording ? (
                <Button type="button" variant="secondary" size="sm" onClick={startRecording} className="w-full">
                  <Mic className="w-4 h-4 text-[#047857]" /> Start Voice Recording
                </Button>
              ) : (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#DC2626]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] animate-ping" />
                      Recording ({formatTimer(seconds)})
                    </span>
                    <Button type="button" variant="danger" size="sm" onClick={stopRecording}>
                      <Square className="w-3.5 h-3.5" /> Stop
                    </Button>
                  </div>
                  <p className="text-sm text-slate-800 min-h-[24px]">{liveTranscript || 'Listening...'}</p>
                </div>
              )}

              {voiceError && (
                <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-xl p-2">{voiceError}</p>
              )}

              {showReview && !recording && (
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Review Voice Transcript</p>
                  <textarea
                    rows={2}
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setDescription((prev) => (prev ? `${prev} ${reviewText}` : reviewText));
                        setShowReview(false);
                      }}
                    >
                      <Check className="w-3.5 h-3.5" /> Use this text
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={startRecording}>
                      <RotateCcw className="w-3.5 h-3.5" /> Record again
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setReviewText('');
                        setShowReview(false);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue..."
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <Button type="submit" className="w-full" disabled={Boolean(duplicate)}>
              Submit Complaint
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
