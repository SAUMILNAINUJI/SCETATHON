import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { useAuth, ROLE_HOME } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

const DEMO_ROLES = [
  { role: 'Admin', label: 'Admin', email: 'admin@scet.ac.in' },
  { role: 'Supervisor', label: 'Supervisor', email: 'supervisor@scet.ac.in' },
  { role: 'Contractor', label: 'Contractor', email: 'contractor@scet.ac.in' },
  { role: 'Worker', label: 'Worker', email: 'worker@scet.ac.in' },
  { role: 'Campus', label: 'Student / Faculty / Staff', email: 'student@scet.ac.in' },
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
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#047857]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to home
        </Link>

        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#047857] text-white flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-[Poppins] text-[#0F172A]">Sign in to i-Swachh</h1>
              <p className="text-xs text-slate-500">SCET Campus Sanitation Portal</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@scet.ac.in"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#047857]/40 focus:border-[#047857] text-sm"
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
                  className="w-full min-h-[44px] px-3.5 pr-11 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#047857]/40 focus:border-[#047857] text-sm"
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
              <p className="text-xs font-medium text-[#DC2626] bg-red-50 border border-red-200 rounded-xl p-2.5">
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
                <Button
                  key={item.role}
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDemo(item.role)}
                  className="justify-between w-full"
                >
                  <span>{item.label}</span>
                  <span className="text-xs text-slate-400 font-normal">{item.email}</span>
                </Button>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
