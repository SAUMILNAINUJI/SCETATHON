import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Mic, Square, Sparkles, ThumbsUp, AlertTriangle, Check, RotateCcw, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, PhotoUpload, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { offlineQueue } from '../../services/offlineQueue';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const ISSUE_TYPES = ['Waterlogging', 'Overflowing Bin', 'Odor', 'Supplies', 'Plumbing', 'Unclean Surface', 'Hazardous', 'Litter'];
const VOICE_LANGS = [{ code: 'en-IN', label: 'English' }, { code: 'hi-IN', label: 'हिन्दी' }, { code: 'gu-IN', label: 'ગુજરાતી' }];

function analyzePhotoDemo(dataUrl, callback) {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 64, 64);
    const { data } = ctx.getImageData(0, 0, 64, 64);
    let totalLum = 0, sumSq = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      totalLum += lum; sumSq += lum * lum;
    }
    const n = data.length / 4; const mean = totalLum / n; const variance = sumSq / n - mean * mean;
    callback({ isDark: mean < 45, isBlurry: variance < 180, suggestedCategory: mean < 45 ? 'Plumbing' : 'Waterlogging' });
  };
  img.src = dataUrl;
}

export function CampusReport() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();

  const resQ = useQuery({ queryKey: ['cmp-resources'], queryFn: () => apiClient.get('/resources?limit=100').then((r) => r.data.items) });
  const zones = resQ.data || [];
  const [zoneId, setZoneId] = useState(searchParams.get('zoneId') || localStorage.getItem('iswachh_last_zone') || '');
  const [category, setCategory] = useState(ISSUE_TYPES[0]);
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState('');
  const [aiCheck, setAiCheck] = useState(null);
  const [duplicate, setDuplicate] = useState(null);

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

  useEffect(() => () => { clearInterval(timerRef.current); recognitionRef.current?.stop?.(); }, []);

  if (resQ.isError) return <AppShell title={t('nav.report')}><ErrorState onRetry={resQ.refetch} /></AppShell>;

  const activeZoneId = zoneId || zones[0]?._id || '';

  const handlePhotoChange = (dataUrl) => {
    setPhoto(dataUrl);
    if (!dataUrl) { setAiCheck(null); return; }
    analyzePhotoDemo(dataUrl, (res) => setAiCheck(res));
  };

  const startRecording = () => {
    if (!SpeechRecognition) { setVoiceError('Voice input is not supported in this browser.'); return; }
    setVoiceError(''); setLiveTranscript(''); setReviewText(''); setShowReview(false); setSeconds(0);
    const rec = new SpeechRecognition();
    rec.lang = voiceLang; rec.continuous = true; rec.interimResults = true;
    let finalAcc = '';
    rec.onstart = () => { setRecording(true); timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000); };
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalAcc += `${e.results[i][0].transcript} `;
        else interim += e.results[i][0].transcript;
      }
      const combined = `${finalAcc}${interim}`.trim();
      setLiveTranscript(combined); setReviewText(combined);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed') setVoiceError('Microphone permission denied.');
      else if (e.error === 'no-speech') setVoiceError('No speech detected.');
      else if (e.error === 'network') setVoiceError('No internet connection for voice recognition.');
      else setVoiceError('Voice recording stopped.');
      stopRecording();
    };
    rec.onend = () => { clearInterval(timerRef.current); setRecording(false); if (finalAcc.trim() || liveTranscript.trim()) setShowReview(true); };
    recognitionRef.current = rec;
    rec.start();
  };

  const stopRecording = () => {
    clearInterval(timerRef.current);
    recognitionRef.current?.stop?.();
    setRecording(false);
    if (liveTranscript.trim() || reviewText.trim()) setShowReview(true);
  };

  const handleUpvote = async () => {
    if (!duplicate) return;
    await apiClient.post(`/complaints/${duplicate._id}/upvote`);
    showToast('Added +1 to existing complaint!', 'success');
    navigate('/campus/complaints');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const zone = zones.find((z) => z._id === activeZoneId);
    const payload = {
      title: `${category} at ${zone?.name || activeZoneId}`,
      resourceId: activeZoneId,
      block: zone?.block || 'Block A',
      category,
      description,
      voiceLanguage: voiceLang,
    };

    if (!navigator.onLine) {
      await offlineQueue.enqueue('CREATE_COMPLAINT', payload, user);
      showToast('Offline: saved to Pending sync queue.', 'warning');
      navigate('/campus/complaints');
      return;
    }

    try {
      await apiClient.post('/complaints', payload);
      qc.invalidateQueries({ queryKey: ['cmp-my-complaints'] });
      showToast('Complaint submitted successfully!', 'success');
      navigate('/campus/complaints');
    } catch (err) {
      if (err?.response?.status === 409 && err.response.data?.duplicate) {
        setDuplicate(err.response.data.duplicate);
      } else {
        showToast(err?.response?.data?.error || 'Failed to submit complaint', 'danger');
      }
    }
  };

  const formatTimer = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <AppShell title={t('nav.report')}>
      <div className="max-w-xl mx-auto space-y-5">
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Location</label>
              {searchParams.get('locked') === '1' ? (
                <div className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center text-sm font-medium text-[#0F172A]">
                  {zones.find((z) => z._id === activeZoneId)?.block} • {zones.find((z) => z._id === activeZoneId)?.name}
                </div>
              ) : (
                <select value={activeZoneId} onChange={(e) => { setZoneId(e.target.value); setDuplicate(null); }} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm">
                  {zones.map((z) => <option key={z._id} value={z._id}>{z.block} • {z.name}</option>)}
                </select>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Issue Type</label>
              <select value={category} onChange={(e) => { setCategory(e.target.value); setDuplicate(null); }} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm">
                {ISSUE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>

            {duplicate && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                <div className="flex items-start gap-2 text-[#F59E0B]">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold">Already reported</p>
                    <p className="text-xs text-slate-700">{duplicate.title} is currently <strong>{duplicate.status}</strong>.</p>
                  </div>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={handleUpvote}>
                  <ThumbsUp className="w-4 h-4 text-[#059669]" /> +1 Support ({duplicate.upvotes || 1})
                </Button>
              </div>
            )}

            <PhotoUpload value={photo} onChange={handlePhotoChange} label="Photo (Optional)" />

            {aiCheck && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]"><Sparkles className="w-4 h-4" /> AI check (demo)</span>
                  <Badge tone={aiCheck.isDark || aiCheck.isBlurry ? 'warning' : 'success'}>{aiCheck.isDark ? 'Very dark image' : aiCheck.isBlurry ? 'Blurry image' : 'Clear photo'}</Badge>
                </div>
                <p className="text-xs text-slate-600">Suggested category: <strong>{aiCheck.suggestedCategory}</strong></p>
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">Voice Input Language</span>
                <div className="flex gap-1.5">
                  {VOICE_LANGS.map((l) => (
                    <button key={l.code} type="button" disabled={recording} onClick={() => setVoiceLang(l.code)} className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${voiceLang === l.code ? 'bg-[#059669] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>{l.label}</button>
                  ))}
                </div>
              </div>
              {!recording ? (
                <Button type="button" variant="secondary" size="sm" onClick={startRecording} className="w-full"><Mic className="w-4 h-4 text-[#059669]" /> Start Voice Recording</Button>
              ) : (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#E11D48]"><span className="w-2.5 h-2.5 rounded-full bg-[#E11D48] animate-ping" />Recording ({formatTimer(seconds)})</span>
                    <Button type="button" variant="danger" size="sm" onClick={stopRecording}><Square className="w-3.5 h-3.5" /> Stop</Button>
                  </div>
                  <p className="text-sm text-slate-800 min-h-[24px]">{liveTranscript || 'Listening...'}</p>
                </div>
              )}
              {voiceError && <p className="text-xs text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2">{voiceError}</p>}
              {showReview && !recording && (
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Review Voice Transcript</p>
                  <textarea rows={2} value={reviewText} onChange={(e) => setReviewText(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 text-sm" />
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={() => { setDescription((p) => (p ? `${p} ${reviewText}` : reviewText)); setShowReview(false); }}><Check className="w-3.5 h-3.5" /> Use this text</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={startRecording}><RotateCcw className="w-3.5 h-3.5" /> Record again</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setReviewText(''); setShowReview(false); }}><Trash2 className="w-3.5 h-3.5" /> Clear</Button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the issue..." className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
            </div>

            <Button type="submit" className="w-full" disabled={Boolean(duplicate)}>Submit Complaint</Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
