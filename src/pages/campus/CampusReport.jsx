import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mic, MicOff, Sparkles, ThumbsUp, AlertTriangle } from 'lucide-react';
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
  const [listening, setListening] = useState(false);

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const duplicate = dataService.findOpenDuplicate(zoneId, category);

  const handlePhotoChange = (dataUrl) => {
    setPhoto(dataUrl);
    if (!dataUrl) {
      setAiCheck(null);
      return;
    }
    analyzePhotoDemo(dataUrl, (res) => setAiCheck(res));
  };

  const handleVoice = () => {
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.start();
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
      },
      user
    );
    showToast('Complaint submitted successfully!', 'success');
    navigate('/campus/complaints');
  };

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

            {/* Duplicate Check */}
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

            {/* AI Check (Demo) */}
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

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium">Description</label>
                {SpeechRecognition && (
                  <button
                    type="button"
                    onClick={handleVoice}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      listening ? 'bg-red-50 text-[#DC2626]' : 'bg-emerald-50 text-[#047857]'
                    }`}
                  >
                    {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    {listening ? 'Listening...' : 'Voice input'}
                  </button>
                )}
              </div>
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
