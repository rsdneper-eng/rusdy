import React, { useState, useMemo, useEffect } from 'react';
import { 
  GangguanTrafo, 
  loadGangguanFromLocalStorage, 
  saveGangguanToLocalStorage 
} from '../data/rekapGangguan';
import { 
  Plus, 
  Search, 
  Filter, 
  Trash2, 
  Edit, 
  CheckCircle, 
  Clock, 
  AlertTriangle, 
  X, 
  CloudSun, 
  TrendingUp, 
  Activity, 
  Database,
  Calendar,
  Layers,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Helper to reliably extract the year from the tanggalGangguan string (format DD/MM/YYYY or MM/DD/YYYY)
function getYearFromTanggal(tanggal: string): string {
  if (!tanggal) return '';
  const parts = tanggal.split('/');
  if (parts.length === 3) {
    const yearStr = parts[2].trim();
    if (yearStr.length === 4) return yearStr;
    if (yearStr.length === 2) return `20${yearStr}`;
  }
  const partsDash = tanggal.split('-');
  if (partsDash.length === 3) {
    const yearStr = partsDash[0].trim();
    if (yearStr.length === 4) return yearStr;
  }
  const match = tanggal.match(/\d{4}/);
  if (match) return match[0];
  return '';
}

interface RekapGangguanProps {
  gangguanList?: GangguanTrafo[];
  onUpdateGangguan?: (data: GangguanTrafo[]) => void;
}

export default function RekapGangguan({ gangguanList, onUpdateGangguan }: RekapGangguanProps = {}) {
  const [dataList, setDataList] = useState<GangguanTrafo[]>(() => {
    if (gangguanList && gangguanList.length > 0) return gangguanList;
    return loadGangguanFromLocalStorage();
  });

  // Sync state with incoming prop updates
  useEffect(() => {
    if (gangguanList) {
      setDataList(gangguanList);
    }
  }, [gangguanList]);
  
  // Local CRUD operations and propagation
  useEffect(() => {
    saveGangguanToLocalStorage(dataList);
    if (onUpdateGangguan) {
      const isDifferent = !gangguanList || 
        gangguanList.length !== dataList.length || 
        JSON.stringify(gangguanList) !== JSON.stringify(dataList);
      
      if (isDifferent) {
        onUpdateGangguan(dataList);
      }
    }
  }, [dataList, onUpdateGangguan, gangguanList]);

  // Year filter state 'ALL' or '2022', '2023', '2024', '2025', '2026'
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPenyulang, setSelectedPenyulang] = useState('ALL');
  const [selectedCuaca, setSelectedCuaca] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedMerk, setSelectedMerk] = useState('ALL');
  
  // Modal/Accordion states
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<GangguanTrafo | null>(null);

  // Form states (Add/Edit)
  const [formFields, setFormFields] = useState({
    penyulang: '',
    tanggalGangguan: '',
    jamGangguan: '',
    gardu: '',
    kodeReff: '',
    cuaca: 'CERAH',
    merk: '',
    noSeri: '',
    daya: '',
    tahun: '',
    status: '',
    penyebab: '',
    tindakLanjut: '',
    keterangan: 'SELESAI',
    kebutuhanTrafoPenganti: 'NIHIL'
  });

  // Derived filter options
  const penyulangOptions = useMemo(() => {
    const list = new Set<string>();
    dataList.forEach(item => {
      if (item.penyulang) list.add(item.penyulang.toUpperCase());
    });
    return Array.from(list).sort();
  }, [dataList]);

  const cuacaOptions = useMemo(() => {
    const list = new Set<string>();
    dataList.forEach(item => {
      if (item.cuaca) list.add(item.cuaca.toUpperCase());
    });
    return Array.from(list).sort();
  }, [dataList]);

  const statusOptions = useMemo(() => {
    const list = new Set<string>();
    dataList.forEach(item => {
      if (item.keterangan) list.add(item.keterangan.toUpperCase());
    });
    return Array.from(list).sort();
  }, [dataList]);

  const merkOptions = useMemo(() => {
    const list = new Set<string>();
    dataList.forEach(item => {
      if (item.merk) list.add(item.merk.toUpperCase());
    });
    return Array.from(list).sort();
  }, [dataList]);

  // Filter logic
  const filteredData = useMemo(() => {
    return dataList.filter(item => {
      const matchSearch = 
        item.gardu?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.penyulang?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.kodeReff?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.penyebab?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.tindakLanjut?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.noSeri?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.merk?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchPenyulang = selectedPenyulang === 'ALL' || item.penyulang?.toUpperCase() === selectedPenyulang;
      const matchCuaca = selectedCuaca === 'ALL' || item.cuaca?.toUpperCase() === selectedCuaca;
      const matchStatus = selectedStatus === 'ALL' || item.keterangan?.toUpperCase() === selectedStatus;
      const matchMerk = selectedMerk === 'ALL' || item.merk?.toUpperCase() === selectedMerk;

      // Extract year from disturbance date
      const itemYr = getYearFromTanggal(item.tanggalGangguan);
      const matchYear = selectedYear === 'ALL' || itemYr === selectedYear;

      return matchSearch && matchPenyulang && matchCuaca && matchStatus && matchMerk && matchYear;
    });
  }, [dataList, searchQuery, selectedPenyulang, selectedCuaca, selectedStatus, selectedMerk, selectedYear]);

  // Dynamic Chart calculations based on filteredData!
  const feederChartData = useMemo(() => {
    const counts: { [key: string]: number } = {};
    filteredData.forEach(item => {
      if (!item.penyulang) return;
      const p = item.penyulang.toUpperCase();
      counts[p] = (counts[p] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [filteredData]);

  const garduChartData = useMemo(() => {
    const counts: { [key: string]: number } = {};
    filteredData.forEach(item => {
      if (!item.gardu) return;
      const g = item.gardu.toUpperCase().trim();
      counts[g] = (counts[g] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [filteredData]);

  const weatherChartData = useMemo(() => {
    const counts: { [key: string]: number } = {};
    filteredData.forEach(item => {
      if (!item.cuaca) return;
      let w = item.cuaca.toUpperCase();
      if (w.includes('HUJAN')) w = 'HUJAN';
      if (w.includes('GERIMIS')) w = 'GERIMIS';
      if (w.includes('CERAH')) w = 'CERAH';
      counts[w] = (counts[w] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [filteredData]);

  const causeChartData = useMemo(() => {
    const counts: { [key: string]: number } = {};
    filteredData.forEach(item => {
      const cause = item.penyebab ? item.penyebab.toUpperCase() : 'LAIN-LAIN';
      let cleanCause = 'LAIN-LAIN';
      if (cause.includes('FCO TRAFO PUTUS') || cause.includes('FCO PUTUS')) cleanCause = 'FCO PUTUS';
      else if (cause.includes('MV FUSE PUTUS') || cause.includes('MV FUSE') || cause.includes('FUSE')) cleanCause = 'MV FUSE PUTUS';
      else if (cause.includes('TERTIMPA POHON') || cause.includes('POHON')) cleanCause = 'POHON TUMBANG';
      else if (cause.includes('BOCOR') || cause.includes('OLI')) cleanCause = 'TRAFO BOCOR / OLI';
      else if (cause.length > 3) cleanCause = cause.substring(0, 18);
      counts[cleanCause] = (counts[cleanCause] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filteredData]);

  // Overall Stats based on filteredData!
  const stats = useMemo(() => {
    const total = filteredData.length;
    let selesai = 0;
    let belumSelesai = 0;
    let ugbPasang = 0;
    let gantiTrafo = 0;
    let trafoPenggantiCount = 0;

    filteredData.forEach(item => {
      if (item.keterangan?.toUpperCase().includes('BELUM SELESAI')) {
        belumSelesai++;
      } else {
        selesai++;
      }

      if (item.tindakLanjut?.toUpperCase().includes('PASANG UGB')) {
        ugbPasang++;
      }
      if (item.tindakLanjut?.toUpperCase().includes('GANTI TRAFO')) {
        gantiTrafo++;
      }
      if (item.kebutuhanTrafoPenganti && !item.kebutuhanTrafoPenganti.toUpperCase().includes('NIHIL')) {
        trafoPenggantiCount++;
      }
    });

    return { total, selesai, belumSelesai, ugbPasang, gantiTrafo, trafoPenggantiCount };
  }, [filteredData]);

  // Dedicated aggregation statistics for the Yearly Comparison dashboard block.
  // Calculated using the complete dataList so the numbers always show stable cross-year comparison side-by-side.
  const yearlyStats = useMemo(() => {
    const years = ['2022', '2023', '2024', '2025', '2026'];
    const statsMap: {
      [year: string]: {
        total: number;
        selesai: number;
        belumSelesai: number;
        topFeeder: string;
        topFeederCount: number;
        topCause: string;
        topCauseCount: number;
        hujanCount: number;
      }
    } = {};

    years.forEach(yr => {
      statsMap[yr] = {
        total: 0,
        selesai: 0,
        belumSelesai: 0,
        topFeeder: '-',
        topFeederCount: 0,
        topCause: '-',
        topCauseCount: 0,
        hujanCount: 0,
      };
    });

    const feederCounts: { [yr: string]: { [feeder: string]: number } } = {};
    const causeCounts: { [yr: string]: { [cause: string]: number } } = {};

    dataList.forEach(item => {
      const yr = getYearFromTanggal(item.tanggalGangguan);
      if (!years.includes(yr)) return;

      statsMap[yr].total++;
      const isBelumSelesai = item.keterangan?.toUpperCase().includes('BELUM SELESAI') || item.keterangan?.toUpperCase().includes('BELUM');
      if (isBelumSelesai) {
        statsMap[yr].belumSelesai++;
      } else {
        statsMap[yr].selesai++;
      }

      const weather = item.cuaca?.toUpperCase() || '';
      if (weather.includes('HUJAN') || weather.includes('PETIR') || weather.includes('GERIMIS')) {
        statsMap[yr].hujanCount++;
      }

      if (item.penyulang) {
        const f = item.penyulang.toUpperCase();
        if (!feederCounts[yr]) feederCounts[yr] = {};
        feederCounts[yr][f] = (feederCounts[yr][f] || 0) + 1;
      }

      if (item.penyebab) {
        const cause = item.penyebab.toUpperCase();
        let cleanCause = 'LAIN-LAIN';
        if (cause.includes('FCO TRAFO PUTUS') || cause.includes('FCO PUTUS') || cause.includes('FCO')) cleanCause = 'FCO PUTUS';
        else if (cause.includes('MV FUSE PUTUS') || cause.includes('MV FUSE') || cause.includes('FUSE')) cleanCause = 'MV FUSE';
        else if (cause.includes('TERTIMPA POHON') || cause.includes('POHON')) cleanCause = 'POHON TUMBANG';
        else if (cause.includes('BOCOR') || cause.includes('OLI') || cause.includes('BUSHING')) cleanCause = 'TRAFO BOCOR';
        else if (cause.length > 3) cleanCause = cause.substring(0, 18);

        if (!causeCounts[yr]) causeCounts[yr] = {};
        causeCounts[yr][cleanCause] = (causeCounts[yr][cleanCause] || 0) + 1;
      }
    });

    // Extract leader candidates for each year
    years.forEach(yr => {
      const feeders = feederCounts[yr] || {};
      let maxFCount = 0;
      let maxF = '-';
      Object.entries(feeders).forEach(([f, count]) => {
        if (count > maxFCount) {
          maxFCount = count;
          maxF = f;
        }
      });
      statsMap[yr].topFeeder = maxF;
      statsMap[yr].topFeederCount = maxFCount;

      const causes = causeCounts[yr] || {};
      let maxCCount = 0;
      let maxC = '-';
      Object.entries(causes).forEach(([c, count]) => {
        if (count > maxCCount) {
          maxCCount = count;
          maxC = c;
        }
      });
      statsMap[yr].topCause = maxC;
      statsMap[yr].topCauseCount = maxCCount;
    });

    return statsMap;
  }, [dataList]);

  const handleOpenAddModal = () => {
    setFormFields({
      penyulang: '',
      tanggalGangguan: new Date().toLocaleDateString('en-GB'), // DD/MM/YYYY style
      jamGangguan: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      gardu: '',
      kodeReff: '',
      cuaca: 'CERAH',
      merk: '',
      noSeri: '',
      daya: '250',
      tahun: new Date().getFullYear().toString(),
      status: 'ORI',
      penyebab: '',
      tindakLanjut: 'GANTI TRAFO',
      keterangan: 'SELESAI',
      kebutuhanTrafoPenganti: 'NIHIL'
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (record: GangguanTrafo) => {
    setSelectedRecord(record);
    setFormFields({
      penyulang: record.penyulang,
      tanggalGangguan: record.tanggalGangguan,
      jamGangguan: record.jamGangguan,
      gardu: record.gardu,
      kodeReff: record.kodeReff,
      cuaca: record.cuaca,
      merk: record.merk,
      noSeri: record.noSeri,
      daya: record.daya,
      tahun: record.tahun,
      status: record.status,
      penyebab: record.penyebab,
      tindakLanjut: record.tindakLanjut,
      keterangan: record.keterangan,
      kebutuhanTrafoPenganti: record.kebutuhanTrafoPenganti
    });
    setIsEditModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm('Anda yakin ingin menghapus data gangguan trafo ini?')) {
      setDataList(prev => prev.filter(item => item.id !== id));
      if (expandedRow === id) setExpandedRow(null);
    }
  };

  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const newRecord: GangguanTrafo = {
      id: `G-${Date.now()}`,
      penyulang: formFields.penyulang.toUpperCase(),
      tanggalGangguan: formFields.tanggalGangguan,
      jamGangguan: formFields.jamGangguan,
      gardu: formFields.gardu.toUpperCase(),
      kodeReff: formFields.kodeReff || '-',
      cuaca: formFields.cuaca.toUpperCase(),
      merk: formFields.merk.toUpperCase() || '-',
      noSeri: formFields.noSeri || '-',
      daya: formFields.daya || '-',
      tahun: formFields.tahun || '-',
      status: formFields.status.toUpperCase() || 'ORI',
      penyebab: formFields.penyebab || '-',
      tindakLanjut: formFields.tindakLanjut || '-',
      keterangan: formFields.keterangan.toUpperCase(),
      kebutuhanTrafoPenganti: formFields.kebutuhanTrafoPenganti.toUpperCase()
    };
    setDataList(prev => [newRecord, ...prev]);
    setIsAddModalOpen(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setDataList(prev => prev.map(item => {
      if (item.id === selectedRecord.id) {
        return {
          ...item,
          penyulang: formFields.penyulang.toUpperCase(),
          tanggalGangguan: formFields.tanggalGangguan,
          jamGangguan: formFields.jamGangguan,
          gardu: formFields.gardu.toUpperCase(),
          kodeReff: formFields.kodeReff,
          cuaca: formFields.cuaca.toUpperCase(),
          merk: formFields.merk.toUpperCase(),
          noSeri: formFields.noSeri,
          daya: formFields.daya,
          tahun: formFields.tahun,
          status: formFields.status.toUpperCase(),
          penyebab: formFields.penyebab,
          tindakLanjut: formFields.tindakLanjut,
          keterangan: formFields.keterangan.toUpperCase(),
          kebutuhanTrafoPenganti: formFields.kebutuhanTrafoPenganti.toUpperCase()
        };
      }
      return item;
    }));
    setIsEditModalOpen(false);
    setSelectedRecord(null);
  };

  const handleResetData = () => {
    if (confirm('Ulangi basis data ke seed bawaan dari notepad? Ini akan menimpa perubahan Anda.')) {
      localStorage.removeItem('si_beta_gangguan_trafo_v1');
      setDataList(loadGangguanFromLocalStorage());
    }
  }

  return (
    <div className="space-y-6">
      
      {/* STAT CARDS ROW */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Gangguan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex items-center space-x-4">
          <div className="p-3 bg-indigo-50 text-indigo-650 rounded-xl">
            <Activity size={24} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Total Gangguan</p>
            <h3 className="text-2xl font-black text-slate-800 tracking-tight font-mono leading-none mt-1">{stats.total}</h3>
            <p className="text-[9px] text-slate-400 mt-1">Kasus Tercatat</p>
          </div>
        </div>

        {/* Selesai / Teratasi */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-650 rounded-xl">
            <CheckCircle size={24} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Selesai (Normal)</p>
            <h3 className="text-2xl font-black text-emerald-700 tracking-tight font-mono leading-none mt-1">{stats.selesai}</h3>
            <p className="text-[9px] text-emerald-600 font-medium mt-1">
              {((stats.selesai / (stats.total || 1)) * 100).toFixed(0)}% Tingkat Resolusi
            </p>
          </div>
        </div>

        {/* Belum Selesai */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex items-center space-x-4">
          <div className="p-3 bg-amber-50 text-amber-655 rounded-xl">
            <Clock size={24} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Belum Selesai</p>
            <h3 className="text-2xl font-black text-amber-650 tracking-tight font-mono leading-none mt-1">{stats.belumSelesai}</h3>
            <p className="text-[9px] text-amber-600 font-semibold mt-1">Dapat Dimonitoring</p>
          </div>
        </div>

        {/* Trafo Pengganti */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex items-center space-x-4">
          <div className="p-3 bg-rose-50 text-rose-650 rounded-xl">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Butuh Trafo Pengganti</p>
            <h3 className="text-2xl font-black text-rose-600 tracking-tight font-mono leading-none mt-1">{stats.trafoPenggantiCount}</h3>
            <p className="text-[9px] text-rose-500 font-semibold mt-1">Antisipasi Inventaris</p>
          </div>
        </div>
      </div>

      {/* SEKSI PERBANDINGAN TAHUNAN & FILTER TAHUN */}
      <div className="bg-slate-900 text-slate-100 p-5 md:p-6 rounded-3xl border border-slate-800 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-indigo-500/20 text-indigo-400 rounded-lg">
                <Layers size={16} />
              </span>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Rekap Gangguan Trafo (Tahun 2022 - 2026)
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Klik salah satu panel tahun di bawah untuk mem-filter seluruh dashboard (Tabel, Stat Cards, dan Grafik)
            </p>
          </div>
          
          <div className="text-[10px] bg-slate-800 text-slate-300 font-extrabold uppercase px-2.5 py-1 rounded border border-slate-700 font-mono tracking-wider">
            {selectedYear === 'ALL' ? 'Semua Tahun Terpilih' : `Tahun ${selectedYear} Aktif`}
          </div>
        </div>

        {/* Clickable Bento-style Year Panels */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {/* ALL YEARS card */}
          <div 
            onClick={() => setSelectedYear('ALL')}
            className={`cursor-pointer p-4 rounded-2xl border transition-all flex flex-col justify-between h-[155px] ${
              selectedYear === 'ALL' 
                ? 'bg-gradient-to-br from-indigo-900/50 to-indigo-800/40 border-indigo-500 shadow-md ring-2 ring-indigo-500/20' 
                : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700 hover:bg-slate-950/60'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Semua Tahun</span>
                <span className={`w-2 h-2 rounded-full ${selectedYear === 'ALL' ? 'bg-indigo-400 animate-pulse' : 'bg-slate-700'}`}></span>
              </div>
              <h4 className="text-2xl font-black text-white font-mono tracking-tight">{dataList.length}</h4>
              <p className="text-[10px] text-slate-400 mt-1 font-semibold">Total Kasus Tercatat</p>
            </div>
            <div className="pt-2 border-t border-slate-800/70 text-[9.5px] text-slate-400 font-bold flex items-center justify-between">
              <span>Resolusi:</span>
              <span className="text-emerald-400 font-black">
                {((dataList.filter(i => !(i.keterangan?.toUpperCase().includes('BELUM'))).length / (dataList.length || 1)) * 105).toFixed(0).replace('105', '100')}%
              </span>
            </div>
          </div>

          {/* Individual years cards (2022-2026) */}
          {['2022', '2023', '2024', '2025', '2026'].map((year) => {
            const yrStats = yearlyStats[year] || { total: 0, selesai: 0, belumSelesai: 0, topFeeder: '-', topFeederCount: 0, topCause: '-', topCauseCount: 0, hujanCount: 0 };
            const isActive = selectedYear === year;
            const resPercent = yrStats.total > 0 ? ((yrStats.selesai / yrStats.total) * 100).toFixed(0) : '0';
            
            return (
              <div 
                key={year}
                onClick={() => setSelectedYear(year)}
                className={`cursor-pointer p-4 rounded-2xl border transition-all flex flex-col justify-between h-[155px] ${
                  isActive 
                    ? 'bg-gradient-to-br from-blue-900/50 to-blue-800/40 border-blue-500 shadow-md ring-2 ring-blue-500/20' 
                    : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700 hover:bg-slate-950/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase text-slate-300 tracking-wider">Tahun {year}</span>
                    <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-blue-400 animate-pulse' : 'bg-slate-700'}`}></span>
                  </div>
                  <h4 className="text-2xl font-black text-white font-mono tracking-tight">{yrStats.total}</h4>
                  <p className="text-[9.5px] text-slate-400 mt-1 truncate uppercase font-bold">
                    Feeder: <span className="text-blue-300">{yrStats.topFeeder !== '-' ? yrStats.topFeeder : 'N/A'}</span>
                  </p>
                </div>
                
                <div className="pt-2 border-t border-slate-800/60 space-y-0.5 text-[9.5px]">
                  <div className="flex justify-between text-slate-400 font-semibold">
                    <span>Teratasi:</span>
                    <span className="text-emerald-400 font-bold">{resPercent}% ({yrStats.selesai})</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Saat Hujan:</span>
                    <span className="text-indigo-300 font-bold">{yrStats.hujanCount} Kali</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* COMPARISON MATRIX MATRIX/TABLE */}
        <div className="bg-slate-950/40 rounded-2xl border border-slate-800/70 p-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400">
              Tabel Matriks Perbandingan Parameter Historis
            </span>
            <span className="text-[9px] text-slate-500 italic">Nilai ditarik otomatis dari database rekap</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300 whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-800/60 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="pb-2">Indikator Pembanding</th>
                  {['2022', '2023', '2024', '2025', '2026'].map(y => (
                    <th key={y} className={`pb-2 text-center ${selectedYear === y ? 'text-indigo-400 font-extrabold' : ''}`}>
                      Tahun {y}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40 font-medium">
                <tr className="hover:bg-slate-800/10 transition">
                  <td className="py-2.5 font-bold text-slate-200 flex items-center gap-1.5">
                    <Activity size={12} className="text-blue-400" />
                    Jumlah Kejadian Gangguan
                  </td>
                  {['2022', '2023', '2024', '2025', '2026'].map(y => {
                    const count = yearlyStats[y]?.total || 0;
                    return (
                      <td key={y} className={`py-2 text-center font-mono font-bold ${selectedYear === y ? 'text-white bg-indigo-950/30' : ''}`}>
                        {count} Kasus
                      </td>
                    );
                  })}
                </tr>

                <tr className="hover:bg-slate-800/10 transition">
                  <td className="py-2.5 font-bold text-slate-200 flex items-center gap-1.5">
                    <CheckCircle size={12} className="text-emerald-400" />
                    Tingkat Resolusi / Selesai
                  </td>
                  {['2022', '2023', '2024', '2025', '2026'].map(y => {
                    const s = yearlyStats[y]?.selesai || 0;
                    const tot = yearlyStats[y]?.total || 0;
                    const percent = tot > 0 ? ((s / tot) * 100).toFixed(0) : '0';
                    return (
                      <td key={y} className={`py-2 text-center ${selectedYear === y ? 'text-emerald-400 bg-indigo-950/30' : ''}`}>
                        <span className="font-mono font-bold text-emerald-400">{percent}%</span> 
                        <span className="text-[10px] text-slate-500 ml-1">({s}/{tot})</span>
                      </td>
                    );
                  })}
                </tr>

                <tr className="hover:bg-slate-800/10 transition">
                  <td className="py-2.5 font-bold text-slate-200 flex items-center gap-1.5">
                    <CloudSun size={12} className="text-amber-400" />
                    Rasio Gangguan Saat Cuaca Basah
                  </td>
                  {['2022', '2023', '2024', '2025', '2026'].map(y => {
                    const h = yearlyStats[y]?.hujanCount || 0;
                    const tot = yearlyStats[y]?.total || 0;
                    const percent = tot > 0 ? ((h / tot) * 100).toFixed(0) : '0';
                    return (
                      <td key={y} className={`py-2 text-center ${selectedYear === y ? 'text-amber-350 bg-indigo-950/30' : ''}`}>
                        <span className="font-mono">{percent}%</span>
                        <span className="text-[10px] text-slate-500 ml-1">({h} Kali)</span>
                      </td>
                    );
                  })}
                </tr>

                <tr className="hover:bg-slate-800/10 transition">
                  <td className="py-2.5 font-bold text-slate-200 flex items-center gap-1.5">
                    <TrendingUp size={12} className="text-rose-400" />
                    Feeder Paling Rawan (Outage)
                  </td>
                  {['2022', '2023', '2024', '2025', '2026'].map(y => {
                    const tf = yearlyStats[y]?.topFeeder || '-';
                    const tfc = yearlyStats[y]?.topFeederCount || 0;
                    return (
                      <td key={y} className={`py-2 text-center text-[11px] font-bold ${selectedYear === y ? 'text-white bg-indigo-950/30' : ''}`}>
                        <span className="text-slate-200">{tf}</span>
                        {tfc > 0 && <span className="text-[9.5px] text-rose-400 ml-1 font-mono">({tfc}x)</span>}
                      </td>
                    );
                  })}
                </tr>

                <tr className="hover:bg-slate-800/10 transition">
                  <td className="py-2.5 font-bold text-slate-200 flex items-center gap-1.5">
                    <AlertTriangle size={12} className="text-amber-500" />
                    Penyebab Rusak Terbanyak
                  </td>
                  {['2022', '2023', '2024', '2025', '2026'].map(y => {
                    const tc = yearlyStats[y]?.topCause || '-';
                    const tcc = yearlyStats[y]?.topCauseCount || 0;
                    return (
                      <td key={y} className={`py-2 text-center text-[10px] max-w-[120px] truncate ${selectedYear === y ? 'text-white bg-indigo-950/30' : ''}`} title={tc}>
                        <span className="text-slate-300 font-semibold">{tc}</span>
                        {tcc > 0 && <span className="text-[9.5px] text-amber-400 ml-1 font-mono">({tcc}x)</span>}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CHARTS CONTAINER - Responsive Custom SVG Visualizer */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        
        {/* Top 10 Penyulang chart */}
        <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-4">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Top 10 Feeder Gangguan</h4>
              <TrendingUp size={16} className="text-blue-500" />
            </div>
            
            <div className="space-y-2.5">
              {feederChartData.map((item, idx) => {
                const maxVal = Math.max(...feederChartData.map(f => f.count), 1);
                const percent = (item.count / maxVal) * 100;
                return (
                  <div key={item.name} className="flex flex-col text-xs">
                    <div className="flex justify-between items-center text-slate-650 font-semibold mb-1">
                      <span>{idx + 1}. {item.name}</span>
                      <span className="font-mono bg-blue-50 text-blue-700 px-1.5 py-0.2 rounded font-bold">{item.count} Kali</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-blue-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top 10 Gardu chart */}
        <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-4">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Top 10 Gardu Gangguan</h4>
              <Activity size={16} className="text-emerald-500" />
            </div>
            
            <div className="space-y-2.5">
              {garduChartData.map((item, idx) => {
                const maxVal = Math.max(...garduChartData.map(g => g.count), 1);
                const percent = (item.count / maxVal) * 100;
                return (
                  <div key={item.name} className="flex flex-col text-xs">
                    <div className="flex justify-between items-center text-slate-650 font-semibold mb-1">
                      <span className="truncate max-w-[170px]" title={item.name}>{idx + 1}. {item.name}</span>
                      <span className="font-mono bg-emerald-50 text-emerald-700 px-1.5 py-0.2 rounded font-bold">{item.count} Kali</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
              {garduChartData.length === 0 && (
                <div className="text-center text-slate-400 py-8 text-xs italic">
                  Tidak ada data gardu
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Weather Breakdown Custom SVG donut helper */}
        <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-4">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Keadaan Cuaca Saat Gangguan</h4>
              <CloudSun size={16} className="text-amber-500" />
            </div>

            <div className="space-y-4">
              {weatherChartData.map((item) => {
                const totalWeather = dataList.reduce((acc, curr) => acc + 1, 0) || 1;
                const percent = ((item.count / totalWeather) * 100).toFixed(1);
                
                let barColor = 'bg-yellow-400';
                if (item.name.includes('HUJAN')) barColor = 'bg-indigo-500';
                if (item.name.includes('GERIMIS')) barColor = 'bg-blue-400';
                if (item.name.includes('PETIR')) barColor = 'bg-purple-600';

                return (
                  <div key={item.name} className="space-y-1 text-xs">
                    <div className="flex justify-between items-center font-semibold text-slate-700">
                      <span className="flex items-center gap-1.5 capitalize text-[11px]">
                        <span className={`w-2.5 h-2.5 rounded-full ${barColor}`}></span>
                        {item.name.toLowerCase()}
                      </span>
                      <span className="font-mono font-bold text-slate-600">{item.count} ({percent}%)</span>
                    </div>
                    <div className="w-full bg-slate-150 h-2.5 rounded-full overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${percent}%` }}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="text-[10px] text-gray-400 text-center pt-4 italic">
            Faktor cuaca ekstrem mempercepat degradasi isolasi trafo.
          </div>
        </div>

        {/* Most Common causes */}
        <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 mb-4">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Penyebab Utama Gangguan</h4>
              <AlertTriangle size={16} className="text-rose-500" />
            </div>

            <div className="space-y-3">
              {causeChartData.map((item, index) => {
                const colors = [
                  'bg-rose-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500', 
                  'bg-blue-500', 'bg-indigo-500', 'bg-purple-500', 'bg-slate-550'
                ];
                const activeColor = colors[index % colors.length];

                return (
                  <div key={item.name} className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center space-x-2 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${activeColor}`}></span>
                      <span className="font-bold text-slate-700 uppercase tracking-tight truncate max-w-[200px]" title={item.name}>
                        {item.name}
                      </span>
                    </div>
                    <span className="font-mono font-extrabold text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-[10px] shrink-0">
                      {item.count} Kasus
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

      </div>

      {/* FILTER PANEL */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          
          {/* Left search */}
          <div className="relative flex-1 group">
            <span className="absolute inset-y-0 left-3 flex items-center text-slate-400 group-hover:text-blue-500 transition-colors">
              <Search size={16} />
            </span>
            <input 
              type="text"
              placeholder="Cari Gardu, Penyulang, Kode Reff, No Seri atau Penyebab gangguan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition"
            />
          </div>

          <div className="flex items-center space-x-2">
            <button 
              onClick={handleOpenAddModal}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold flex items-center space-x-1.5 cursor-pointer shadow-xs transition"
            >
              <Plus size={14} />
              <span>Tambah Data Gangguan</span>
            </button>
            <button
              onClick={handleResetData}
              className="px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-500 rounded-xl text-xs font-bold cursor-pointer transition"
              title="Reset Database ke Seed Notepad"
            >
              Reset Seed
            </button>
          </div>
        </div>

        {/* Dropdown Filters row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1.5">
          <div className="flex flex-col space-y-1">
            <label className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400">Penyulang (Feeder)</label>
            <select
              value={selectedPenyulang}
              onChange={(e) => setSelectedPenyulang(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 p-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">SEMUA PENYULANG ({penyulangOptions.length})</option>
              {penyulangOptions.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col space-y-1">
            <label className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400">Keadaan Cuaca</label>
            <select
              value={selectedCuaca}
              onChange={(e) => setSelectedCuaca(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 p-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">SEMUA CUACA ({cuacaOptions.length})</option>
              {cuacaOptions.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col space-y-1">
            <label className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400">Status Tindak Lanjut</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 p-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">SEMUA STATUS ({statusOptions.length})</option>
              {statusOptions.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col space-y-1">
            <label className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400">Merk / Brand Trafo</label>
            <select
              value={selectedMerk}
              onChange={(e) => setSelectedMerk(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 p-2 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">SEMUA MERK ({merkOptions.length})</option>
              {merkOptions.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* DATA TABLE */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-105 flex items-center justify-between flex-wrap gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Database size={13} className="text-indigo-650 animate-pulse" />
              Tabel Rekapitulasi Gangguan Trafo ({filteredData.length} records)
            </h4>
            <p className="text-[10px] text-gray-400 mt-1">Gunakan drop-down filter di atas untuk mengecilkan jangkauan data</p>
          </div>
          
          <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-1 rounded font-bold uppercase tracking-wider flex items-center gap-1">
            <Calendar size={10} />
            Data Historis Real-Time
          </span>
        </div>

        <div className="overflow-x-auto">
          {filteredData.length === 0 ? (
            <div className="text-center py-10 px-4 text-gray-400 space-y-2">
              <Layers size={36} className="mx-auto text-gray-300" />
              <p className="text-xs font-medium">Tidak ada data gangguan trafo yang cocok dengan kriteria pencarian.</p>
              <button 
                onClick={() => {
                  setSearchQuery('');
                  setSelectedPenyulang('ALL');
                  setSelectedCuaca('ALL');
                  setSelectedStatus('ALL');
                  setSelectedMerk('ALL');
                }}
                className="text-[10px] text-blue-600 underline font-semibold focus:outline-none mt-1"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-400 font-extrabold uppercase text-[9px] tracking-wider border-b border-slate-100">
                  <th className="py-3 px-4"># No</th>
                  <th className="py-3 px-4">Gardu</th>
                  <th className="py-3 px-4">Penyulang</th>
                  <th className="py-3 px-4">Waktu Gangguan</th>
                  <th className="py-3 px-4">Merk & Seri</th>
                  <th className="py-3 px-4 text-center">Daya (kVA)</th>
                  <th className="py-3 px-4">Tindak Lanjut</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium">
                {filteredData.map((item, index) => {
                  const isExpanded = expandedRow === item.id;
                  const isBelumSelesai = item.keterangan?.toUpperCase().includes('BELUM SELESAI') || item.keterangan?.toUpperCase().includes('BELUM');

                  return (
                    <React.Fragment key={item.id}>
                      <tr 
                        onClick={() => setExpandedRow(isExpanded ? null : item.id)}
                        className={`hover:bg-blue-50/20 transition-colors cursor-pointer ${
                          isExpanded ? 'bg-blue-50/10' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-450">{index + 1}</td>
                        <td className="py-3 px-4 font-extrabold text-slate-900">
                          {item.gardu ? `Gardu ${item.gardu}` : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="bg-slate-100 border border-slate-150 text-[10.5px] font-bold px-2 py-0.5 rounded text-slate-700">
                            {item.penyulang}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800">{item.tanggalGangguan}</span>
                            <span className="text-[10px] text-slate-450 font-mono mt-0.5">{item.jamGangguan} WIB</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-700">{item.merk || '-'}</span>
                            <span className="text-[10px] text-slate-400 truncate max-w-[120px]">{item.noSeri || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-extrabold text-slate-800">
                          {item.daya ? `${item.daya} kVA` : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-[10.5px] px-2 py-0.5 rounded-lg border font-bold ${
                            item.tindakLanjut?.toUpperCase().includes('PASANG ANHANG')
                              ? 'bg-amber-50 border-amber-250 text-amber-800'
                              : item.tindakLanjut?.toUpperCase().includes('GANTI TRAFO')
                              ? 'bg-green-50 border-green-250 text-green-800'
                              : 'bg-indigo-50 border-indigo-250 text-indigo-800'
                          }`}>
                            {item.tindakLanjut || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${
                            isBelumSelesai 
                              ? 'bg-red-50 text-red-700 border-red-200' 
                              : 'bg-emerald-50 text-emerald-800 border-emerald-250'
                          }`}>
                            {item.keterangan || 'SELESAI'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end space-x-1.5">
                            <button 
                              onClick={() => handleOpenEditModal(item)}
                              className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition"
                              title="Ubah Data"
                            >
                              <Edit size={12} />
                            </button>
                            <button 
                              onClick={() => handleDelete(item.id)}
                              className="p-1 rounded bg-red-50 hover:bg-red-100 text-red-500 hover:text-red-700 transition"
                              title="Hapus Data"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Row Expansion */}
                      {isExpanded && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={9} className="p-4 border-t border-slate-100 shadow-inner">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs leading-relaxed animate-fadeIn">
                              
                              {/* Left Profile column */}
                              <div className="space-y-2 p-3 bg-white rounded-xl border border-slate-150 shadow-2xs">
                                <h5 className="font-extrabold uppercase tracking-widest text-[9.5px] text-indigo-650 pb-1.5 border-b border-gray-100">
                                  Informasi Utama
                                </h5>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <span className="text-slate-400 font-medium block">Penyulang:</span>
                                    <span className="font-bold text-slate-800">{item.penyulang || '-'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Gardu Sub:</span>
                                    <span className="font-bold text-slate-800">{item.gardu || '-'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Kode Reff:</span>
                                    <span className="font-mono bg-slate-100 font-bold px-1 py-0.2 rounded text-slate-700">{item.kodeReff || '-'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Keadaan Cuaca:</span>
                                    <span className="font-bold text-indigo-900 bg-indigo-50/50 px-1 py-0.2 rounded">{item.cuaca || '-'}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Middle Transformer attributes */}
                              <div className="space-y-2 p-3 bg-white rounded-xl border border-slate-150 shadow-2xs">
                                <h5 className="font-extrabold uppercase tracking-widest text-[9.5px] text-amber-700 pb-1.5 border-b border-gray-100">
                                  Spesifikasi Trafo
                                </h5>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <span className="text-slate-400 font-medium block">Merk Trafo:</span>
                                    <span className="font-bold text-slate-800">{item.merk || '-'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Nomor Seri:</span>
                                    <span className="font-bold text-slate-800 truncate block max-w-full" title={item.noSeri}>{item.noSeri || '-'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Daya / Tahun:</span>
                                    <span className="font-mono font-bold text-slate-800">{item.daya} kVA / {item.tahun}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Status:</span>
                                    <span className="font-bold text-slate-800">{item.status || '-'}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Right Analysis Outage Cause & Remedial */}
                              <div className="space-y-2 p-3 bg-white rounded-xl border border-slate-150 shadow-2xs">
                                <h5 className="font-extrabold uppercase tracking-widest text-[9.5px] text-rose-700 pb-1.5 border-b border-gray-100">
                                  Penyebab & Penanganan
                                </h5>
                                <div className="space-y-2">
                                  <div>
                                    <span className="text-slate-400 font-semibold text-[10px] block">Penyebab Gangguan:</span>
                                    <p className="font-bold text-rose-950 bg-rose-50/40 p-1.5 rounded">{item.penyebab || '-'}</p>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <span className="text-slate-400 font-semibold text-[10px] block">Tindak Lanjut:</span>
                                      <span className="font-bold text-slate-800 block">{item.tindakLanjut || '-'}</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 font-semibold text-[10px] block">Trafo Pengganti:</span>
                                      <span className={`font-extrabold px-1.5 py-0.2 rounded border ${
                                        item.kebutuhanTrafoPenganti && !item.kebutuhanTrafoPenganti.toUpperCase().includes('NIHIL')
                                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                                          : 'bg-green-50 text-green-700 border-green-200'
                                      }`}>
                                        {item.kebutuhanTrafoPenganti || 'NIHIL'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ADD / EDIT DIALOG OVERLAY (AnimatePresence React standard) */}
      <AnimatePresence>
        {(isAddModalOpen || isEditModalOpen) && (
          <div className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 md:p-8 max-w-2xl w-full border border-slate-100 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-6">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <FileSpreadsheet className="text-blue-600 animate-pulse" />
                    {isAddModalOpen ? 'Tambah Laporan Gangguan Trafo' : 'Ubah Laporan Gangguan Trafo'}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-1">Form isian sesuai format input spreadsheet teknik</p>
                </div>
                <button 
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setIsEditModalOpen(false);
                    setSelectedRecord(null);
                  }}
                  className="p-1 px-2 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={isAddModalOpen ? handleSaveAdd : handleSaveEdit} className="space-y-4">
                
                {/* Form row 1 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Penyulang *</label>
                    <input 
                      type="text"
                      required
                      placeholder="Contoh: KETAPANG"
                      value={formFields.penyulang}
                      onChange={(e) => setFormFields({...formFields, penyulang: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500 uppercase"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Tanggal Gangguan *</label>
                    <input 
                      type="text"
                      required
                      placeholder="DD/MM/YYYY"
                      value={formFields.tanggalGangguan}
                      onChange={(e) => setFormFields({...formFields, tanggalGangguan: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Jam Gangguan *</label>
                    <input 
                      type="text"
                      required
                      placeholder="HH:MM"
                      value={formFields.jamGangguan}
                      onChange={(e) => setFormFields({...formFields, jamGangguan: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Form row 2 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Gardu *</label>
                    <input 
                      type="text"
                      required
                      placeholder="Contoh: BSAS"
                      value={formFields.gardu}
                      onChange={(e) => setFormFields({...formFields, gardu: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500 uppercase"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Kode Reff</label>
                    <input 
                      type="text"
                      placeholder="J53xxxx"
                      value={formFields.kodeReff}
                      onChange={(e) => setFormFields({...formFields, kodeReff: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Cuaca *</label>
                    <select
                      value={formFields.cuaca}
                      onChange={(e) => setFormFields({...formFields, cuaca: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500 uppercase"
                    >
                      <option value="CERAH">CERAH</option>
                      <option value="HUJAN">HUJAN</option>
                      <option value="HUJAN, PETIR">HUJAN / PETIR</option>
                      <option value="GERIMIS">GERIMIS</option>
                    </select>
                  </div>
                </div>

                {/* Form row 3 Specifications */}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  <div className="flex flex-col space-y-1 md:col-span-2">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Merk Trafo</label>
                    <input 
                      type="text"
                      placeholder="UNINDO / B&D / TRAFINDO"
                      value={formFields.merk}
                      onChange={(e) => setFormFields({...formFields, merk: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Daya (kVA)</label>
                    <input 
                      type="text"
                      placeholder="160 / 250 / 315 / 400"
                      value={formFields.daya}
                      onChange={(e) => setFormFields({...formFields, daya: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Tahun</label>
                    <input 
                      type="text"
                      placeholder="Contoh: 2012"
                      value={formFields.tahun}
                      onChange={(e) => setFormFields({...formFields, tahun: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Status</label>
                    <input 
                      type="text"
                      placeholder="ORI / REV"
                      value={formFields.status}
                      onChange={(e) => setFormFields({...formFields, status: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Form row 4 - No Seri */}
                <div className="flex flex-col space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Nomor Seri Trafo</label>
                  <input 
                    type="text"
                    placeholder="Masukkan Nomor Seri Plat Nama Trafo..."
                    value={formFields.noSeri}
                    onChange={(e) => setFormFields({...formFields, noSeri: e.target.value})}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Form row 5 Analysis */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Penyebab Gangguan *</label>
                    <textarea 
                      required
                      rows={3}
                      placeholder="Ketik penyebab gangguan (contoh: FCO TRAFO PUTUS 2 PHASE)..."
                      value={formFields.penyebab}
                      onChange={(e) => setFormFields({...formFields, penyebab: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Tindak Lanjut Gangguan *</label>
                    <textarea 
                      required
                      rows={3}
                      placeholder="Ketik tindakan yang diambil (contoh: GANTI TRAFO / PASANG ANHANG)..."
                      value={formFields.tindakLanjut}
                      onChange={(e) => setFormFields({...formFields, tindakLanjut: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Form row 6 Remark & Substitusi */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Keterangan / Status Pengerjaan *</label>
                    <select
                      value={formFields.keterangan}
                      onChange={(e) => setFormFields({...formFields, keterangan: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    >
                      <option value="SELESAI">SELESAI</option>
                      <option value="BELUM SELESAI">BELUM SELESAI</option>
                      <option value="MANUVER JTR SEMENTARA">MANUVER JTR SEMENTARA</option>
                    </select>
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider">Kebutuhan Trafo Pengganti *</label>
                    <input 
                      type="text"
                      required
                      placeholder="Masukkan kebutuhan trafo pengganti (contoh: TRF 100 kVA atau NIHIL)"
                      value={formFields.kebutuhanTrafoPenganti}
                      onChange={(e) => setFormFields({...formFields, kebutuhanTrafoPenganti: e.target.value})}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Footer submit */}
                <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
                  <button 
                    type="button"
                    onClick={() => {
                      setIsAddModalOpen(false);
                      setIsEditModalOpen(false);
                      setSelectedRecord(null);
                    }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition"
                  >
                    Batal
                  </button>
                  <button 
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1"
                  >
                    <span>Simpan Perubahan</span>
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
