import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { MasterTrafo, PengukuranData, AnalisaTrafo } from '../types';
import { Zap, AlertTriangle, Battery, ShieldAlert, Award, ArrowUpRight, Gauge, Layers } from 'lucide-react';

interface DashboardProps {
  master: MasterTrafo[];
  siang: { [trafoId: string]: PengukuranData };
  malam: { [trafoId: string]: PengukuranData };
  analisa: { [trafoId: string]: AnalisaTrafo };
}

export default function Dashboard({ master, siang, malam, analisa }: DashboardProps) {
  const [showFaq, setShowFaq] = useState(false);
  const [showOverloadAlarm, setShowOverloadAlarm] = useState(false);
  
  // 1. Core counters
  const totalTrafo = master.length;

  const siangTerukur = useMemo(() => {
    return Object.keys(siang).filter(id => {
      const data = siang[id];
      return data && (data.RS > 0 || data.RN > 0 || data.jurusans.some(j => j.r > 0 || j.s > 0 || j.t > 0));
    }).length;
  }, [siang]);

  const malamTerukur = useMemo(() => {
    return Object.keys(malam).filter(id => {
      const data = malam[id];
      return data && (data.RS > 0 || data.RN > 0 || data.jurusans.some(j => j.r > 0 || j.s > 0 || j.t > 0));
    }).length;
  }, [malam]);

  const siangBelumTerukur = Math.max(0, totalTrafo - siangTerukur);
  const malamBelumTerukur = Math.max(0, totalTrafo - malamTerukur);

  // 2. Loading Condition distribution
  const pembebananDistribution = useMemo(() => {
    const counts = {
      'Belum Terukur': 0,
      'Underload': 0,
      'Normal': 0,
      'Unbalance': 0,
      'Overload': 0,
      'Overblast': 0
    };

    master.forEach((m) => {
      const status = analisa[m.TrafoID]?.StatusPembebanan || 'Belum Terukur';
      if (counts[status] !== undefined) {
        counts[status]++;
      } else {
        counts['Belum Terukur']++;
      }
    });

    return counts;
  }, [master, analisa]);

  // 3. Brand distribution
  const brandDistribution = useMemo(() => {
    const brands: { [key: string]: number } = {};
    master.forEach((m) => {
      const b = (m.MerkTrafo || 'UNKNOWN').trim().toUpperCase();
      brands[b] = (brands[b] || 0) + 1;
    });

    return Object.entries(brands)
      .map(([name, count]) => ({
        name,
        count,
        percentage: totalTrafo > 0 ? (count / totalTrafo) * 100 : 0
      }))
      .sort((a, b) => b.count - a.count);
  }, [master, totalTrafo]);

  // 4. Capacity distribution (Updated categories: 100, 160, 200, 250, 315, 400, 630 kVA)
  const kapasitasGroups = [100, 160, 200, 250, 315, 400, 630];
  const kapasitasDistribution = useMemo(() => {
    const counts: { [key: number]: number } = {};
    kapasitasGroups.forEach(g => { counts[g] = 0; });

    master.forEach((m) => {
      const cap = m.Kapasitas;
      if (counts[cap] !== undefined) {
        counts[cap]++;
      } else {
        // Find closest
        let closest = kapasitasGroups[0];
        let minDiff = Math.abs(cap - closest);
        kapasitasGroups.forEach(g => {
          const d = Math.abs(cap - g);
          if (d < minDiff) {
            minDiff = d;
            closest = g;
          }
        });
        counts[closest] = (counts[closest] || 0) + 1;
      }
    });

    return kapasitasGroups.map(g => ({
      capacity: g,
      count: counts[g] || 0
    }));
  }, [master]);

  // 5. Age distribution
  // Current Year is 2026 based on workspace clock metadata
  const currentYear = 2026;
  const ageDistribution = useMemo(() => {
    const counts = {
      'UNKNOW': 0,
      '< 5 Tahun': 0,
      '5-10 Tahun': 0,
      '10-15 Tahun': 0,
      '15-25 Tahun': 0,
      '> 25 Tahun': 0
    };

    master.forEach((m) => {
      if (m.Tahun === 'UNKNOW' || !m.Tahun) {
        counts['UNKNOW']++;
      } else {
        const age = currentYear - m.Tahun;
        if (age < 5) counts['< 5 Tahun']++;
        else if (age <= 10) counts['5-10 Tahun']++;
        else if (age <= 15) counts['10-15 Tahun']++;
        else if (age <= 25) counts['15-25 Tahun']++;
        else counts['> 25 Tahun']++;
      }
    });

    return counts;
  }, [master]);

  // 6. Active jurusans per capacity
  const activeJurusansByKapasitas = useMemo(() => {
    const result: { [key: number]: number } = {};
    kapasitasGroups.forEach(g => { result[g] = 0; });

    master.forEach((m) => {
      const cap = m.Kapasitas;
      // We look at both siang and malam, determine which is the reference measurement
      const sData = siang[m.TrafoID];
      const mData = malam[m.TrafoID];

      // If either has active jurusan: count it
      const activeLinesCount = (dataMap: PengukuranData | undefined) => {
        if (!dataMap) return 0;
        let active = 0;
        dataMap.jurusans.forEach((jur) => {
          if (jur.r > 1 || jur.s > 1 || jur.t > 1) {
            active++;
          }
        });
        return active;
      };

      const maxActive = Math.max(activeLinesCount(sData), activeLinesCount(mData));
      
      // Map robustly to the closest capacity group
      let matchedGroup = kapasitasGroups[0];
      let minDiff = Math.abs(cap - matchedGroup);
      kapasitasGroups.forEach(g => {
        const d = Math.abs(cap - g);
        if (d < minDiff) {
          minDiff = d;
          matchedGroup = g;
        }
      });
      
      if (result[matchedGroup] !== undefined) {
        result[matchedGroup] += maxActive;
      }
    });

    return kapasitasGroups.map(g => ({
      capacity: g,
      activeCount: result[g] || 0
    }));
  }, [master, siang, malam]);

  // Total active jurusans across all capacity classes combined
  const totalActiveJurusansSum = useMemo(() => {
    return activeJurusansByKapasitas.reduce((sum, g) => sum + g.activeCount, 0);
  }, [activeJurusansByKapasitas]);

  // Top 10 Critical Conditions
  const issueLists = useMemo(() => {
    const unbalance: (AnalisaTrafo & { Gardu: string, Penyulang: string })[] = [];
    const overload: (AnalisaTrafo & { Gardu: string, Penyulang: string })[] = [];
    const overblast: (AnalisaTrafo & { Gardu: string, Penyulang: string })[] = [];
    const overVoltage: {
      TrafoID: string;
      Gardu: string;
      Penyulang: string;
      maxVal: number;
      maxPhase: string;
      maxPeriod: 'Siang' | 'Malam';
      displayText: string;
    }[] = [];

    master.forEach(m => {
      const an = analisa[m.TrafoID];
      if (an) {
        const item = { ...an, Gardu: m.Gardu, Penyulang: m.Penyulang };
        if (an.StatusPembebanan === 'Unbalance') unbalance.push(item);
        if (an.StatusPembebanan === 'Overload') overload.push(item);
        if (an.StatusPembebanan === 'Overblast') overblast.push(item);
      }

      // Calculate Over Voltage status dynamically using siang and malam measurements
      const siangData = siang[m.TrafoID];
      const malamData = malam[m.TrafoID];
      const overPhasesList: { phase: string; val: number; period: 'Siang' | 'Malam' }[] = [];

      const checkVoltages = (data: typeof siangData, period: 'Siang' | 'Malam') => {
        if (!data) return;
        if (data.RS > 420) overPhasesList.push({ phase: 'RS', val: data.RS, period });
        if (data.RT > 420) overPhasesList.push({ phase: 'RT', val: data.RT, period });
        if (data.ST > 420) overPhasesList.push({ phase: 'ST', val: data.ST, period });
        if (data.RN > 231) overPhasesList.push({ phase: 'RN', val: data.RN, period });
        if (data.SN > 231) overPhasesList.push({ phase: 'SN', val: data.SN, period });
        if (data.TN > 231) overPhasesList.push({ phase: 'TN', val: data.TN, period });
      };

      checkVoltages(siangData, 'Siang');
      checkVoltages(malamData, 'Malam');

      if (overPhasesList.length > 0) {
        overPhasesList.sort((a, b) => b.val - a.val);
        const maxItem = overPhasesList[0];
        const disp = overPhasesList.map(p => `${p.phase}: ${p.val}V (${p.period === 'Siang' ? 'Siang' : 'Malam'})`).join(', ');
        
        overVoltage.push({
          TrafoID: m.TrafoID,
          Gardu: m.Gardu,
          Penyulang: m.Penyulang,
          maxVal: maxItem.val,
          maxPhase: maxItem.phase,
          maxPeriod: maxItem.period,
          displayText: disp,
        });
      }
    });

    // Unbalance sorted by PersenUnbalance descending
    unbalance.sort((a, b) => (b.PersenUnbalance || 0) - (a.PersenUnbalance || 0));
    // Overload and Overblast sorted by PersenTotal descending
    overload.sort((a, b) => (b.PersenTotal || 0) - (a.PersenTotal || 0));
    overblast.sort((a, b) => (b.PersenTotal || 0) - (a.PersenTotal || 0));
    // Over Voltage sorted by maxVal descending
    overVoltage.sort((a, b) => b.maxVal - a.maxVal);

    return {
      unbalance: unbalance.slice(0, 10),
      overload: overload.slice(0, 10),
      overblast: overblast, // Show all
      overVoltage: overVoltage.slice(0, 10),
    };
  }, [master, analisa, siang, malam]);

  // 5.5. Overloaded Transformers (>80% loading capacity / status Overload or Overblast)
  const overloadedTrafos = useMemo(() => {
    return master
      .filter(m => {
        const an = analisa[m.TrafoID];
        return an && (an.PersenTotal > 80 || an.StatusPembebanan === 'Overload' || an.StatusPembebanan === 'Overblast');
      })
      .map(m => ({
        ...m,
        analisa: analisa[m.TrafoID]
      }))
      .sort((a, b) => (b.analisa?.PersenTotal || 0) - (a.analisa?.PersenTotal || 0));
  }, [master, analisa]);

  // SVG Chart Maximum Calculator helper
  const maxCapCount = Math.max(...kapasitasDistribution.map(g => g.count), 1);
  const maxActiveJur = Math.max(...activeJurusansByKapasitas.map(g => g.activeCount), 1);

  // Status Colors Mapping
  const statusColors = {
    'Belum Terukur': 'bg-gray-100 text-gray-600 border-gray-200 fill-gray-400',
    'Underload': 'bg-sky-50 text-sky-700 border-sky-100 fill-sky-400',
    'Normal': 'bg-emerald-50 text-emerald-700 border-emerald-100 fill-emerald-500',
    'Unbalance': 'bg-amber-50 text-amber-700 border-amber-100 fill-amber-500',
    'Overload': 'bg-orange-50 text-orange-700 border-orange-100 fill-orange-500',
    'Overblast': 'bg-rose-50 text-rose-700 border-rose-100 fill-rose-500',
  };

  const statusHexColors = {
    'Belum Terukur': '#9ca3af',
    'Underload': '#38bdf8',
    'Normal': '#10b981',
    'Unbalance': '#f59e0b',
    'Overload': '#f97316',
    'Overblast': '#f43f5e',
  };

  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  return (
    <div id="dashboard-tab" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-[#F9FAFB] tracking-tight flex flex-wrap items-center gap-2">
            Dashboard Ringkasan Real-Time
            {overloadedTrafos.length > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white animate-pulse shadow-xs">
                <span className="w-1.5 h-1.5 mr-1.5 rounded-full bg-white animate-ping"></span>
                🚨 {overloadedTrafos.length} UNIT OVERLOAD
              </span>
            )}
          </h2>
          <p className="text-sm text-gray-500">Evaluasi pembebanan trafo, klasifikasi fasa, dan total kerugian (losses)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {overloadedTrafos.length > 0 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 animate-pulse">
              <span className="w-1.5 h-1.5 mr-1.5 rounded-full bg-rose-500"></span>
              Peringatan Beban Lebih Aktif
            </span>
          )}
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-100">
            <span className="w-1.5 h-1.5 mr-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            Koneksi Sinkron
          </span>
        </div>
      </div>

      {/* Sync Issue FAQ Alert Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 shadow-xs transition-all">
        <div 
          onClick={() => setShowFaq(!showFaq)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center space-x-3 text-amber-805">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping shrink-0" />
            <div className="font-bold text-xs md:text-sm text-amber-900">
              💡 Rekan Anda Sudah Input Data Tapi Tidak Muncul di Sini / Google Sheets? Klik untuk Solusinya
            </div>
          </div>
          <button className="text-xs font-bold text-amber-700 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-xl transition">
            {showFaq ? 'Sembunyikan' : 'Lihat Solusi ↗'}
          </button>
        </div>

        {showFaq && (
          <div className="mt-4 pt-4 border-t border-amber-200/60 space-y-3 text-amber-950">
            <p className="text-xs font-semibold leading-relaxed">
              <span className="text-amber-900 font-bold block mb-1">Mengapa Hal Ini Terjadi?</span>
              Saat rekan Anda menyimpan data sore tadi, kemungkinan besar status Google Sheets di aplikasinya sedang <span className="text-rose-700 font-bold">Terputus / Expired / Belum Login</span>. Akibatnya, datanya tersimpan <span className="text-indigo-800">sanya aman di memori lokal HP/Laptop rekan Anda tersebut</span>, namun belum sempat dikirim (Push) ke Google Spreadsheet online.
            </p>
            <div className="p-4 bg-white/80 border border-amber-200/50 rounded-2xl md:grid md:grid-cols-2 md:gap-5 space-y-3 md:space-y-0">
              <div>
                <h5 className="text-xs font-black text-amber-900 mb-1.5 uppercase tracking-wider">Langkah Rekan Anda (Wajib):</h5>
                <ol className="list-decimal pl-4.5 text-[11px] space-y-1 text-amber-900 leading-relaxed font-semibold">
                  <li>Minta rekan Anda membuka <span className="font-bold text-indigo-700">HP / Laptop yang ia gunakan</span> saat memasukkan data tadi sore.</li>
                  <li>Buka aplikasi Si-BETA di perangkat tersebut, lalu berpindah ke tab <strong className="text-indigo-900">Google Sheets</strong>.</li>
                  <li>Klik tombol <strong className="text-indigo-600 bg-white px-2 py-0.5 rounded border border-indigo-200 text-[10px]">HUBUNGKAN GOOGLE SHEETS</strong> dan login dengan opsi Google.</li>
                  <li>Selesai! Sistem akan otomatis mem-push data lokal mereka yang "berbeda" langsung ke Spreadsheet dalam waktu 2 detik saja.</li>
                </ol>
              </div>
              <div className="border-t md:border-t-0 md:border-l border-amber-200/60 pt-3 md:pt-0 md:pl-5">
                <h5 className="text-xs font-black text-amber-900 mb-1.5 uppercase tracking-wider">Langkah Anda Selanjutnya:</h5>
                <ol className="list-decimal pl-4.5 text-[11px] space-y-1 text-amber-900 leading-relaxed font-semibold">
                  <li>Setelah rekan Anda berhasil melakukan langkah di sebelah kiri, buka tab <strong className="text-indigo-900">Google Sheets</strong> di HP/Laptop Anda.</li>
                  <li>Pastikan Anda sudah login, lalu klik tombol <strong className="text-indigo-600 bg-white px-2 py-0.5 rounded border border-indigo-200 text-[10px]">TARIK / PULL DATA</strong>.</li>
                  <li>Hebat! Seluruh data hasil ukur rekan Anda akan langsung masuk ke perangkat Anda dan terintegrasi aman secara 2-Arah tanpa risiko menimpa data yang ada.</li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Alarm Overload Emergency Warning Banner */}
      {overloadedTrafos.length > 0 && showOverloadAlarm && (
        <div className="bg-rose-50 dark:bg-rose-950/20 border-2 border-rose-300 dark:border-rose-900 rounded-3xl p-5 shadow-xs relative overflow-hidden transition-all">
          <div className="absolute right-0 top-0 bottom-0 opacity-10 flex items-center pr-6 pointer-events-none">
            <ShieldAlert size={120} className="text-rose-700 dark:text-rose-450" />
          </div>
          <div className="flex flex-col sm:flex-row items-start gap-4 z-10 relative">
            <div className="p-3 bg-rose-100 dark:bg-rose-900/50 rounded-2xl text-rose-700 dark:text-rose-300 shrink-0 border border-rose-200 dark:border-rose-800 shadow-xs animate-pulse">
              <AlertTriangle size={24} className="animate-bounce" />
            </div>
            <div className="flex-1 w-full">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-2 mb-2 border-b border-rose-200/50 dark:border-rose-900/45">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-600 text-white animate-pulse">
                    ALARM OVERLOAD (&gt;80%) DETEKSI AKTIF
                  </span>
                  <span className="text-xs font-bold text-rose-800 dark:text-rose-300">
                    {overloadedTrafos.length} Gardu membutuhkan penanganan segera
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOverloadAlarm(false)}
                  className="px-2.5 py-1 text-xs font-black text-rose-800 dark:text-rose-300 bg-rose-150/40 dark:bg-rose-900/20 hover:bg-rose-200/50 rounded-lg transition-all duration-150 cursor-pointer border border-rose-200/40"
                >
                  Sembunyikan ✕
                </button>
              </div>
              <h3 className="text-sm font-black text-rose-950 dark:text-rose-100">
                Segera Lakukan Inspeksi Beban & Penyeimbangan Fasa pada Gardu Kritis Berikut:
              </h3>
              <p className="text-xs text-rose-800 dark:text-rose-350 leading-relaxed mt-1 font-medium">
                Suhu trafo yang terlalu tinggi akibat overload di atas 80% dapat mempercepat degradasi minyak trafo, isolasi kertas, dan risiko ledakan gardu. Rekomendasi porsi beban:
              </p>
              
              <div className="flex flex-wrap gap-2.5 mt-3.5 max-w-5xl">
                {overloadedTrafos.map(ot => {
                  const percentVal = ot.analisa?.PersenTotal || 0;
                  const isCriticalOverblast = percentVal > 100;
                  return (
                    <div 
                      key={ot.TrafoID} 
                      className={`flex items-center space-x-2 bg-white dark:bg-slate-900 border ${isCriticalOverblast ? 'border-red-400 dark:border-red-800' : 'border-rose-200 dark:border-rose-800'} rounded-xl px-3 py-1.5 shadow-xs hover:scale-105 transition duration-150`}
                    >
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-slate-900 dark:text-slate-100">Gardu {ot.Gardu}</span>
                        <span className="text-[9.5px] text-slate-400 font-bold">{ot.Penyulang || 'Penyulang N/A'}</span>
                      </div>
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                      <span className={`text-xs font-mono font-black px-2 py-0.5 rounded ${isCriticalOverblast ? 'bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 animate-pulse' : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'}`}>
                        {percentVal.toFixed(1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mini Overload Alarm (Collapsed View to save space) */}
      {overloadedTrafos.length > 0 && !showOverloadAlarm && (
        <div className="bg-rose-50/70 dark:bg-rose-950/10 border border-dashed border-rose-300 dark:border-rose-900 rounded-2xl px-4 py-2.5 shadow-xs flex items-center justify-between transition-all duration-150">
          <div className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>
            <span className="text-xs font-bold text-rose-900 dark:text-rose-200">
              🚨 Terdeteksi <strong className="font-extrabold text-red-600">{overloadedTrafos.length} Unit Gardu</strong> Overload (&gt;80%)
            </span>
          </div>
          <button 
            type="button"
            onClick={() => setShowOverloadAlarm(true)}
            className="text-[11px] font-black text-rose-700 dark:text-rose-350 hover:underline px-2.5 py-1 rounded-lg transition duration-150 cursor-pointer bg-white dark:bg-slate-900 border border-rose-200/50"
          >
            Tampilkan Detail Rinci ↗
          </button>
        </div>
      )}

      {/* STAT CARDS GRID */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {/* Total Trafo */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Trafo</span>
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
              <Layers size={18} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-bold text-gray-900">{totalTrafo}</h3>
            <p className="text-xs text-gray-400 mt-1">Aset Gardu Terdata</p>
          </div>
        </motion.div>

        {/* Siang Terukur */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Beban Siang Terukur</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <Gauge size={18} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-bold text-amber-700">{siangTerukur}</h3>
            <p className="text-xs text-amber-500 mt-1">
              {totalTrafo > 0 ? ((siangTerukur / totalTrafo) * 100).toFixed(1) : 0}% Kapasitas Terukur
            </p>
          </div>
        </motion.div>

        {/* Malam Terukur */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Beban Malam Terukur</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Zap size={18} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-bold text-indigo-700">{malamTerukur}</h3>
            <p className="text-xs text-indigo-500 mt-1">
              {totalTrafo > 0 ? ((malamTerukur / totalTrafo) * 100).toFixed(1) : 0}% Kapasitas Terukur
            </p>
          </div>
        </motion.div>

        {/* Siang Belum Terukur */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Siang Belum Terukur</span>
            <div className="p-2 rounded-xl bg-gray-50 text-gray-500">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-bold text-gray-700">{siangBelumTerukur}</h3>
            <p className="text-xs text-rose-500 font-medium mt-1">Sisa {siangBelumTerukur} Gardu</p>
          </div>
        </motion.div>

        {/* Malam Belum Terukur */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Malam Belum Terukur</span>
            <div className="p-2 rounded-xl bg-slate-50 text-slate-500">
              <ShieldAlert size={18} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-bold text-gray-700">{malamBelumTerukur}</h3>
            <p className="text-xs text-rose-500 font-medium mt-1">Sisa {malamBelumTerukur} Gardu</p>
          </div>
        </motion.div>
      </div>

      {/* DETAILED CHARTS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* DONUT - DISTRIBUSI PEMBEBANAN */}
        <div className="lg:col-span-1 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-bold text-gray-800 tracking-tight">Kondisi Pembebanan Trafo</h4>
            <p className="text-xs text-gray-400 mt-1">Berdasarkan hasil pengukuran pembebanan puncak terbesar</p>
          </div>

          <div className="relative py-6 flex justify-center">
            {/* Native SVG Circular Donut Chart */}
            <svg width="180" height="180" viewBox="0 0 180 180" className="transform -rotate-90">
              <circle cx="90" cy="90" r="70" fill="transparent" stroke="#f3f4f6" strokeWidth="16" />
              {(() => {
                let accumulatedPercent = 0;
                return Object.entries(pembebananDistribution).map(([status, count]) => {
                  const percent = totalTrafo > 0 ? ((count as number) / totalTrafo) * 100 : 0;
                  if (percent <= 0) return null;

                  const circumference = 2 * Math.PI * 70;
                  const strokeDasharray = `${(percent / 100) * circumference} ${circumference}`;
                  const strokeDashoffset = -accumulator(accumulatedPercent, circumference);

                  accumulatedPercent += percent;

                  return (
                    <circle
                      key={status}
                      cx="90"
                      cy="90"
                      r="70"
                      fill="transparent"
                      stroke={statusHexColors[status as keyof typeof statusHexColors]}
                      strokeWidth="18"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-500 hover:stroke-[22px] cursor-pointer"
                      title={`${status}: ${count}`}
                    />
                  );
                });
              })()}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-3xl font-black text-gray-800">{totalTrafo}</span>
              <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Aset</span>
            </div>
          </div>

          <div className="space-y-2 mt-2">
            {Object.entries(pembebananDistribution).map(([status, count]) => {
              const pct = totalTrafo > 0 ? ((count as number) / totalTrafo) * 100 : 0;
              return (
                <div key={status} className="flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-2">
                    <span 
                      className="w-2.5 h-2.5 rounded-full" 
                      style={{ backgroundColor: statusHexColors[status as keyof typeof statusHexColors] }}
                    ></span>
                    <span className="text-gray-600 font-medium">{status}</span>
                  </div>
                  <div className="text-gray-900 font-semibold space-x-2">
                    <span>{count} unit</span>
                    <span className="text-gray-400">({pct.toFixed(1)}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* BAR - DISTRIBUSI KAPASITAS ASET */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <h4 className="text-sm font-bold text-gray-800 tracking-tight">Distribusi Kapasitas Trafo Terpasang (kVA)</h4>
              <p className="text-xs text-gray-400 mt-1">Aset terklasifikasi menurut standar kapasitas PLN</p>
            </div>
            <div className="text-[10px] bg-slate-150 px-2 py-1 rounded text-gray-500 font-semibold uppercase">
              Grafik 2D-Column
            </div>
          </div>

          {/* Solid 2D Column Chart */}
          <div className="mt-8 flex-1 flex flex-col justify-end">
            <div className="relative h-56 w-full flex items-end justify-between">
              {/* Backgrid Coordinate Lines */}
              <div className="absolute inset-x-0 bottom-6 top-10 flex flex-col justify-between pointer-events-none z-0">
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
              </div>

              {/* Bars container */}
              <div className="relative z-10 w-full flex items-end justify-between h-full px-1">
                {kapasitasDistribution.map((group, index) => {
                  const heightPct = group.count > 0 ? (group.count / maxCapCount) * 60 : 0; // scale nicely inside h-56 to leave space for labels
                  const pct = totalTrafo > 0 ? (group.count / totalTrafo) * 100 : 0;
                  return (
                    <div key={group.capacity} className="flex-1 flex flex-col items-center group relative mx-1.5 h-full justify-end">
                      {/* Top Absolute & Percentage Label */}
                      <div className="mb-2 flex flex-col items-center transition-all duration-200 group-hover:scale-105">
                        <span className="text-[11px] font-black text-slate-800 font-mono leading-none">
                          {group.count} <span className="text-[8px] font-normal text-slate-400">unit</span>
                        </span>
                        <span className="text-[9px] font-bold text-indigo-500 mt-0.5 mt-px leading-none bg-indigo-50/50 px-1 py-0.5 rounded">
                          {pct.toFixed(1)}%
                        </span>
                      </div>

                      {/* Tooltip on hover */}
                      <div className="absolute -top-12 scale-0 group-hover:scale-100 transition-all duration-200 bg-gray-950 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg shadow-xl pointer-events-none z-30">
                        {group.count} Unit ({pct.toFixed(1)}%) dari total {totalTrafo} trafo
                      </div>

                      {/* 2D Bar Pillar */}
                      <div className="w-full bg-slate-50/50 rounded-t-xl h-full flex flex-col justify-end overflow-hidden border border-dashed border-slate-100/80 max-h-[140px]">
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${heightPct}%` }}
                          transition={{ delay: index * 0.04, duration: 0.6 }}
                          className="w-full bg-gradient-to-t from-indigo-500 via-indigo-400 to-purple-400 group-hover:from-indigo-600 group-hover:via-indigo-500 group-hover:to-purple-500 rounded-t-lg shadow-[0_4px_12px_rgba(99,102,241,0.25)]"
                        />
                      </div>
                      
                      {/* X-axis label */}
                      <span className="text-[10px] font-extrabold text-slate-500 mt-2 truncate w-full text-center tracking-tight border-t border-slate-100/70 pt-1">
                        {group.capacity} kVA
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="text-center text-[9px] text-slate-400 uppercase tracking-wider font-extrabold mt-3">Sumbu X: Kapasitas Trafo Terpasang</div>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* LINE/BAR - ACTIVE JURUSAN PER KAPASITAS */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-gray-50">
            <div>
              <h4 className="text-sm font-bold text-gray-800 tracking-tight">Jumlah Jurusan pada tiap Kapasitas Trafo</h4>
              <p className="text-xs text-gray-400 mt-1">Jumlah sirkuit keluar (feeder) aktif (&gt;1 Ampere) per kelas kapasitas</p>
            </div>
            <div className="flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-110 px-3 py-1.5 rounded-xl shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Total Jurusan Aktif:</span>
              <span className="text-sm font-black text-emerald-700 font-mono">{totalActiveJurusansSum}</span>
            </div>
          </div>

          <div className="mt-8 flex-1 flex flex-col justify-end">
            <div className="relative h-56 w-full flex items-end justify-between">
              {/* Backgrid Coordinate Lines */}
              <div className="absolute inset-x-0 bottom-6 top-10 flex flex-col justify-between pointer-events-none z-0">
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
                <div className="border-b border-dashed border-slate-100/70 w-full h-px"></div>
              </div>

              {/* Bars container */}
              <div className="relative z-10 w-full flex items-end justify-between h-full px-1">
                {activeJurusansByKapasitas.map((group, index) => {
                  const heightPct = group.activeCount > 0 ? (group.activeCount / maxActiveJur) * 60 : 0; // scale nicely inside h-56
                  const pct = totalActiveJurusansSum > 0 ? (group.activeCount / totalActiveJurusansSum) * 100 : 0;
                  return (
                    <div key={group.capacity} className="flex-1 flex flex-col items-center group relative mx-2 h-full justify-end">
                      {/* Top Absolute & Percentage Label */}
                      <div className="mb-2 flex flex-col items-center transition-all duration-200 group-hover:scale-105">
                        <span className="text-[11px] font-black text-slate-800 font-mono leading-none">
                          {group.activeCount} <span className="text-[8px] font-normal text-slate-400">sirkt</span>
                        </span>
                        <span className="text-[9px] font-bold text-teal-600 mt-0.5 mt-px leading-none bg-teal-50/50 px-1 py-0.5 rounded">
                          {pct.toFixed(1)}%
                        </span>
                      </div>

                      {/* Tooltip on hover */}
                      <div className="absolute -top-12 scale-0 group-hover:scale-100 transition-all duration-200 bg-gray-950 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg shadow-xl pointer-events-none z-30">
                        {group.activeCount} Jurusan Aktif ({pct.toFixed(1)}%) dari total {totalActiveJurusansSum}
                      </div>

                      {/* 2D Bar Pillar */}
                      <div className="w-full bg-slate-50/50 rounded-t-xl h-full flex flex-col justify-end overflow-hidden border border-dashed border-slate-100/80 max-h-[140px]">
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${heightPct}%` }}
                          transition={{ delay: index * 0.04 + 0.15, duration: 0.6 }}
                          className="w-full bg-gradient-to-t from-teal-500 via-teal-400 to-emerald-400 group-hover:from-teal-600 group-hover:via-teal-500 group-hover:to-emerald-500 rounded-t-lg shadow-[0_4px_12px_rgba(20,184,166,0.25)]"
                        />
                      </div>
                      
                      {/* X-axis label */}
                      <span className="text-[10px] font-extrabold text-slate-500 mt-2 truncate w-full text-center tracking-tight border-t border-slate-100/70 pt-1">
                        {group.capacity} kVA
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="text-center text-[9px] text-slate-400 uppercase tracking-wider font-extrabold mt-3">Sumbu X: Kapasitas Trafo Terpasang</div>
          </div>
        </div>

        {/* GRID/BENTO - AGE OF TRAFOS */}
        <div className="lg:col-span-1 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-bold text-gray-800 tracking-tight">Jumlah Trafo Berdasarkan Tahunnya</h4>
            <p className="text-xs text-gray-400 mt-1">Aset menurut durasi pemakaian (Tahun {currentYear})</p>
          </div>

          <div className="grid grid-cols-2 gap-3 my-4">
            {Object.entries(ageDistribution).map(([category, count]) => {
              const countNum = count as number;
              const bgOpacity = countNum > 0 ? 'bg-indigo-50/50 text-indigo-700 border-indigo-100/50' : 'bg-gray-50/50 text-gray-400 border-gray-100';
              return (
                <div key={category} className={`p-3 rounded-xl border flex flex-col justify-between ${bgOpacity} transition-all`}>
                  <span className="text-[10px] font-bold uppercase tracking-wider truncate block">{category}</span>
                  <div className="mt-2 flex items-baseline space-x-1">
                    <span className="text-lg font-black">{countNum}</span>
                    <span className="text-[10px] text-gray-400 font-semibold">unit</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-[10px] text-gray-400 bg-gray-50 p-2.5 rounded-lg font-medium border border-gray-100 leading-relaxed">
            * Umur trafo dihitung otomatis: <span className="font-mono text-gray-600">Tahun Saat Ini - Tahun Trafo</span>. Tahun tidak valid diklasifikasikan sebagai <span className="font-semibold text-gray-600">UNKNOW</span>.
          </div>
        </div>

      </div>

      {/* BRAND SUMMARY TABLE */}
      <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-bold text-gray-800 tracking-tight">Jumlah Trafo Berdasarkan Merk</h4>
            <p className="text-xs text-gray-400 mt-1">Proporsi manufaktur trafo dalam sistem distribusi</p>
          </div>
          <span className="text-xs text-gray-400 font-semibold">Total {brandDistribution.length} Pabrikan</span>
        </div>

        <div className="overflow-x-auto max-h-56 scrollbar-thin scrollbar-thumb-gray-200">
          <table className="min-w-full divide-y divide-gray-100">
            <thead>
              <tr className="text-left text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                <th className="py-2.5 px-3">No</th>
                <th className="py-2.5 px-3">Nama Pabrikan</th>
                <th className="py-2.5 px-3 text-right">Jumlah Aset</th>
                <th className="py-2.5 px-3">Persentase Proporsional</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {brandDistribution.map((item, index) => (
                <tr key={item.name} className="text-xs hover:bg-gray-50/50">
                  <td className="py-2 px-3 text-gray-400 font-mono">{index + 1}</td>
                  <td className="py-2 px-3 text-gray-900 font-semibold">{item.name}</td>
                  <td className="py-2 px-3 text-right text-gray-700 font-mono font-semibold">{item.count} unit</td>
                  <td className="py-2 px-3 w-1/2">
                    <div className="flex items-center space-x-3">
                      <div className="flex-1 bg-gray-100 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-500 h-full rounded-full" 
                          style={{ width: `${item.percentage}%` }}
                        ></div>
                      </div>
                      <span className="text-gray-500 font-semibold w-10 text-right">{item.percentage.toFixed(1)}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CRITICAL CONDITIONS TABLES */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* Unbalance */}
        <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-2">
            <h4 className="text-sm font-bold text-amber-700 flex items-center">Top 10 Unbalance</h4>
            <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">Unbalance</span>
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {issueLists.unbalance.length === 0 ? <p className="text-xs text-gray-400 text-center py-4 bg-gray-50 rounded-lg">Tidak ada data Gardu Unbalance</p> : issueLists.unbalance.map((item, idx) => (
              <div key={item.TrafoID} className="flex justify-between items-center text-xs p-3 bg-amber-50/50 rounded-xl border border-amber-100">
                <div className="flex flex-col">
                  <span className="font-bold text-amber-900">{idx + 1}. Gardu {item.Gardu}</span>
                  <span className="text-[10px] text-amber-700 mt-1">{item.Penyulang || 'Penyulang: Tidak Diketahui'}</span>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className="font-mono font-bold text-amber-600 bg-white border border-amber-200 px-2 py-0.5 rounded-md">{item.PersenUnbalance.toFixed(1)}%</span>
                  <span className="text-[9px] text-amber-500 uppercase font-semibold tracking-wider mt-1">Unbalance</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Overload */}
        <div className="bg-white p-5 rounded-2xl border border-orange-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-2">
            <h4 className="text-sm font-bold text-orange-700 flex items-center">Top 10 Overload</h4>
            <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">Overload</span>
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {issueLists.overload.length === 0 ? <p className="text-xs text-gray-400 text-center py-4 bg-gray-50 rounded-lg">Tidak ada data Gardu Overload</p> : issueLists.overload.map((item, idx) => (
              <div key={item.TrafoID} className="flex justify-between items-center text-xs p-3 bg-orange-50/50 rounded-xl border border-orange-100">
                <div className="flex flex-col">
                  <span className="font-bold text-orange-900">{idx + 1}. Gardu {item.Gardu}</span>
                  <span className="text-[10px] text-orange-700 mt-1">{item.Penyulang || 'Penyulang: Tidak Diketahui'}</span>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className="font-mono font-bold text-orange-600 bg-white border border-orange-200 px-2 py-0.5 rounded-md">{item.PersenTotal.toFixed(1)}%</span>
                  <span className="text-[9px] text-orange-500 uppercase font-semibold tracking-wider mt-1">Beban</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Overblast */}
        <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-gray-150 pb-2">
            <h4 className="text-sm font-bold text-rose-700 flex items-center">All Overblast Trafo</h4>
            <span className="bg-rose-100 text-rose-700 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
              Overblast
            </span>
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {issueLists.overblast.length === 0 ? <p className="text-xs text-gray-400 text-center py-4 bg-gray-50 rounded-lg">Aman, Tidak ada Gardu Overblast</p> : issueLists.overblast.map((item, idx) => (
              <div key={item.TrafoID} className="flex justify-between items-center text-xs p-3 bg-rose-50/50 rounded-xl border border-rose-200">
                <div className="flex flex-col">
                  <span className="font-bold text-rose-900">{idx + 1}. Gardu {item.Gardu}</span>
                  <span className="text-[10px] text-rose-700 mt-1">{item.Penyulang || 'Penyulang: Tidak Diketahui'}</span>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className="font-mono font-black text-rose-600 bg-white border border-rose-200 px-2 py-0.5 rounded-md text-sm">{item.PersenTotal.toFixed(1)}%</span>
                  <span className="text-[9px] text-rose-500 uppercase font-semibold tracking-wider mt-1">Kritis (Beban)</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Over Voltage */}
        <div className="bg-white p-5 rounded-2xl border border-violet-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-gray-150 pb-2">
            <h4 className="text-sm font-bold text-violet-700 flex items-center">Top 10 Over Voltage</h4>
            <span className="bg-violet-100 text-violet-700 px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse"></span>
              Over Voltage
            </span>
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {issueLists.overVoltage.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-4 bg-gray-50 rounded-lg">Aman, Tidak ada Gardu Over Voltage</p>
            ) : (
              issueLists.overVoltage.map((item, idx) => (
                <div key={`${item.TrafoID}-${idx}`} className="flex justify-between items-center text-xs p-3 bg-violet-50/40 rounded-xl border border-violet-100">
                  <div className="flex flex-col">
                    <span className="font-bold text-violet-950">{idx + 1}. Gardu {item.Gardu}</span>
                    <span className="text-[10px] text-violet-700 mt-1">{item.Penyulang || 'Penyulang: Tidak Diketahui'}</span>
                  </div>
                  <div className="flex flex-col items-end shrink-0 max-w-[50%]">
                    <span className="font-mono font-bold text-violet-600 bg-white border border-violet-200 px-2 py-0.5 rounded-md text-right whitespace-nowrap">
                      {item.maxPhase}: {item.maxVal}V
                    </span>
                    <span className="text-[9px] text-violet-500 uppercase font-bold tracking-wider mt-1 hover:underline cursor-help" title={item.displayText}>
                      {item.maxPeriod}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

    </div>
  );
}

// Simple reducer to accumulate percentage positions on pie slices
function accumulator(index: number, val: number) {
  return (index / 100) * val;
}
