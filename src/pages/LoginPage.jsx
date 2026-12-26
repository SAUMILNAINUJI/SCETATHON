import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, ArrowLeft, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAuth, ROLE_HOME } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

const DEMO_ROLES = [
  { role: 'Admin', label: 'Admin', email: 'admin@scet.ac.in', accent: 'text-[#059669] bg-emerald-50' },
  { role: 'Supervisor', label: 'Supervisor', email: 'supervisor@scet.ac.in', accent: 'text-[#0284C7] bg-sky-50' },
  { role: 'Contractor', label: 'Contractor', email: 'contractor@scet.ac.in', accent: 'text-[#F59E0B] bg-amber-50' },
  { role: 'Worker', label: 'Worker', email: 'worker@scet.ac.in', accent: 'text-[#4F46E5] bg-indigo-50' },
  { role: 'Campus', label: 'Student / Faculty / Staff', email: 'student@scet.ac.in', accent: 'text-[#0D9488] bg-teal-50' },
];

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const { login, loginAsDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    showToast(`Welcome back, ${res.user.name}`, 'success');
    navigate(ROLE_HOME[res.user.role]);
  };

  const handleDemo = (role) => {
    const user = loginAsDemo(role);
    if (user) {
      showToast(`Signed in as ${user.name} (${role})`, 'success');
      navigate(ROLE_HOME[role]);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] grid lg:grid-cols-2">
      {/* Left Illustration Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] text-white">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <span className="font-[Poppins] font-bold text-xl">i-Swachh SCET</span>
        </div>

        <div className="space-y-6 max-w-md">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" /> Smart Campus Sanitation
          </span>
          <h1 className="text-4xl font-bold font-[Poppins] leading-tight">
            Clean, Verified, Accountable Campus.
          </h1>
          <p className="text-emerald-100 text-sm leading-relaxed">
            40,000+ sq. m • 3,000+ Students &amp; Staff • Real-time QR verification, SLA escalation, and multilingual reporting.
          </p>
          <div className="space-y-2.5 pt-2">
            {['QR-verified cleaning checklists', 'Live Block A, B, C health heatmap', 'Offline-first PWA with auto-sync'].map((item) => (
              <div key={item} className="flex items-center gap-2.5 text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-emerald-200">SCET Campus Sanitation Portal</p>
      </div>

      {/* Right Login + Role Cards */}
      <div className="flex flex-col items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#059669]"
          >
            <ArrowLeft className="w-4 h-4" /> Back to home
          </Link>

          <Card className="p-6 space-y-5">
            <div>
              <h2 className="text-xl font-bold font-[Poppins] text-[#0F172A]">Sign in to i-Swachh</h2>
              <p className="text-xs text-slate-500">Enter your credentials or use one-click Demo login</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@scet.ac.in"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#059669]/40 focus:border-[#059669] text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[44px] px-3.5 pr-11 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#059669]/40 focus:border-[#059669] text-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full">
                Login
              </Button>
            </form>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Demo login</p>
              <div className="grid grid-cols-1 gap-2">
                {DEMO_ROLES.map((item) => (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleDemo(item.role)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:border-[#059669] hover:bg-emerald-50/30 flex items-center justify-between text-sm transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-[#0F172A]">{item.label}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${item.accent}`}>{item.role}</span>
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
