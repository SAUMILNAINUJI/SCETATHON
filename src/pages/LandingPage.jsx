import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Users,
  BarChart3,
  ArrowRight,
  Sparkles,
  ClipboardCheck,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

const ROLES = [
  { name: 'Admin', desc: 'Campus-wide KPIs, zone health, SLA compliance, and PDF/Excel reports.' },
  { name: 'Supervisor', desc: 'Block inspections, complaint triage, and worker task verification.' },
  { name: 'Contractor', desc: 'Work-order tracking, staff roster, and SLA performance.' },
  { name: 'Worker', desc: 'Daily cleaning checklists, QR check-ins, and photo proof.' },
  { name: 'Student / Faculty / Staff', desc: 'Scan zone QR codes, rate cleanliness, and report issues in seconds.' },
];

const FEATURES = [
  { icon: QrCode, title: 'QR-Verified Cleaning', desc: 'Every washroom, classroom, and lab has a unique QR code for instant reporting and check-ins.' },
  { icon: BarChart3, title: 'Live Block Health', desc: 'Color-coded Green, Yellow, and Red status across Block A, B, and C.' },
  { icon: ClipboardCheck, title: 'End-to-End Accountability', desc: 'From complaint raised to worker assigned, resolved, and supervisor-verified.' },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#047857] text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-[Poppins] font-bold text-lg text-[#0F172A]">i-Swachh SCET</span>
          </div>
          <Link to="/login">
            <Button size="md">
              Login <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 py-12 md:py-20 grid md:grid-cols-2 gap-8 items-center">
        <div className="space-y-5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-[#047857] text-xs font-semibold border border-emerald-200">
            <Sparkles className="w-3.5 h-3.5" /> SCET Campus • 40,000+ sq. m • 3,000+ Users
          </span>
          <h1 className="text-3xl md:text-5xl font-bold font-[Poppins] leading-tight text-[#0F172A]">
            Clean, Verified, Accountable Campus Sanitation.
          </h1>
          <p className="text-base md:text-lg text-slate-600 leading-relaxed">
            i-Swachh SCET connects students, faculty, cleaning staff, supervisors, contractors, and
            administration on one calm, real-time platform.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/login">
              <Button size="lg">
                Login / Demo Access <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>

        <Card className="p-6 space-y-4 bg-gradient-to-br from-white to-emerald-50/40">
          <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Live Campus Snapshot</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-green-50 border border-green-200 text-center">
              <p className="text-xs font-medium text-[#16A34A]">Block A</p>
              <p className="text-xl font-bold text-[#0F172A] mt-1">92%</p>
              <p className="text-[11px] text-slate-500">Green</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
              <p className="text-xs font-medium text-[#D97706]">Block B</p>
              <p className="text-xl font-bold text-[#0F172A] mt-1">71%</p>
              <p className="text-[11px] text-slate-500">Yellow</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-center">
              <p className="text-xs font-medium text-[#DC2626]">Block C</p>
              <p className="text-xl font-bold text-[#0F172A] mt-1">46%</p>
              <p className="text-[11px] text-slate-500">Red</p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Real-time zone scores computed from daily checklists, inspections, and student feedback.
          </p>
        </Card>
      </section>

      {/* Problem & Solution */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 py-10 grid md:grid-cols-2 gap-6">
        <Card className="space-y-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-[#DC2626] flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold font-[Poppins]">The Problem</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Across 40,000+ sq. m and 3,000+ daily campus users, paper registers and WhatsApp messages
            lead to missed washroom checks, unverified cleaning, and slow complaint resolution.
          </p>
        </Card>
        <Card className="space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#047857] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold font-[Poppins]">Our Solution</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            QR-tagged zones, role-based dashboards, instant issue reporting, and supervisor
            verification ensure every task is tracked and every block stays clean.
          </p>
        </Card>
      </section>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 py-10">
        <h2 className="text-2xl font-bold font-[Poppins] mb-6">Key Features</h2>
        <div className="grid md:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#047857] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold">{f.title}</h3>
                <p className="text-sm text-slate-600">{f.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Roles */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 py-10 pb-16">
        <div className="flex items-center gap-2 mb-6">
          <Users className="w-5 h-5 text-[#047857]" />
          <h2 className="text-2xl font-bold font-[Poppins]">Built for Every Campus Role</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {ROLES.map((r) => (
            <Card key={r.name} className="space-y-2">
              <h3 className="text-base font-semibold text-[#047857]">{r.name}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{r.desc}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
