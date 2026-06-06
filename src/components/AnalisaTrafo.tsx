import React, { useState, useMemo, useEffect } from 'react';
import { MasterTrafo, AnalisaTrafo as AnalisaType, DatabaseState, PengukuranData } from '../types';
import { Search, Info, HelpCircle, AlertOctagon, CheckCircle2, ShieldAlert, Cpu, Percent, Zap, TrendingUp, Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { calculateAnalisa } from '../utils/calculations';

interface AnalisaTrafoProps {
  master: MasterTrafo[];
  existingState: DatabaseState;
  onGoToTab: (tab: string) => void;
  onSelectTrafoForMeasurement: (trafo: MasterTrafo, tab: 'siang' | 'malam') => void;
}

export default function AnalisaTrafo({
  master,
  existingState,
  onGoToTab,
  onSelectTrafoForMeasurement,
}: AnalisaTrafoProps) {
  // Filter & Toggle states (Puncak / Siang / Malam)
  const [viewMode, setViewMode] = useState<'puncak' | 'siang' | 'malam'>('puncak');
  const [detailPeriod, setDetailPeriod] = useState<'puncak' | 'siang' | 'malam'>('puncak');
  const [analysisType, setAnalysisType] = useState<'beban' | 'tegangan'>('beban');

  // Synchronize detail view tab selection when global viewMode changes
  useEffect(() => {
    setDetailPeriod(viewMode);
  }, [viewMode]);

  // Unified helper to determine which active measurement block works for each row
  const getActiveMeasurement = (
    m: MasterTrafo,
    siang: PengukuranData | null,
    malam: PengukuranData | null,
    mode: 'puncak' | 'siang' | 'malam'
  ): PengukuranData | null => {
    if (mode === 'siang') return siang;
    if (mode === 'malam') return malam;

    // Mode: puncak
    if (!siang && !malam) return null;
    if (siang && !malam) return siang;
    if (malam && !siang) return malam;

    // Both exist, choose maximum load
    const cap = m.Kapasitas || 100;
    const sumISiang = siang!.jurusans.reduce((acc, j) => acc + (j.r || 0) + (j.s || 0) + (j.t || 0), 0);
    const avgVSiang = ((siang!.RN || 220) + (siang!.SN || 220) + (siang!.TN || 220)) / 3;
    const pSiang = (((sumISiang * avgVSiang) / 1000) / cap) * 100;

    const sumIMalam = malam!.jurusans.reduce((acc, j) => acc + (j.r || 0) + (j.s || 0) + (j.t || 0), 0);
    const avgVMalam = ((malam!.RN || 220) + (malam!.SN || 220) + (malam!.TN || 220)) / 3;
    const pMalam = (((sumIMalam * avgVMalam) / 1000) / cap) * 100;

    return pMalam > pSiang ? malam : siang;
  };

  // Helper to classify voltages according to requirements
  const getVoltageStatus = (vType: 'PP' | 'PN', val: number | undefined | null) => {
    const value = val || 0;
    if (value === 0) {
      return {
        value,
        label: 'Belum Terukur' as const,
        styleClass: 'text-gray-400',
        badgeClass: 'bg-gray-100 text-gray-750 border-gray-200'
      };
    }

    if (vType === 'PP') {
      if (value < 370) {
        return {
          value,
          label: 'Under Voltage' as const,
          styleClass: 'text-sky-600 font-bold',
          badgeClass: 'bg-sky-50 text-sky-700 border-sky-100'
        };
      } else if (value > 420) {
        return {
          value,
          label: 'Over Voltage' as const,
          styleClass: 'text-rose-600 font-bold',
          badgeClass: 'bg-rose-50 text-rose-700 border-rose-100 font-bold'
        };
      } else {
        return {
          value,
          label: 'Normal' as const,
          styleClass: 'text-emerald-600 font-bold',
          badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-100'
        };
      }
    } else {
      // Phase-to-Neutral (PN)
      if (value < 198) {
        return {
          value,
          label: 'Under Voltage' as const,
          styleClass: 'text-sky-600 font-bold',
          badgeClass: 'bg-sky-50 text-sky-700 border-sky-100'
        };
      } else if (value > 231) {
        return {
          value,
          label: 'Over Voltage' as const,
          styleClass: 'text-rose-600 font-bold',
          badgeClass: 'bg-rose-50 text-rose-700 border-rose-100 font-bold'
        };
      } else {
        return {
          value,
          label: 'Normal' as const,
          styleClass: 'text-emerald-600 font-bold',
          badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-100'
        };
      }
    }
  };

  // Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPenyulang, setFilterPenyulang] = useState('');
  const [filterGI, setFilterGI] = useState('');
  const [filterCap, setFilterCap] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Selected Trafo for Deep-Dive Analysis View
  const [selectedTrafoId, setSelectedTrafoId] = useState<string | null>(null);

  // Helper metadata lists
  const uniquePenyulangs = useMemo(() => Array.from(new Set(master.map(m => m.Penyulang).filter(Boolean))), [master]);
  const uniqueGIs = useMemo(() => Array.from(new Set(master.map(m => m.GarduInduk).filter(Boolean))), [master]);
  const uniqueCaps = useMemo(() => Array.from(new Set(master.map(m => m.Kapasitas).filter(Boolean).sort((a,b) => a-b))), [master]);

  // Handle classification coloring for lists
  const getStatusBadge = (status: AnalisaType['StatusPembebanan']) => {
    switch (status) {
      case 'Belum Terukur':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'Underload':
        return 'bg-sky-50 text-sky-700 border-sky-100 animate-pulse';
      case 'Normal':
        return 'bg-emerald-50 text-emerald-700 border-emerald-100';
      case 'Unbalance':
        return 'bg-amber-50 text-amber-700 border-amber-100';
      case 'Overload':
        return 'bg-orange-50 text-orange-700 border-orange-100';
      case 'Overblast':
        return 'bg-rose-50 text-rose-700 border-rose-100';
    }
  };

  const getStatusLabelText = (val: number) => {
    if (val === 0) return 'Tidak terukur';
    if (val < 40) return 'Underload (<40%)';
    if (val <= 79) return 'Normal (40-79%)';
    if (val <= 100) return 'Overload (80-100%)';
    return 'Overblast (>100%)';
  };

  const getPhaseColorClass = (val: number) => {
    if (val === 0) return 'text-gray-400';
    if (val < 40) return 'text-sky-600';
    if (val <= 79) return 'text-emerald-600';
    if (val <= 100) return 'text-orange-600';
    return 'text-rose-600';
  };

  // Filter list
  const analysisList = useMemo(() => {
    return master.filter((m) => {
      const g = (m.Gardu || '').toLowerCase();
      const p = (m.Penyulang || '').toLowerCase();
      const gi = (m.GarduInduk || '').toLowerCase();
      const brand = (m.MerkTrafo || '').toLowerCase();
      const capStr = String(m.Kapasitas);

      const matchesSearch = searchTerm === '' ||
        g.includes(searchTerm.toLowerCase()) ||
        p.includes(searchTerm.toLowerCase()) ||
        gi.includes(searchTerm.toLowerCase()) ||
        brand.includes(searchTerm.toLowerCase()) ||
        capStr.includes(searchTerm);

      const matchesPenyulang = filterPenyulang === '' || m.Penyulang === filterPenyulang;
      const matchesGI = filterGI === '' || m.GarduInduk === filterGI;
      const matchesCap = filterCap === '' || m.Kapasitas === parseFloat(filterCap);

      // Calculate status based on viewMode
      const siangRecord = existingState.siang[m.TrafoID] || null;
      const malamRecord = existingState.malam[m.TrafoID] || null;
      let status = 'Belum Terukur';
      if (viewMode === 'siang') {
        status = siangRecord ? calculateAnalisa(m, siangRecord, null).StatusPembebanan : 'Belum Terukur';
      } else if (viewMode === 'malam') {
        status = malamRecord ? calculateAnalisa(m, null, malamRecord).StatusPembebanan : 'Belum Terukur';
      } else {
        status = existingState.analisa[m.TrafoID]?.StatusPembebanan || 'Belum Terukur';
      }

      const matchesStatus = filterStatus === '' || status === filterStatus;

      return matchesSearch && matchesPenyulang && matchesGI && matchesCap && matchesStatus;
    });
  }, [master, existingState, searchTerm, filterPenyulang, filterGI, filterCap, filterStatus, viewMode]);

  // Deep dive selection
  const selectedAnalysis = useMemo(() => {
    if (!selectedTrafoId) return null;
    const m = master.find(item => item.TrafoID === selectedTrafoId);
    if (!m) return null;

    const siangRecord = existingState.siang[m.TrafoID] || null;
    const malamRecord = existingState.malam[m.TrafoID] || null;
    const an = existingState.analisa[m.TrafoID] || null;

    return {
      master: m,
      siang: siangRecord,
      malam: malamRecord,
      output: an
    };
  }, [selectedTrafoId, master, existingState]);

  // Compute active detail output based on selected detailPeriod tab inside detail panel
  const activeDetailOutput = useMemo(() => {
    if (!selectedAnalysis) return null;
    const { master, siang, malam, output } = selectedAnalysis;
    if (detailPeriod === 'siang') {
      return calculateAnalisa(master, siang, null);
    } else if (detailPeriod === 'malam') {
      return calculateAnalisa(master, null, malam);
    } else {
      return output || calculateAnalisa(master, siang, malam);
    }
  }, [selectedAnalysis, detailPeriod]);

  // Get active raw measurement based on detailPeriod
  const activeMeas = useMemo<PengukuranData | null>(() => {
    if (!selectedAnalysis) return null;
    const { master, siang, malam } = selectedAnalysis;
    
    if (detailPeriod === 'siang') {
      return siang;
    } else if (detailPeriod === 'malam') {
      return malam;
    } else {
      // Puncak (the one with the larger PersenTotal load)
      if (!siang && !malam) return null;
      if (siang && malam) {
        const cap = master.Kapasitas || 100;
        
        const sumISiang = siang.jurusans.reduce((acc, j) => acc + (j.r || 0) + (j.s || 0) + (j.t || 0), 0);
        const avgVSiang = ((siang.RN || 220) + (siang.SN || 220) + (siang.TN || 220)) / 3;
        const pSiang = (((sumISiang * avgVSiang) / 1000) / cap) * 100;

        const sumIMalam = malam.jurusans.reduce((acc, j) => acc + (j.r || 0) + (j.s || 0) + (j.t || 0), 0);
        const avgVMalam = ((malam.RN || 220) + (malam.SN || 220) + (malam.TN || 220)) / 3;
        const pMalam = (((sumIMalam * avgVMalam) / 1000) / cap) * 100;

        return pMalam > pSiang ? malam : siang;
      }
      return siang || malam;
    }
  }, [selectedAnalysis, detailPeriod]);

  // Compute absolute Ampere and kVA loads
  const activeCalculatedValues = useMemo(() => {
    if (!selectedAnalysis) return null;
    
    if (!activeMeas) {
      return {
        ampereR: 0,
        ampereS: 0,
        ampereT: 0,
        ampereTotal: 0,
        kvaR: 0,
        kvaS: 0,
        kvaT: 0,
        kvaTotal: 0
      };
    }

    let ampereR = 0;
    let ampereS = 0;
    let ampereT = 0;

    activeMeas.jurusans.forEach((jur) => {
      ampereR += jur.r || 0;
      ampereS += jur.s || 0;
      ampereT += jur.t || 0;
    });

    const kvaR = (ampereR * (activeMeas.RN || 220)) / 1000;
    const kvaS = (ampereS * (activeMeas.SN || 220)) / 1000;
    const kvaT = (ampereT * (activeMeas.TN || 220)) / 1000;
    const kvaTotal = kvaR + kvaS + kvaT;
    const ampereTotal = ampereR + ampereS + ampereT;

    return {
      ampereR,
      ampereS,
      ampereT,
      ampereTotal,
      kvaR,
      kvaS,
      kvaT,
      kvaTotal
    };
  }, [selectedAnalysis, activeMeas]);

  // Compute active voltage details for the selected deep dive panel
  const voltageDetails = useMemo(() => {
    if (!activeMeas) return null;

    const rs = getVoltageStatus('PP', activeMeas.RS);
    const rt = getVoltageStatus('PP', activeMeas.RT);
    const st = getVoltageStatus('PP', activeMeas.ST);
    const rn = getVoltageStatus('PN', activeMeas.RN);
    const sn = getVoltageStatus('PN', activeMeas.SN);
    const tn = getVoltageStatus('PN', activeMeas.TN);

    const checkAbnormal = [rs, rt, st, rn, sn, tn].some(v => v.label === 'Under Voltage' || v.label === 'Over Voltage');
    const checkEmpty = [rs, rt, st, rn, sn, tn].every(v => v.label === 'Belum Terukur');

    let statusLabel = 'Tegangan Normal';
    let statusClass = 'text-emerald-700 bg-emerald-50 border-emerald-200';
    let recommendText = 'Semua tegangan fasa-ke-fasa dan fasa-ke-netral berada dalam range normal yang aman.';

    if (checkEmpty) {
      statusLabel = 'Belum Terukur';
      statusClass = 'text-gray-400 bg-gray-50 border-gray-150';
      recommendText = 'Belum ada data tegangan fasa yang tercatat untuk sesi terpilih.';
    } else if (checkAbnormal) {
      statusLabel = 'Tegangan Abnormal';
      statusClass = 'text-rose-700 bg-rose-50 border-rose-250';
      recommendText = 'Ditemukan tegangan fasa yang berada di luar batas normal (Under Voltage atau Over Voltage). Direkomendasikan inspeksi regulator tap trafo atau jaringan distributif!';
    }

    return {
      rs, rt, st, rn, sn, tn,
      statusLabel,
      statusClass,
      recommendText
    };
  }, [activeMeas]);

  return (
    <div className="space-y-6">

      {/* HEADER SECTION WITH SUB-MENU AND PERIOD CONTROLS */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-gray-100">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight">
            {analysisType === 'beban' ? 'Sistem Analisa Beban Trafo (Si-BETA)' : 'Sistem Analisa Tegangan Trafo (Si-BETA)'}
          </h2>
          <p className="text-sm text-gray-500">
            {analysisType === 'beban' 
              ? 'Kalkulasi parameter pembebanan fasa R/S/T, Unbalance, dan estimasi rugi-rugi losses' 
              : 'Monitoring fasa tegangan R-S, R-T, S-T (380V) serta R-N, S-N, T-N (220V) beserta klasifikasi tegangan'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 items-center">
          {/* SUB-MENU TABS */}
          <div className="flex bg-gray-100 p-1 rounded-2xl border border-gray-200 shadow-sm">
            <button
              onClick={() => setAnalysisType('beban')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                analysisType === 'beban'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span>📈 Analisa Beban</span>
            </button>
            <button
              onClick={() => setAnalysisType('tegangan')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                analysisType === 'tegangan'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span>⚡ Analisa Tegangan</span>
            </button>
          </div>

          {/* VIEW MODE SEGMENT CONTROLLER */}
          <div className="flex bg-gray-150 p-1 rounded-2xl border border-gray-200/60 shadow-sm">
            <button
              onClick={() => setViewMode('puncak')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'puncak'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Zap size={12} className="text-indigo-605" />
              <span>Puncak</span>
            </button>
            <button
              onClick={() => setViewMode('siang')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'siang'
                  ? 'bg-white text-amber-805 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span className="text-amber-500 font-sans">☀️</span>
              <span>Siang</span>
            </button>
            <button
              onClick={() => setViewMode('malam')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'malam'
                  ? 'bg-white text-indigo-950 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span className="text-indigo-500 font-sans">🌙</span>
              <span>Malam</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* LIST PATTERNS */}
        <div className="lg:col-span-2 space-y-4">
          
          {/* SEARCH TRAFO */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <h4 className="text-[10px] font-bold text-gray-550 uppercase tracking-widest block">Pencari Data & Match Analisa</h4>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {/* Keyword */}
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="Ketik nama gardu / penyulang..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-xs pl-9 pr-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
                />
              </div>

              {/* Status */}
              <div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50 font-medium"
                >
                  <option value="">Semua Kondisi</option>
                  <option value="Belum Terukur">Belum Terukur</option>
                  <option value="Underload">Underload</option>
                  <option value="Normal">Normal</option>
                  <option value="Unbalance">Unbalance</option>
                  <option value="Overload">Overload</option>
                  <option value="Overblast">Overblast</option>
                </select>
              </div>

              {/* Penyulang */}
              <div>
                <select
                  value={filterPenyulang}
                  onChange={(e) => setFilterPenyulang(e.target.value)}
                  className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
                >
                  <option value="">Semua Penyulang</option>
                  {uniquePenyulangs.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>

              {/* GI */}
              <div>
                <select
                  value={filterGI}
                  onChange={(e) => setFilterGI(e.target.value)}
                  className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
                >
                  <option value="">Semua GI</option>
                  {uniqueGIs.map(gi => <option key={gi} value={gi}>{gi}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* TABLE */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center text-xs">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-gray-700">Daftar Analisa Integrasi ({analysisList.length} gardu)</span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                  viewMode === 'siang' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                  viewMode === 'malam' ? 'bg-indigo-100 text-indigo-800 border border-indigo-200' : 'bg-purple-100 text-purple-800 border border-purple-200'
                }`}>
                  {viewMode === 'siang' ? '☀️ Sesi Siang' : viewMode === 'malam' ? '🌙 Sesi Malam' : '⚡ Beban Terbesar'}
                </span>
              </div>
              <span className="text-[10px] text-gray-400">Klik gardu untuk melihat lembar analisa</span>
            </div>

            <div className="overflow-x-auto max-h-[500px] scrollbar-thin">
              <table className="min-w-full divide-y divide-gray-100">
                <thead>
                  {analysisType === 'beban' ? (
                    <tr className="text-left text-[11px] font-bold text-gray-400 bg-gray-50/30 uppercase tracking-wider">
                      <th className="py-3 px-4">Gardu</th>
                      <th className="py-3 px-4 text-center">Beban R (%)</th>
                      <th className="py-3 px-4 text-center">Beban S (%)</th>
                      <th className="py-3 px-4 text-center">Beban T (%)</th>
                      <th className="py-3 px-4 text-center">Beban Total (%)</th>
                      <th className="py-3 px-4 text-center">Status</th>
                    </tr>
                  ) : (
                    <tr className="text-left text-[11px] font-bold text-gray-400 bg-gray-50/30 uppercase tracking-wider">
                      <th className="py-3 px-4">Gardu</th>
                      <th className="py-3 px-2 text-center">V (R-S)</th>
                      <th className="py-3 px-2 text-center">V (R-T)</th>
                      <th className="py-3 px-2 text-center">V (S-T)</th>
                      <th className="py-3 px-2 text-center">V (R-N)</th>
                      <th className="py-3 px-2 text-center">V (S-N)</th>
                      <th className="py-3 px-2 text-center">V (T-N)</th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-gray-50 text-xs text-slate-800">
                  {analysisList.length === 0 ? (
                    <tr>
                      <td colSpan={analysisType === 'beban' ? 6 : 7} className="py-12 text-center text-gray-400 font-medium">
                        Tidak ada record trafo yang memenuhi filter aktif.
                      </td>
                    </tr>
                  ) : (
                    analysisList.map((m) => {
                      const siangRecord = existingState.siang[m.TrafoID] || null;
                      const malamRecord = existingState.malam[m.TrafoID] || null;
                      const isSelected = selectedTrafoId === m.TrafoID;

                      if (analysisType === 'beban') {
                        let an: AnalisaType;
                        if (viewMode === 'siang') {
                          an = siangRecord 
                            ? calculateAnalisa(m, siangRecord, null) 
                            : { AnalisaID: '', TrafoID: m.TrafoID, PersenR: 0, PersenS: 0, PersenT: 0, PersenTotal: 0, INominal: 0, JumlahFasa163: 0, PersenUnbalance: 0, LossesNetral: 0, LossesGround: 0, TotalLosses: 0, StatusPembebanan: 'Belum Terukur', RekomendasiKondisi: '', TanggalAnalisa: '' };
                        } else if (viewMode === 'malam') {
                          an = malamRecord 
                            ? calculateAnalisa(m, null, malamRecord) 
                            : { AnalisaID: '', TrafoID: m.TrafoID, PersenR: 0, PersenS: 0, PersenT: 0, PersenTotal: 0, INominal: 0, JumlahFasa163: 0, PersenUnbalance: 0, LossesNetral: 0, LossesGround: 0, TotalLosses: 0, StatusPembebanan: 'Belum Terukur', RekomendasiKondisi: '', TanggalAnalisa: '' };
                        } else {
                          an = existingState.analisa[m.TrafoID] || { AnalisaID: '', TrafoID: m.TrafoID, PersenR: 0, PersenS: 0, PersenT: 0, PersenTotal: 0, INominal: 0, JumlahFasa163: 0, PersenUnbalance: 0, LossesNetral: 0, LossesGround: 0, TotalLosses: 0, StatusPembebanan: 'Belum Terukur', RekomendasiKondisi: '', TanggalAnalisa: '' };
                        }

                        return (
                          <tr
                            key={m.TrafoID}
                            onClick={() => setSelectedTrafoId(isSelected ? null : m.TrafoID)}
                            className={`cursor-pointer hover:bg-indigo-50/30 transition-all ${isSelected ? 'bg-indigo-50/50' : ''}`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-gray-900">{m.Gardu}</div>
                              <div className="text-[10px] text-gray-400">{m.MerkTrafo} &bull; {m.Kapasitas} kVA</div>
                            </td>
                            <td className={`py-3.5 px-2 text-center font-mono font-semibold ${getPhaseColorClass(an.PersenR)}`}>
                              {an.PersenR > 0 ? `${an.PersenR.toFixed(1)}%` : '-'}
                            </td>
                            <td className={`py-3.5 px-2 text-center font-mono font-semibold ${getPhaseColorClass(an.PersenS)}`}>
                              {an.PersenS > 0 ? `${an.PersenS.toFixed(1)}%` : '-'}
                            </td>
                            <td className={`py-3.5 px-2 text-center font-mono font-semibold ${getPhaseColorClass(an.PersenT)}`}>
                              {an.PersenT > 0 ? `${an.PersenT.toFixed(1)}%` : '-'}
                            </td>
                            <td className={`py-3.5 px-2 text-center font-mono font-black ${getPhaseColorClass(an.PersenTotal)}`}>
                              {an.PersenTotal > 0 ? `${an.PersenTotal.toFixed(1)}%` : '-'}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(an.StatusPembebanan)}`}>
                                {an.StatusPembebanan}
                              </span>
                            </td>
                          </tr>
                        );
                      } else {
                        // Voltage analysis rendering
                        const act = getActiveMeasurement(m, siangRecord, malamRecord, viewMode);
                        const vRS = getVoltageStatus('PP', act?.RS);
                        const vRT = getVoltageStatus('PP', act?.RT);
                        const vST = getVoltageStatus('PP', act?.ST);
                        const vRN = getVoltageStatus('PN', act?.RN);
                        const vSN = getVoltageStatus('PN', act?.SN);
                        const vTN = getVoltageStatus('PN', act?.TN);

                        return (
                          <tr
                            key={m.TrafoID}
                            onClick={() => setSelectedTrafoId(isSelected ? null : m.TrafoID)}
                            className={`cursor-pointer hover:bg-slate-50 transition-all ${isSelected ? 'bg-indigo-50/50' : ''}`}
                          >
                            <td className="py-4 px-4">
                              <div className="font-bold text-gray-900">{m.Gardu}</div>
                              <div className="text-[10px] text-gray-400">{m.MerkTrafo} &bull; {m.Kapasitas} kVA</div>
                            </td>
                            <td className="py-3 px-1.5 text-center font-mono">
                              <div className="flex flex-col items-center">
                                <span className={`text-[11px] ${vRS.styleClass}`}>{vRS.value > 0 ? `${vRS.value} V` : '-'}</span>
                                {vRS.value > 0 && (
                                  <span className={`text-[8px] tracking-wide px-1 rounded mt-0.5 whitespace-nowrap border ${vRS.badgeClass}`}>
                                    {vRS.label === 'Normal' ? 'Normal' : vRS.label === 'Under Voltage' ? 'Under' : 'Over'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-1.5 text-center font-mono">
                              <div className="flex flex-col items-center">
                                <span className={`text-[11px] ${vRT.styleClass}`}>{vRT.value > 0 ? `${vRT.value} V` : '-'}</span>
                                {vRT.value > 0 && (
                                  <span className={`text-[8px] tracking-wide px-1 rounded mt-0.5 whitespace-nowrap border ${vRT.badgeClass}`}>
                                    {vRT.label === 'Normal' ? 'Normal' : vRT.label === 'Under Voltage' ? 'Under' : 'Over'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-1.5 text-center font-mono">
                              <div className="flex flex-col items-center">
                                <span className={`text-[11px] ${vST.styleClass}`}>{vST.value > 0 ? `${vST.value} V` : '-'}</span>
                                {vST.value > 0 && (
                                  <span className={`text-[8px] tracking-wide px-1 rounded mt-0.5 whitespace-nowrap border ${vST.badgeClass}`}>
                                    {vST.label === 'Normal' ? 'Normal' : vST.label === 'Under Voltage' ? 'Under' : 'Over'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-1.5 text-center font-mono">
                              <div className="flex flex-col items-center">
                                <span className={`text-[11px] ${vRN.styleClass}`}>{vRN.value > 0 ? `${vRN.value} V` : '-'}</span>
                                {vRN.value > 0 && (
                                  <span className={`text-[8px] tracking-wide px-1 rounded mt-0.5 whitespace-nowrap border ${vRN.badgeClass}`}>
                                    {vRN.label === 'Normal' ? 'Normal' : vRN.label === 'Under Voltage' ? 'Under' : 'Over'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-1.5 text-center font-mono">
                              <div className="flex flex-col items-center">
                                <span className={`text-[11px] ${vSN.styleClass}`}>{vSN.value > 0 ? `${vSN.value} V` : '-'}</span>
                                {vSN.value > 0 && (
                                  <span className={`text-[8px] tracking-wide px-1 rounded mt-0.5 whitespace-nowrap border ${vSN.badgeClass}`}>
                                    {vSN.label === 'Normal' ? 'Normal' : vSN.label === 'Under Voltage' ? 'Under' : 'Over'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-1.5 text-center font-mono">
                              <div className="flex flex-col items-center">
                                <span className={`text-[11px] ${vTN.styleClass}`}>{vTN.value > 0 ? `${vTN.value} V` : '-'}</span>
                                {vTN.value > 0 && (
                                  <span className={`text-[8px] tracking-wide px-1 rounded mt-0.5 whitespace-nowrap border ${vTN.badgeClass}`}>
                                    {vTN.label === 'Normal' ? 'Normal' : vTN.label === 'Under Voltage' ? 'Under' : 'Over'}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      }
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* DETAILS SIDE PANEL (DEEP DIVE PANEL) */}
        <div className="lg:col-span-1">
          <AnimatePresence mode="wait">
            {!selectedAnalysis ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-slate-50 p-6 rounded-3xl border border-dashed border-gray-200 text-center space-y-4"
              >
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center mx-auto text-gray-400 shadow-sm border border-gray-100">
                  <Info size={20} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-gray-700">Analisa Matematika Menanti</h4>
                  <p className="text-[11px] text-gray-400 leading-relaxed mt-1">
                    Silakan klik salah satu baris gardu trafo di samping kiri untuk membuka lembar analisa parameter real-time kami secara rinci.
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 15 }}
                className="bg-white rounded-3xl border border-gray-150 p-5 shadow-lg space-y-5"
              >
                {/* Panel Header */}
                <div className="border-b border-gray-100 pb-3 flex justify-between items-start">
                  <div>
                    <h3 className="text-sm font-bold text-gray-800">Detail Analisa Kapasitas</h3>
                    <p className="text-[10px] text-gray-400">Gardu: <span className="font-bold text-gray-600">{selectedAnalysis.master.Gardu}</span></p>
                  </div>
                  <button
                    onClick={() => setSelectedTrafoId(null)}
                    className="text-gray-400 hover:text-gray-600 text-sm font-bold cursor-pointer"
                  >
                    &times;
                  </button>
                </div>

                {/* Sub-Tabs for Puncak, Siang, Malam Inside Details */}
                <div className="grid grid-cols-3 bg-gray-100 p-1 rounded-xl border border-gray-200/50">
                  <button
                    onClick={() => setDetailPeriod('puncak')}
                    className={`py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                      detailPeriod === 'puncak' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    ⚡ Puncak
                  </button>
                  <button
                    onClick={() => setDetailPeriod('siang')}
                    className={`py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                      detailPeriod === 'siang' ? 'bg-white text-amber-800 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    ☀️ Siang
                  </button>
                  <button
                    onClick={() => setDetailPeriod('malam')}
                    className={`py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                      detailPeriod === 'malam' ? 'bg-white text-indigo-950 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    🌙 Malam
                  </button>
                </div>

                {/* Status Block */}
                {analysisType === 'beban' ? (
                  activeDetailOutput && (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-2xl border text-center flex flex-col items-center justify-center relative overflow-hidden bg-cover bg-center"
                        style={{
                          backgroundColor: `${statusHexColors[activeDetailOutput.StatusPembebanan]}12`,
                          borderColor: statusHexColors[activeDetailOutput.StatusPembebanan] + '30'
                        }}
                      >
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block">Kategori Pembebanan</span>
                        <div className="text-lg font-black mt-1" style={{ color: statusHexColors[activeDetailOutput.StatusPembebanan] }}>
                          {activeDetailOutput.StatusPembebanan}
                        </div>
                        <div className="text-[10px] text-gray-500 font-medium leading-relaxed mt-2 text-center">
                          {activeDetailOutput.RekomendasiKondisi}
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  voltageDetails && (
                    <div className="space-y-3 animate-fadeIn">
                      <div className={`p-3.5 rounded-2xl border text-center flex flex-col items-center justify-center relative overflow-hidden ${voltageDetails.statusClass}`}>
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block">Kategori Tegangan</span>
                        <div className="text-xl font-black mt-1">
                          {voltageDetails.statusLabel}
                        </div>
                        <div className="text-[10px] text-gray-650 font-medium leading-relaxed mt-2 text-center">
                          {voltageDetails.recommendText}
                        </div>
                      </div>
                    </div>
                  )
                )}

                {/* Core Parameters Table Cards */}
                <div className="space-y-3 text-xs">
                  {analysisType === 'beban' ? (
                    activeDetailOutput && (
                      <>
                    {/* Persentase Total Card */}
                    <div className="bg-gray-50/50 border border-gray-100 p-3.5 rounded-2xl flex justify-between items-center">
                      <div>
                        <span className="font-semibold text-gray-700 block text-xs">
                          {detailPeriod === 'siang' ? 'Beban Sesi Siang' : detailPeriod === 'malam' ? 'Beban Sesi Malam' : 'Beban Terpuncak'}
                        </span>
                        <span className="text-[10px] text-gray-450 block">
                          {detailPeriod === 'siang' ? 'Beban diukur siang hari' : detailPeriod === 'malam' ? 'Beban diukur malam hari' : 'Siang vs Malam Terbesar'}
                        </span>
                        {activeCalculatedValues && activeCalculatedValues.ampereTotal > 0 && (
                          <div className="text-[10px] text-indigo-600 font-bold mt-1.5 bg-indigo-50/50 px-2.5 py-1 rounded-lg inline-block font-mono border border-indigo-100/30">
                            ⚡ {activeCalculatedValues.ampereTotal.toFixed(1)} A &bull; {activeCalculatedValues.kvaTotal.toFixed(1)} kVA
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-black text-indigo-700 font-mono">
                          {activeDetailOutput.PersenTotal.toFixed(1)}%
                        </span>
                        <span className="text-[10px] text-gray-400 block mt-0.5 font-medium">
                          {getStatusLabelText(activeDetailOutput.PersenTotal)}
                        </span>
                      </div>
                    </div>

                    {/* Fasa R, S, T details */}
                    <div className="p-3.5 rounded-2xl border border-gray-100 space-y-2.5">
                      <h5 className="font-bold text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Rincian Muatan Tiap Fasa</h5>
                      
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex flex-col">
                          <span className="text-gray-700 font-semibold text-[11px]">Phase R Load</span>
                          {activeCalculatedValues && activeCalculatedValues.ampereR > 0 && (
                            <span className="text-[10px] text-gray-400 font-medium font-mono">
                              {activeCalculatedValues.ampereR.toFixed(1)} A &bull; {activeCalculatedValues.kvaR.toFixed(1)} kVA
                            </span>
                          )}
                        </div>
                        <span className={`font-mono font-bold text-sm ${getPhaseColorClass(activeDetailOutput.PersenR)}`}>
                          {activeDetailOutput.PersenR.toFixed(1)}%
                        </span>
                      </div>
                      
                      <div className="h-px bg-gray-100/60"></div>

                      <div className="flex justify-between items-center text-xs">
                        <div className="flex flex-col">
                          <span className="text-gray-700 font-semibold text-[11px]">Phase S Load</span>
                          {activeCalculatedValues && activeCalculatedValues.ampereS > 0 && (
                            <span className="text-[10px] text-gray-400 font-medium font-mono">
                              {activeCalculatedValues.ampereS.toFixed(1)} A &bull; {activeCalculatedValues.kvaS.toFixed(1)} kVA
                            </span>
                          )}
                        </div>
                        <span className={`font-mono font-bold text-sm ${getPhaseColorClass(activeDetailOutput.PersenS)}`}>
                          {activeDetailOutput.PersenS.toFixed(1)}%
                        </span>
                      </div>

                      <div className="h-px bg-gray-100/60"></div>

                      <div className="flex justify-between items-center text-xs">
                        <div className="flex flex-col">
                          <span className="text-gray-750 font-semibold text-[11px]">Phase T Load</span>
                          {activeCalculatedValues && activeCalculatedValues.ampereT > 0 && (
                            <span className="text-[10px] text-gray-400 font-medium font-mono">
                              {activeCalculatedValues.ampereT.toFixed(1)} A &bull; {activeCalculatedValues.kvaT.toFixed(1)} kVA
                            </span>
                          )}
                        </div>
                        <span className={`font-mono font-bold text-sm ${getPhaseColorClass(activeDetailOutput.PersenT)}`}>
                          {activeDetailOutput.PersenT.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    {/* Nominal, Unbalance, and Overload points */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-gray-50/50 rounded-xl border border-gray-100 flex flex-col justify-between">
                        <span className="text-[9px] uppercase font-bold text-gray-400 block">I Nominal</span>
                        <div className="text-sm font-black text-gray-800 mt-1 font-mono">
                          {activeDetailOutput.INominal.toFixed(1)} <span className="text-[9px] font-sans font-medium text-gray-450">A</span>
                        </div>
                      </div>
                      
                      <div className="p-3 bg-gray-50/50 rounded-xl border border-gray-100 flex flex-col justify-between">
                        <span className="text-[9px] uppercase font-bold text-gray-400 block">Unbalance</span>
                        <div className="text-sm font-black text-orange-705 mt-1 font-mono">
                          {activeDetailOutput.PersenUnbalance.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-gray-50/50 rounded-xl border border-gray-100 flex flex-col justify-between">
                        <span className="text-[9px] uppercase font-bold text-gray-400 block">Jurusan &gt;163A</span>
                        <div className="text-sm font-black text-rose-700 mt-1">
                          {activeDetailOutput.JumlahFasa163} <span className="text-[9px] font-sans font-medium text-gray-450">Fasa</span>
                        </div>
                      </div>

                      <div className="p-3 bg-gray-50/50 rounded-xl border border-gray-100 flex flex-col justify-between">
                        <span className="text-[9px] uppercase font-bold text-gray-400 block">Tahanan Netral</span>
                        <div className="text-sm font-black text-indigo-700 mt-1 font-mono">
                          {selectedAnalysis.master.PentanahanGround || 0} &Omega;
                        </div>
                      </div>
                    </div>

                    {/* LOSSES ANALYSIS BLOCK */}
                    <div className="p-3.5 bg-rose-50/20 rounded-2xl border border-rose-100/50 space-y-2">
                      <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block">Estimasi Rugi Daya (Losses)</span>
                      
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-500 font-medium">Losses Netral</span>
                        <span className="font-mono font-bold text-gray-800">{activeDetailOutput.LossesNetral.toFixed(1)} Watt</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-500 font-medium">Losses Grounding</span>
                        <span className="font-mono font-bold text-gray-800">{activeDetailOutput.LossesGround.toFixed(1)} Watt</span>
                      </div>
                      <div className="h-px bg-rose-100/50 my-1"></div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-rose-950 font-bold">Total Losses</span>
                        <span className="font-mono font-black text-rose-700">{activeDetailOutput.TotalLosses.toFixed(1)} Watt</span>
                      </div>
                    </div>
                  </>
                )
              ) : (
                  voltageDetails && (
                    <>
                      {/* Phase-to-Phase Voltages (380V Nominal) */}
                      <div className="p-3.5 rounded-2xl border border-gray-100 space-y-2.5">
                        <h5 className="font-bold text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Tegangan Antar Fasa (3-Fasa)</h5>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-700 font-semibold text-[11px]">V (R-S)</span>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-bold text-sm ${voltageDetails.rs.styleClass}`}>{voltageDetails.rs.value > 0 ? `${voltageDetails.rs.value} V` : '-'}</span>
                            {voltageDetails.rs.value > 0 && (
                              <span className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${voltageDetails.rs.badgeClass}`}>
                                {voltageDetails.rs.label}
                              </span>
                            )}
                          </div>
                        </div>
                        
                        <div className="h-px bg-gray-100/60"></div>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-700 font-semibold text-[11px]">V (R-T)</span>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-bold text-sm ${voltageDetails.rt.styleClass}`}>{voltageDetails.rt.value > 0 ? `${voltageDetails.rt.value} V` : '-'}</span>
                            {voltageDetails.rt.value > 0 && (
                              <span className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${voltageDetails.rt.badgeClass}`}>
                                {voltageDetails.rt.label}
                              </span>
                            )}
                          </div>
                        </div>
                        
                        <div className="h-px bg-gray-100/60"></div>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-700 font-semibold text-[11px]">V (S-T)</span>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-bold text-sm ${voltageDetails.st.styleClass}`}>{voltageDetails.st.value > 0 ? `${voltageDetails.st.value} V` : '-'}</span>
                            {voltageDetails.st.value > 0 && (
                              <span className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${voltageDetails.st.badgeClass}`}>
                                {voltageDetails.st.label}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Phase-to-Neutral Voltages (220V Nominal) */}
                      <div className="p-3.5 rounded-2xl border border-gray-100 space-y-2.5">
                        <h5 className="font-bold text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Tegangan Fasa ke Netral (1-Fasa)</h5>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-700 font-semibold text-[11px]">V (R-N)</span>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-bold text-sm ${voltageDetails.rn.styleClass}`}>{voltageDetails.rn.value > 0 ? `${voltageDetails.rn.value} V` : '-'}</span>
                            {voltageDetails.rn.value > 0 && (
                              <span className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${voltageDetails.rn.badgeClass}`}>
                                {voltageDetails.rn.label}
                              </span>
                            )}
                          </div>
                        </div>
                        
                        <div className="h-px bg-gray-100/60"></div>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-700 font-semibold text-[11px]">V (S-N)</span>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-bold text-sm ${voltageDetails.sn.styleClass}`}>{voltageDetails.sn.value > 0 ? `${voltageDetails.sn.value} V` : '-'}</span>
                            {voltageDetails.sn.value > 0 && (
                              <span className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${voltageDetails.sn.badgeClass}`}>
                                {voltageDetails.sn.label}
                              </span>
                            )}
                          </div>
                        </div>
                        
                        <div className="h-px bg-gray-100/60"></div>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-700 font-semibold text-[11px]">V (T-N)</span>
                          <div className="flex items-center space-x-2">
                            <span className={`font-mono font-bold text-sm ${voltageDetails.tn.styleClass}`}>{voltageDetails.tn.value > 0 ? `${voltageDetails.tn.value} V` : '-'}</span>
                            {voltageDetails.tn.value > 0 && (
                              <span className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${voltageDetails.tn.badgeClass}`}>
                                {voltageDetails.tn.label}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Range Standards Info */}
                      <div className="p-3.5 bg-slate-50 border border-slate-150 rounded-2xl text-[10px] text-gray-500 leading-relaxed font-normal">
                        <span className="font-bold text-gray-700 uppercase tracking-wider block mb-1">Batas Tegangan Standard (PLN)</span>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <span className="font-semibold text-gray-600 block">Hubungan Antar Fasa (PP):</span>
                            <ul className="list-disc list-inside space-y-0.5 mt-0.5">
                              <li>Normal: <span className="font-mono text-gray-700 font-semibold">370V - 420V</span></li>
                              <li>Under: <span className="font-mono text-gray-700 font-medium">&lt;370V</span></li>
                              <li>Over: <span className="font-mono text-gray-700 font-medium">&gt;420V</span></li>
                            </ul>
                          </div>
                          <div>
                            <span className="font-semibold text-gray-600 block">Hubungan Fasa-Netral (PN):</span>
                            <ul className="list-disc list-inside space-y-0.5 mt-0.5">
                              <li>Normal: <span className="font-mono text-gray-700 font-semibold">198V - 231V</span></li>
                              <li>Under: <span className="font-mono text-gray-700 font-medium">&lt;198V</span></li>
                              <li>Over: <span className="font-mono text-gray-700 font-medium">&gt;231V</span></li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    </>
                  )
                )}

                    {/* MEASUREMENT TRIGGER BUTTONS */}
                    <div className="pt-2 flex flex-col space-y-2">
                      {detailPeriod === 'siang' && !selectedAnalysis.siang && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTrafoForMeasurement(selectedAnalysis.master, 'siang');
                          }}
                          className="w-full text-center py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-sm"
                        >
                          <Sun size={14} />
                          <span>Entri Data Pengukuran Siang</span>
                        </button>
                      )}
                      {detailPeriod === 'malam' && !selectedAnalysis.malam && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTrafoForMeasurement(selectedAnalysis.master, 'malam');
                          }}
                          className="w-full text-center py-2.5 bg-indigo-600 hover:bg-indigo-505 text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-sm"
                        >
                          <Moon size={14} />
                          <span>Entri Data Pengukuran Malam</span>
                        </button>
                      )}
                      {detailPeriod === 'puncak' && !selectedAnalysis.siang && !selectedAnalysis.malam && (
                        <div className="grid grid-cols-2 gap-2 w-full">
                          <button
                            type="button"
                            onClick={() => onSelectTrafoForMeasurement(selectedAnalysis.master, 'siang')}
                            className="text-center py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] rounded-xl cursor-pointer"
                          >
                            Entri Siang
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectTrafoForMeasurement(selectedAnalysis.master, 'malam')}
                            className="text-center py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] rounded-xl cursor-pointer"
                          >
                            Entri Malam
                          </button>
                        </div>
                      )}
                    </div>

                  </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>

    </div>
  );
}

const statusHexColors = {
  'Belum Terukur': '#9ca3af',
  'Underload': '#38bdf8',
  'Normal': '#10b981',
  'Unbalance': '#f59e0b',
  'Overload': '#f97316',
  'Overblast': '#f43f5e',
};
