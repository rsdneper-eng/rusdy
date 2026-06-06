import React, { useState, useEffect, useMemo } from 'react';
import { MasterTrafo, PengukuranData, JurusanData, DatabaseState } from '../types';
import { calculateAnalisa } from '../utils/calculations';
import { ShieldCheck, Zap, Activity, Clock, User, Check, ArrowRightLeft, Cpu } from 'lucide-react';
import { motion } from 'motion/react';

interface InputPengukuranProps {
  trafo: MasterTrafo | null;
  masterList: MasterTrafo[];
  existingState: DatabaseState;
  initialType: 'siang' | 'malam';
  onUpdateDbState: (updateFn: (prev: DatabaseState) => DatabaseState) => void;
  onGoToTab: (tab: string) => void;
  onClearSelectedTrafo: () => void;
}

export default function InputPengukuran({
  trafo,
  masterList,
  existingState,
  initialType,
  onUpdateDbState,
  onGoToTab,
  onClearSelectedTrafo,
}: InputPengukuranProps) {
  // Toggle between Siang/Malam
  const [measurementType, setMeasurementType] = useState<'siang' | 'malam'>(initialType);

  // If trafo is changed or initialType is set relative to external action, align states
  useEffect(() => {
    setMeasurementType(initialType);
  }, [initialType, trafo]);

  // Real-time dynamic device clock state
  const [deviceTime, setDeviceTime] = useState<Date>(new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setDeviceTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentDeviceDate = useMemo(() => {
    const year = deviceTime.getFullYear();
    const month = String(deviceTime.getMonth() + 1).padStart(2, '0');
    const day = String(deviceTime.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, [deviceTime]);

  const currentDeviceTime = useMemo(() => {
    const hours = String(deviceTime.getHours()).padStart(2, '0');
    const minutes = String(deviceTime.getMinutes()).padStart(2, '0');
    const seconds = String(deviceTime.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }, [deviceTime]);

  // 1. Selector states in case no Trafo is selected yet
  const [selectedTrafoId, setSelectedTrafoId] = useState<string>('');
  
  const activeTrafo = useMemo(() => {
    if (trafo) return trafo;
    return masterList.find(m => m.TrafoID === selectedTrafoId) || null;
  }, [trafo, masterList, selectedTrafoId]);

  // 2. Voltages states
  const [rs, setRs] = useState<number>(398);
  const [rt, setRt] = useState<number>(397);
  const [st, setSt] = useState<number>(396);
  const [rn, setRn] = useState<number>(230);
  const [sn, setSn] = useState<number>(231);
  const [tn, setTn] = useState<number>(232);

  // 3. Officer/Petugas Name state
  const [namaPetugas, setNamaPetugas] = useState('');

  // 4. Jurusan J1 - J10 rows
  const [jurusans, setJurusans] = useState<JurusanData[]>(() => {
    return Array.from({ length: 10 }, () => ({
      r: 0, s: 0, t: 0, n: 0,
      nh_r: 0, nh_s: 0, nh_t: 0
    }));
  });

  // Prepopulate form if existing measurements are available in database
  useEffect(() => {
    if (activeTrafo) {
      const dbRecord = measurementType === 'siang'
        ? existingState.siang[activeTrafo.TrafoID]
        : existingState.malam[activeTrafo.TrafoID];

      if (dbRecord) {
        setRs(dbRecord.RS || 0);
        setRt(dbRecord.RT || 0);
        setSt(dbRecord.ST || 0);
        setRn(dbRecord.RN || 0);
        setSn(dbRecord.SN || 0);
        setTn(dbRecord.TN || 0);
        setNamaPetugas(dbRecord.NamaPetugas || '');
        setJurusans(dbRecord.jurusans.map(j => ({ ...j })));
      } else {
        // Reset defaults
        setRs(398); setRt(397); setSt(396);
        setRn(230); setSn(231); setTn(232);
        setNamaPetugas('');
        setJurusans(Array.from({ length: 10 }, () => ({
          r: 0, s: 0, t: 0, n: 0,
          nh_r: 0, nh_s: 0, nh_t: 0
        })));
      }
    }
  }, [activeTrafo, measurementType, existingState]);

  // Handle cell text input changing inside juror array
  const handleCellChange = (rowIndex: number, field: keyof JurusanData, value: string) => {
    const isNhFuse = field === 'nh_r' || field === 'nh_s' || field === 'nh_t';
    const parsed = isNhFuse ? value : (parseFloat(value) || 0);
    setJurusans(prev => {
      const next = [...prev];
      next[rowIndex] = {
        ...next[rowIndex],
        [field]: parsed
      } as any;
      return next;
    });
  };

  // Instant on-the-fly estimated calculations
  const liveStats = useMemo(() => {
    if (!activeTrafo) return null;
    const cap = activeTrafo.Kapasitas || 100;

    let totR = 0, totS = 0, totT = 0, totN = 0;
    let activeJurusans = 0;

    jurusans.forEach((j) => {
      totR += j.r;
      totS += j.s;
      totT += j.t;
      totN += j.n;

      if (j.r > 1 || j.s > 1 || j.t > 1) {
        activeJurusans++;
      }
    });

    const kvaR = (totR * rn) / 1000;
    const kvaS = (totS * sn) / 1000;
    const kvaT = (totT * tn) / 1000;

    const capPerPhase = cap / 3;
    const persenR = (kvaR / capPerPhase) * 100;
    const persenS = (kvaS / capPerPhase) * 100;
    const persenT = (kvaT / capPerPhase) * 100;

    const avgVoltage = (rn + sn + tn) / 3;
    const sumI = totR + totS + totT;
    const persenTotal = (((sumI * avgVoltage) / 1000) / cap) * 100;

    // Unbalance
    const avgI = sumI / 3;
    let unbalance = 0;
    if (avgI > 0) {
      unbalance = ((Math.abs((totR / avgI) - 1) + Math.abs((totS / avgI) - 1) + Math.abs((totT / avgI) - 1)) / 3) * 100;
    }

    return {
      totalCurrent: sumI,
      persenR,
      persenS,
      persenT,
      persenTotal,
      unbalance,
      activeJurusans
    };
  }, [activeTrafo, jurusans, rn, sn, tn]);

  // Handle Save Measurement button click
  const handleSaveMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrafo) {
      alert('Pilih Gardu Trafo terlebih dahulu!');
      return;
    }

    const payload: PengukuranData = {
      UkurID: `${measurementType.toUpperCase()}-${activeTrafo.TrafoID}`,
      TrafoID: activeTrafo.TrafoID,
      RS: Number(rs),
      RT: Number(rt),
      ST: Number(st),
      RN: Number(rn),
      SN: Number(sn),
      TN: Number(tn),
      jurusans: jurusans.map(j => ({ ...j })),
      TanggalUkur: currentDeviceDate,
      JamUkur: currentDeviceTime,
      NamaPetugas: namaPetugas.trim() || 'Petugas Lapangan',
    };

    onUpdateDbState((prev) => {
      const nextSiang = { ...prev.siang };
      const nextMalam = { ...prev.malam };

      if (measurementType === 'siang') {
        nextSiang[activeTrafo.TrafoID] = payload;
      } else {
        nextMalam[activeTrafo.TrafoID] = payload;
      }

      // Re-run the Analisa immediately using the newest measurements
      const nextAnalisa = { ...prev.analisa };
      nextAnalisa[activeTrafo.TrafoID] = calculateAnalisa(
        activeTrafo,
        nextSiang[activeTrafo.TrafoID] || null,
        nextMalam[activeTrafo.TrafoID] || null
      );

      return {
        ...prev,
        siang: nextSiang,
        malam: nextMalam,
        analisa: nextAnalisa,
      };
    });

    alert(`Data Pengukuran ${measurementType.toUpperCase()} untuk Gardu ${activeTrafo.Gardu} berhasil disimpan dan dianalisis sementara!`);
    onGoToTab('analisa');
  };

  return (
    <div className="space-y-6">
      
      {/* HEADER BAR */}
      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight">Input Hasil Pengukuran Trafo</h2>
          <p className="text-sm text-gray-500">Pendataan arus beban 3-Fasa pada PHBTR J1-J10 beserta NH-Fuse terpasang</p>
        </div>

        {activeTrafo && (
          <button
            onClick={onClearSelectedTrafo}
            className="text-xs font-bold text-gray-400 hover:text-gray-600 border border-gray-150 rounded-xl px-3 py-1.5 bg-white hover:bg-gray-50 transition cursor-pointer"
          >
            Pilih Gardu Lain
          </button>
        )}
      </div>

      {/* SELECTOR AND ACTIVE TRAFO BANNER */}
      {!activeTrafo ? (
        <div className="bg-white p-6 rounded-2xl border border-gray-150 shadow-sm space-y-4">
          <div className="flex items-center space-x-3 text-amber-600 mb-2">
            <Activity size={24} className="animate-pulse" />
            <h3 className="font-bold text-sm text-gray-800">Petugas Harus Memilih Gardu Terlebih Dahulu</h3>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed max-w-xl">
            Sesuai aturan operasional Si-BETA, petugas wajib mencari dan menetapkan salah satu gardu trafo aktif sebelum dapat mengisi data fasa siang atau malam.
          </p>
          <div className="border border-gray-200 p-1 bg-gray-50/50 rounded-xl flex items-center space-x-2 max-w-md">
            <select
              value={selectedTrafoId}
              onChange={(e) => setSelectedTrafoId(e.target.value)}
              className="text-xs p-2 focus:outline-none w-full bg-transparent font-medium text-gray-700"
            >
              <option value="">-- Pilih Gardu Trafo Aktif --</option>
              {masterList.map((m) => (
                <option key={m.TrafoID} value={m.TrafoID}>
                  {m.Gardu} - {m.MerkTrafo} ({m.Kapasitas} kVA)
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center space-x-2 text-[11px] text-gray-400">
            <span>Atau Anda juga dapat mencari di tab</span>
            <button 
              onClick={() => onGoToTab('database')} 
              className="text-indigo-600 font-bold hover:underline"
            >
              Database Trafo
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-5 rounded-3xl shadow-md space-y-4 relative overflow-hidden">
          <div className="absolute right-0 top-0 opacity-10 pointer-events-none transform translate-x-10 -translate-y-10 scale-150">
            <Cpu size={200} />
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] bg-indigo-500/20 text-indigo-200 font-bold px-3 py-1 rounded-full border border-indigo-500/30 uppercase tracking-widest leading-none">
                Aset Terpilih
              </span>
              <h3 className="text-2xl font-black tracking-tight mt-1">{activeTrafo.Gardu}</h3>
              <p className="text-xs text-indigo-200 mt-1 max-w-md">
                Pabrikan: <span className="font-semibold text-white">{activeTrafo.MerkTrafo}</span> &bull; No Seri: <span className="font-mono text-white">{activeTrafo.NoSeri}</span> &bull; Tahun: <span className="text-white">{activeTrafo.Tahun}</span>
              </p>
            </div>

            <div className="flex items-center bg-white/10 p-4 rounded-2xl border border-white/10 space-x-4">
              <div className="text-center">
                <span className="text-[9px] uppercase font-bold text-indigo-200 tracking-wider">Kapasitas</span>
                <div className="text-lg font-black text-amber-300">{activeTrafo.Kapasitas} <span className="text-xs font-semibold">kVA</span></div>
              </div>
              <div className="h-8 w-px bg-white/15"></div>
              <div className="text-center">
                <span className="text-[9px] uppercase font-bold text-indigo-200 tracking-wider">Tap Posisi</span>
                <div className="text-lg font-black text-sky-300">{activeTrafo.Tap || 3}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MEASUREMENT FORM */}
      {activeTrafo && (
        <form onSubmit={handleSaveMeasurement} className="space-y-6">
          
          {/* TOGGLE TYPE AND OFFICER METADATA */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            {/* Siang / Malam Selector */}
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Pilih Kategori Pengukuran</label>
              <div className="grid grid-cols-2 p-1 bg-gray-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setMeasurementType('siang')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${measurementType === 'siang' ? 'bg-white shadow text-amber-700' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  <Clock size={13} className="text-amber-500" />
                  <span>Siang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMeasurementType('malam')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${measurementType === 'malam' ? 'bg-white shadow text-indigo-700' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  <Zap size={13} className="text-indigo-500" />
                  <span>Malam</span>
                </button>
              </div>
            </div>

            {/* Read-only system dates */}
            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-100">
              <div>
                <span className="text-[9px] uppercase font-bold text-gray-400 block">Tanggal</span>
                <div className="text-xs font-semibold text-gray-700 font-mono mt-1 flex items-center">
                  <Clock size={12} className="mr-1 text-gray-400" />
                  {currentDeviceDate}
                </div>
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold text-gray-400 block">Jam</span>
                <div className="text-xs font-semibold text-gray-700 font-mono mt-1 flex items-center">
                  <Clock size={12} className="mr-1 text-gray-400" />
                  {currentDeviceTime}
                </div>
              </div>
            </div>

            {/* Officer Inspector Name */}
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Nama Petugas</label>
              <div className="relative">
                <User size={13} className="absolute left-3.5 top-3.5 text-gray-400 animate-pulse" />
                <input
                  type="text"
                  required
                  placeholder="Masukkan nama petugas..."
                  value={namaPetugas}
                  onChange={(e) => setNamaPetugas(e.target.value)}
                  className="w-full text-xs pl-10 pr-3 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/20 font-medium"
                />
              </div>
            </div>
          </div>

          {/* VOLTAGE GRID CARD */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center">
              <Activity size={15} className="mr-1.5 text-indigo-500" />
              Hasil Pengukuran Tegangan (VAC)
            </h4>

            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              {/* R-S */}
              <div>
                <label className="text-[10px] font-semibold text-gray-400 block mb-1">Fasa R-S (VAC)</label>
                <input
                  type="number"
                  required
                  value={rs}
                  onChange={(e) => setRs(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center font-mono font-bold text-gray-800 bg-gray-50/50"
                />
              </div>

              {/* R-T */}
              <div>
                <label className="text-[10px] font-semibold text-gray-400 block mb-1">Fasa R-T (VAC)</label>
                <input
                  type="number"
                  required
                  value={rt}
                  onChange={(e) => setRt(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center font-mono font-bold text-gray-800 bg-gray-50/50"
                />
              </div>

              {/* S-T */}
              <div>
                <label className="text-[10px] font-semibold text-gray-400 block mb-1">Fasa S-T (VAC)</label>
                <input
                  type="number"
                  required
                  value={st}
                  onChange={(e) => setSt(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center font-mono font-bold text-gray-800 bg-gray-50/50"
                />
              </div>

              {/* R-N */}
              <div>
                <label className="text-[10px] font-semibold text-gray-400 block mb-1">Tegangan R-N (VAC)</label>
                <input
                  type="number"
                  required
                  value={rn}
                  onChange={(e) => setRn(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center font-mono font-bold text-gray-800 bg-gray-50/50"
                />
              </div>

              {/* S-N */}
              <div>
                <label className="text-[10px] font-semibold text-gray-400 block mb-1">Tegangan S-N (VAC)</label>
                <input
                  type="number"
                  required
                  value={sn}
                  onChange={(e) => setSn(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center font-mono font-bold text-gray-800 bg-gray-50/50"
                />
              </div>

              {/* T-N */}
              <div>
                <label className="text-[10px] font-semibold text-gray-400 block mb-1">Tegangan T-N (VAC)</label>
                <input
                  type="number"
                  required
                  value={tn}
                  onChange={(e) => setTn(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center font-mono font-bold text-gray-800 bg-gray-50/50"
                />
              </div>
            </div>
          </div>

          {/* J1 - J10 DETAILED FEEDERS GRID */}
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/60 flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Hasil Ukur Fasa Jurusan (Ampere) & NH FUSE</h4>
              <span className="text-[10px] text-indigo-600 bg-indigo-50 font-bold px-2 py-0.5 rounded-full">
                J1 sampai J10 Feeder
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100 text-[11px]">
                <thead className="bg-gray-50/40 text-gray-500 font-bold text-center">
                  <tr>
                    <th rowSpan={2} className="py-2 px-3 text-left w-16">Feeder</th>
                    <th colSpan={4} className="py-2 border-b border-gray-100">Arus Beban Terukur (Ampere)</th>
                    <th colSpan={3} className="py-2 border-b border-gray-100 border-l border-gray-100">Ukuran NH FUSE Terpasang (Ampere)</th>
                  </tr>
                  <tr className="bg-gray-50 text-[10px] font-bold text-gray-400">
                    <th className="py-1">Fasa R</th>
                    <th className="py-1">Fasa S</th>
                    <th className="py-1">Fasa T</th>
                    <th className="py-1">Neutral</th>
                    <th className="py-1 border-l border-gray-100">NH R</th>
                    <th className="py-1">NH S</th>
                    <th className="py-1">NH T</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {jurusans.map((jur, index) => (
                    <tr key={index} className="hover:bg-slate-50/50 text-center bg-white">
                      <td className="py-2 px-3 text-left font-bold text-gray-500">
                        Jurusan {index + 1}
                      </td>

                      {/* R */}
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          value={jur.r || ''}
                          onChange={(e) => handleCellChange(index, 'r', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-gray-50/20"
                        />
                      </td>

                      {/* S */}
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          value={jur.s || ''}
                          onChange={(e) => handleCellChange(index, 's', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-gray-50/20"
                        />
                      </td>

                      {/* T */}
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          value={jur.t || ''}
                          onChange={(e) => handleCellChange(index, 't', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-gray-50/20"
                        />
                      </td>

                      {/* N */}
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          value={jur.n || ''}
                          onChange={(e) => handleCellChange(index, 'n', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-gray-50/20"
                        />
                      </td>

                      {/* NH R */}
                      <td className="py-1.5 px-2 border-l border-gray-100 bg-gray-50/30">
                        <input
                          type="text"
                          value={jur.nh_r || ''}
                          onChange={(e) => handleCellChange(index, 'nh_r', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-white"
                        />
                      </td>

                      {/* NH S */}
                      <td className="py-1.5 px-2 bg-gray-50/30">
                        <input
                          type="text"
                          value={jur.nh_s || ''}
                          onChange={(e) => handleCellChange(index, 'nh_s', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-white"
                        />
                      </td>

                      {/* NH T */}
                      <td className="py-1.5 px-2 bg-gray-50/30">
                        <input
                          type="text"
                          value={jur.nh_t || ''}
                          onChange={(e) => handleCellChange(index, 'nh_t', e.target.value)}
                          className="w-16 p-1 border border-gray-150 rounded text-center font-mono text-gray-800 text-xs focus:ring-1 focus:ring-indigo-500 bg-white"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* REALTIME LIVE STATS DISPLAY */}
          {liveStats && (
            <div className="bg-white p-5 rounded-2xl border border-gray-150 shadow-sm space-y-4">
              <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Kalkulasi Analisa Sementara (Real-Time Estimasi)</h4>
              
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {/* Total Current R,S,T */}
                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-[9px] uppercase font-bold text-gray-400 block">Total Arus Terukur</span>
                  <div className="text-lg font-black text-gray-800 mt-1 font-mono">{liveStats.totalCurrent.toFixed(1)} <span className="text-[10px] font-sans">Ampere</span></div>
                </div>

                {/* Estimated Loading */}
                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-[9px] uppercase font-bold text-gray-400 block">Beban Terukur kVA</span>
                  <div className="text-lg font-black mt-1 font-mono text-indigo-700">{liveStats.persenTotal.toFixed(1)}% <span className="text-[9px] font-medium font-sans">Beled</span></div>
                </div>

                {/* Phase R Loading */}
                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-[9px] uppercase font-bold text-gray-400 block">R-Load</span>
                  <div className="text-sm font-black text-amber-700 mt-1 font-mono">{liveStats.persenR.toFixed(1)}%</div>
                </div>

                {/* Unbalance */}
                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-[9px] uppercase font-bold text-gray-400 block">Unbalance (%)</span>
                  <div className="text-lg font-black mt-1 font-mono text-orange-700">{liveStats.unbalance.toFixed(1)}%</div>
                </div>

                {/* Active line count */}
                <div className="p-3 bg-gray-50 rounded-xl col-span-2 md:col-span-1">
                  <span className="text-[9px] uppercase font-bold text-gray-400 block font-bold">Jurusan Aktif </span>
                  <div className="text-lg font-black text-emerald-700 mt-1">{liveStats.activeJurusans} <span className="text-[10px] font-sans font-medium">sirkuit</span></div>
                </div>
              </div>
            </div>
          )}

          {/* SUBMIT FORM ACTIONS */}
          <div className="flex items-center justify-end space-x-3 bg-slate-50 p-4 rounded-2xl border border-gray-200">
            <span className="text-[11px] text-gray-400 font-semibold">Semua data teranalisis setelah Anda klik Simpan</span>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl font-black text-xs text-white bg-indigo-600 hover:bg-indigo-500 shadow-md shadow-indigo-100 flex items-center space-x-2 cursor-pointer"
            >
              <ShieldCheck size={16} />
              <span>Simpan & Integrasikan Analisa</span>
            </button>
          </div>

        </form>
      )}

    </div>
  );
}
