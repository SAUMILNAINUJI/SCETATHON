import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, ArrowLeft, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAuth, ROLE_HOME } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

const DEMO_ROLES = [
  { role: 'Admin', label: 'Admin', accent: 'text-[#059669] bg-emerald-50' },
  { role: 'Supervisor', label: 'Supervisor', accent: 'text-[#0284C7] bg-sky-50' },
  { role: 'Contractor', label: 'Contractor', accent: 'text-[#F59E0B] bg-amber-50' },
  { role: 'Worker', label: 'Worker', accent: 'text-[#4F46E5] bg-indigo-50' },
  { role: 'Campus', label: 'Student / Faculty / Staff', accent: 'text-[#0D9488] bg-teal-50' },
];

export function LoginPage() {
  const [mode, setMode] = useState('login'); // login | signup | otp | forgot | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  // Signup & OTP state
  const [signup, setSignup] = useState({
    campusSubRole: 'Student',
    name: '',
    staffId: '',
    phone: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [otpCode, setOtpCode] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [resetPhone, setResetPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const { login, loginAsDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const res = await login(email, password);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    showToast(`Welcome back, ${res.user.name}`, 'success');
    navigate(ROLE_HOME[res.user.role]);
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    if (signup.password !== signup.confirm) {
      setError('Passwords do not match.');
      return;
    }
    try {
      const res = await apiClient.post('/auth/signup', {
        campusSubRole: signup.campusSubRole,
        name: signup.name,
        staffId: signup.staffId,
        phone: signup.phone,
        email: signup.email,
        password: signup.password,
      });
      setDemoOtp(res.data.demoOtp || '');
      setResendTimer(60);
      setMode('otp');
      showToast('OTP sent to your mobile number', 'info');
    } catch (err) {
      setError(err?.response?.data?.error || 'Signup failed');
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiClient.post('/auth/verify-otp', { phone: signup.phone, code: otpCode });
      showToast('Account verified! Signed in.', 'success');
      window.location.href = '/campus';
    } catch (err) {
      setError(err?.response?.data?.error || 'OTP verification failed');
    }
  };

  const handleResendOtp = async (purpose) => {
    const phone = purpose === 'signup' ? signup.phone : resetPhone;
    const res = await apiClient.post('/auth/resend-otp', { phone, purpose });
    setDemoOtp(res.data.demoOtp || '');
    setResendTimer(60);
    showToast('New OTP sent', 'info');
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiClient.post('/auth/forgot-password', { phone: resetPhone });
      setDemoOtp(res.data.demoOtp || '');
      setResendTimer(60);
      setMode('reset');
    } catch (err) {
      setError(err?.response?.data?.error || 'Mobile number not found');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiClient.post('/auth/reset-password', { phone: resetPhone, code: otpCode, newPassword });
      showToast('Password updated! Please sign in.', 'success');
      setMode('login');
      setOtpCode('');
    } catch (err) {
      setError(err?.response?.data?.error || 'Password reset failed');
    }
  };

  const handleDemo = async (role) => {
    setError('');
    const res = await loginAsDemo(role);
    if (res?.ok) {
      showToast(`Signed in as ${res.user.name} (${role})`, 'success');
      navigate(ROLE_HOME[role]);
    } else {
      setError(res?.error || 'Demo login failed.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] grid lg:grid-cols-2">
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
          <h1 className="text-4xl font-bold font-[Poppins] leading-tight">Clean, Verified, Accountable Campus.</h1>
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

      <div className="flex flex-col items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-5">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#059669]">
            <ArrowLeft className="w-4 h-4" /> Back to home
          </Link>

          <Card className="p-6 space-y-5">
            <div className="flex gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 py-2 rounded-lg text-sm font-medium cursor-pointer ${mode === 'login' ? 'bg-white shadow-xs text-[#059669]' : 'text-slate-600'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); }}
                className={`flex-1 py-2 rounded-lg text-sm font-medium cursor-pointer ${mode === 'signup' || mode === 'otp' ? 'bg-white shadow-xs text-[#059669]' : 'text-slate-600'}`}
              >
                Campus Sign Up
              </button>
            </div>

            {mode === 'login' && (
              <>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-[#0F172A] mb-1">Mobile Number or Email</label>
                    <input type="text" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="10-digit mobile or name@scet.ac.in" className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" required />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-sm font-medium text-[#0F172A]">Password</label>
                      <button type="button" onClick={() => { setMode('forgot'); setError(''); }} className="text-xs font-medium text-[#059669] hover:underline cursor-pointer">
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className="w-full min-h-[44px] px-3.5 pr-11 rounded-xl border border-slate-300 text-sm" required />
                      <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 cursor-pointer" aria-label="Toggle password">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  {error && <p className="text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2.5">{error}</p>}
                  <Button type="submit" className="w-full">Login</Button>
                </form>

                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Demo login</p>
                  <div className="grid grid-cols-1 gap-2">
                    {DEMO_ROLES.map((item) => (
                      <button key={item.role} type="button" onClick={() => handleDemo(item.role)} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:border-[#059669] flex items-center justify-between text-sm cursor-pointer">
                        <span className="font-medium text-[#0F172A]">{item.label}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${item.accent}`}>{item.role}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Role</label>
                  <select value={signup.campusSubRole} onChange={(e) => setSignup({ ...signup, campusSubRole: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                    <option>Student</option><option>Faculty</option><option>Staff</option>
                  </select>
                </div>
                <input type="text" required placeholder="Full Name" value={signup.name} onChange={(e) => setSignup({ ...signup, name: e.target.value })} className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" required placeholder="Enrollment / Staff ID" value={signup.staffId} onChange={(e) => setSignup({ ...signup, staffId: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
                  <input type="tel" required pattern="\d{10}" placeholder="10-digit Mobile" value={signup.phone} onChange={(e) => setSignup({ ...signup, phone: e.target.value })} className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm" />
                </div>
                <input type="email" placeholder="Email (optional)" value={signup.email} onChange={(e) => setSignup({ ...signup, email: e.target.value })} className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                <input type="password" required minLength={8} placeholder="Password (min 8 chars)" value={signup.password} onChange={(e) => setSignup({ ...signup, password: e.target.value })} className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                <input type="password" required minLength={8} placeholder="Confirm Password" value={signup.confirm} onChange={(e) => setSignup({ ...signup, confirm: e.target.value })} className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                {error && <p className="text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2.5">{error}</p>}
                <Button type="submit" className="w-full">Send OTP &amp; Sign Up</Button>
              </form>
            )}

            {mode === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <p className="text-sm text-slate-600">Enter the 6-digit OTP sent to <strong>{signup.phone}</strong>.</p>
                {demoOtp && <p className="text-xs font-semibold text-[#059669] bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">Demo OTP: {demoOtp}</p>}
                <input type="text" required maxLength={6} placeholder="6-digit OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm tracking-widest text-center font-semibold" />
                {error && <p className="text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2.5">{error}</p>}
                <Button type="submit" className="w-full">Verify OTP</Button>
                <button type="button" disabled={resendTimer > 0} onClick={() => handleResendOtp('signup')} className="w-full text-xs font-medium text-[#059669] disabled:text-slate-400 cursor-pointer">
                  {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgot} className="space-y-4">
                <p className="text-sm text-slate-600">Enter your registered 10-digit mobile number to receive a reset OTP.</p>
                <input type="tel" required pattern="\d{10}" placeholder="10-digit Mobile" value={resetPhone} onChange={(e) => setResetPhone(e.target.value)} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                {error && <p className="text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2.5">{error}</p>}
                <Button type="submit" className="w-full">Send Reset OTP</Button>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleReset} className="space-y-4">
                {demoOtp && <p className="text-xs font-semibold text-[#059669] bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">Demo OTP: {demoOtp}</p>}
                <input type="text" required maxLength={6} placeholder="6-digit OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                <input type="password" required minLength={8} placeholder="New Password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" />
                {error && <p className="text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl p-2.5">{error}</p>}
                <Button type="submit" className="w-full">Reset Password</Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
