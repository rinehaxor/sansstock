'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface IPOListing {
  id: number;
  ticker_symbol: string;
  company_name: string;
  ipo_date: string;
  ipo_price: number | null;
  general_sector: string | null;
  specific_sector: string | null;
  shares_offered: number | null;
  total_value: number | null;
  assets_growth_1y: number | null;
  liabilities_growth_1y: number | null;
  revenue_growth_1y: number | null;
  net_income_growth_1y: number | null;
  lead_underwriter: string | null;
  accounting_firm: string | null;
  ipo_performance_metrics?: Array<{
    metric_name: string;
    metric_value: number;
    period_days: number;
  }>;
}

interface IPODetailModalProps {
  ipo: IPOListing | null;
  isOpen: boolean;
  onClose: () => void;
}

function formatCurrency(num: number | null | undefined): string {
  if (num === null || num === undefined) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  const sign = Number(value) >= 0 ? '+' : '';
  return `${sign}${Number(value).toFixed(2)}%`;
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatNumber(num: number | null | undefined): string {
  if (num === null || num === undefined) return '-';
  return new Intl.NumberFormat('id-ID').format(num);
}

function getPeriodLabel(days: number): string {
  if (days === 1) return 'Hari 1';
  if (days === 7) return 'Minggu 1';
  if (days === 30) return 'Bulan 1';
  if (days === 90) return 'Bulan 3';
  if (days === 180) return 'Bulan 6';
  if (days === 365) return 'Tahun 1';
  return `${days} hari`;
}

function PercentBadge({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return <span className="text-gray-400">-</span>;
  }
  const isPos = Number(value) >= 0;
  return (
    <span className={`font-semibold ${isPos ? 'text-green-600' : 'text-red-600'}`}>
      {formatPercent(value)}
    </span>
  );
}

export default function IPODetailModal({ ipo, isOpen, onClose }: IPODetailModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  // Lock body scroll while open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  if (!ipo || !isOpen) return null;

  const metrics = ipo.ipo_performance_metrics || [];
  const sortedMetrics = [...metrics].sort((a, b) => a.period_days - b.period_days);
  const hasFinancials =
    ipo.assets_growth_1y !== null ||
    ipo.liabilities_growth_1y !== null ||
    ipo.revenue_growth_1y !== null ||
    ipo.net_income_growth_1y !== null;

  const modal = (
    <>
      {/* ─── Backdrop ─── */}
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9998,
          backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(2px)',
          animation: 'fadeIn 0.15s ease',
        }}
      />

      {/* ─── Modal Panel ─── */}
      {/*
        Penting: pakai inline style untuk position:fixed agar tidak
        terpengaruh `transform: translateZ(0)` yang ada di <body>.
        translate(-50%,-50%) + top:50% + left:50% = selalu di tengah VIEWPORT.
      */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Detail IPO ${ipo.ticker_symbol}`}
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 9999,
          width: 'calc(100% - 2rem)',
          maxWidth: '56rem',       /* 4xl */
          maxHeight: '90svh',
          overflowY: 'auto',
          backgroundColor: '#ffffff',
          borderRadius: '1rem',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
          animation: 'modalIn 0.2s ease',
          padding: '1.5rem',
        }}
      >
        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <span className="px-3 py-1.5 bg-gradient-to-r from-blue-500 to-blue-700 text-white rounded-lg font-bold text-base shadow-md shrink-0">
              {ipo.ticker_symbol}
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 leading-tight break-words">
              {ipo.company_name}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup modal"
            className="shrink-0 p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {/* X icon */}
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <p className="text-sm text-gray-500 -mt-3 mb-5">Detail lengkap informasi IPO dan performa saham</p>

        <div className="space-y-4">
          {/* ── Informasi IPO ── */}
          <section className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 sm:p-5 border border-blue-100">
            <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
              <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Informasi IPO
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-gray-500 mb-0.5">Tanggal IPO</div>
                <div className="text-sm font-semibold text-gray-900">{formatDate(ipo.ipo_date)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-0.5">Harga IPO</div>
                <div className="text-sm font-semibold text-gray-900">{formatCurrency(ipo.ipo_price)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-0.5">Saham Ditawarkan</div>
                <div className="text-sm font-semibold text-gray-900">{formatNumber(ipo.shares_offered)} lembar</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-0.5">Total Nilai IPO</div>
                <div className="text-sm font-semibold text-gray-900">{formatCurrency(ipo.total_value)}</div>
              </div>
            </div>
          </section>

          {/* ── Sektor ── */}
          <section className="bg-white rounded-xl p-4 sm:p-5 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
              <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              Informasi Sektor
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-gray-500 mb-0.5">Sektor Umum</div>
                <div className="text-sm font-semibold text-gray-900">{ipo.general_sector || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500 mb-0.5">Sektor Spesifik</div>
                <div className="text-sm font-semibold text-gray-900">{ipo.specific_sector || '-'}</div>
              </div>
            </div>
          </section>

          {/* ── Pertumbuhan Keuangan ── */}
          {hasFinancials && (
            <section className="bg-white rounded-xl p-4 sm:p-5 border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
                Pertumbuhan Keuangan 1 Tahun
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ipo.assets_growth_1y !== null && (
                  <div className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg">
                    <span className="text-xs text-gray-600">Pertumbuhan Aset</span>
                    <PercentBadge value={ipo.assets_growth_1y} />
                  </div>
                )}
                {ipo.liabilities_growth_1y !== null && (
                  <div className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg">
                    <span className="text-xs text-gray-600">Pertumbuhan Liabilitas</span>
                    <PercentBadge value={ipo.liabilities_growth_1y} />
                  </div>
                )}
                {ipo.revenue_growth_1y !== null && (
                  <div className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg">
                    <span className="text-xs text-gray-600">Pertumbuhan Pendapatan</span>
                    <PercentBadge value={ipo.revenue_growth_1y} />
                  </div>
                )}
                {ipo.net_income_growth_1y !== null && (
                  <div className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg">
                    <span className="text-xs text-gray-600">Pertumbuhan Laba Bersih</span>
                    <PercentBadge value={ipo.net_income_growth_1y} />
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ── Performa Harga Saham ── */}
          {sortedMetrics.length > 0 && (
            <section className="bg-white rounded-xl p-4 sm:p-5 border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <svg className="w-4 h-4 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                Performa Harga Saham
              </h3>
              <div className="space-y-2">
                {sortedMetrics.map((metric, i) => {
                  const isPos = metric.metric_value >= 0;
                  return (
                    <div key={i} className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-700">{getPeriodLabel(metric.period_days)}</span>
                        <span className="text-[10px] text-gray-400">{metric.metric_name}</span>
                      </div>
                      <span className={`text-base font-bold ${isPos ? 'text-green-600' : 'text-red-600'}`}>
                        {isPos ? '+' : ''}{metric.metric_value.toFixed(2)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Profesi Penunjang ── */}
          {(ipo.lead_underwriter || ipo.accounting_firm) && (
            <section className="bg-white rounded-xl p-4 sm:p-5 border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <svg className="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Profesi Penunjang
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ipo.lead_underwriter && (
                  <div>
                    <div className="text-xs text-gray-500 mb-0.5">Lead Underwriter</div>
                    <div className="text-sm font-semibold text-gray-900">{ipo.lead_underwriter}</div>
                  </div>
                )}
                {ipo.accounting_firm && (
                  <div>
                    <div className="text-xs text-gray-500 mb-0.5">Kantor Akuntan</div>
                    <div className="text-sm font-semibold text-gray-900">{ipo.accounting_firm}</div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes modalIn {
          from { opacity: 0; transform: translate(-50%, -46%) scale(0.97); }
          to   { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
      `}</style>
    </>
  );

  // Render ke body — sekarang body TIDAK punya transform/will-change/contain:layout
  // sehingga position:fixed pada modal SELALU relatif ke VIEWPORT (tengah layar pengguna).
  if (typeof document === 'undefined') return null;
  return createPortal(modal, document.body);
}
