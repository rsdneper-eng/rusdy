import React, { useState, useMemo } from 'react';
import { MasterTrafo, LogImport, DatabaseState, LIST_MERK_TRAFO } from '../types';
import { parseTSVData, normalizeMerkTrafo } from '../utils/parser';
import { Search, Plus, Upload, Edit, Trash2, HelpCircle, History, Sparkles, FileText, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';

interface DatabaseTrafoProps {
  master: MasterTrafo[];
  logs: LogImport[];
  userRole?: 'admin' | 'petugas';
  onUpdateDbState: (updateFn: (prev: DatabaseState) => DatabaseState) => void;
  onSelectTrafoForMeasurement: (trafo: MasterTrafo, tab: 'siang' | 'malam') => void;
  onSelectTrafoForReport: (trafo: MasterTrafo) => void;
}

export default function DatabaseTrafo({
  master,
  logs,
  userRole = 'admin',
  onUpdateDbState,
  onSelectTrafoForMeasurement,
  onSelectTrafoForReport
}: DatabaseTrafoProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPenyulang, setFilterPenyulang] = useState('');
  const [filterGarduInduk, setFilterGarduInduk] = useState('');
  const [filterCap, setFilterCap] = useState('');
  const [filterMerk, setFilterMerk] = useState('');

  // Bulk import states
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [showImportSection, setShowImportSection] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [isResetConfirming, setIsResetConfirming] = useState(false);

  // CRUD / Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTrafo, setEditingTrafo] = useState<MasterTrafo | null>(null);

  // Form states for Add/Edit
  const [formGardu, setFormGardu] = useState('');
  const [formKonstruksi, setFormKonstruksi] = useState('');
  const [formGarduInduk, setFormGarduInduk] = useState('');
  const [formPenyulang, setFormPenyulang] = useState('');
  const [formMerkTrafo, setFormMerkTrafo] = useState('');
  const [formNoSeri, setFormNoSeri] = useState('');
  const [formTahun, setFormTahun] = useState<string>('');
  const [formType, setFormType] = useState('OUTDOOR');
  const [formKapasitas, setFormKapasitas] = useState<number>(250);
  const [formStatusTrafo, setFormStatusTrafo] = useState('Original');
  const [formTap, setFormTap] = useState<number>(3);
  const [formPentanahanGround, setFormPentanahanGround] = useState<number>(0);
  const [formArusGround, setFormArusGround] = useState<number>(0);
  const [formDaerahPasok, setFormDaerahPasok] = useState('');

  // Dropdown list derivations for filters
  const uniquePenyulangs = useMemo(() => Array.from(new Set(master.map(m => m.Penyulang).filter(Boolean))), [master]);
  const uniqueGIs = useMemo(() => Array.from(new Set(master.map(m => m.GarduInduk).filter(Boolean))), [master]);
  const uniqueBrands = useMemo(() => Array.from(new Set(master.map(m => m.MerkTrafo).filter(Boolean))), [master]);
  const uniqueCaps = useMemo(() => Array.from(new Set(master.map(m => m.Kapasitas).filter(Boolean).sort((a, b) => a - b))), [master]);

  // Real-time filtering list
  const filteredTrafos = useMemo(() => {
    return master.filter((m) => {
      const g = (m.Gardu || '').toLowerCase();
      const p = (m.Penyulang || '').toLowerCase();
      const gi = (m.GarduInduk || '').toLowerCase();
      const ns = (m.NoSeri || '').toLowerCase();
      const brand = (m.MerkTrafo || '').toLowerCase();
      const capStr = String(m.Kapasitas);

      const matchesSearch = searchTerm === '' ||
        g.includes(searchTerm.toLowerCase()) ||
        p.includes(searchTerm.toLowerCase()) ||
        gi.includes(searchTerm.toLowerCase()) ||
        ns.includes(searchTerm.toLowerCase()) ||
        brand.includes(searchTerm.toLowerCase()) ||
        capStr.includes(searchTerm);

      const matchesPenyulang = filterPenyulang === '' || m.Penyulang === filterPenyulang;
      const matchesGI = filterGarduInduk === '' || m.GarduInduk === filterGarduInduk;
      const matchesCap = filterCap === '' || m.Kapasitas === parseFloat(filterCap);
      const matchesMerk = filterMerk === '' || m.MerkTrafo === filterMerk;

      return matchesSearch && matchesPenyulang && matchesGI && matchesCap && matchesMerk;
    });
  }, [master, searchTerm, filterPenyulang, filterGarduInduk, filterCap, filterMerk]);

  // Handle bulk parser
  const handleBulkImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;

    try {
      onUpdateDbState((prev) => {
        const parsedState = parseTSVData(importText, prev);
        
        // Add log entry
        const logId = `LOG-${Date.now()}`;
        const newLog: LogImport = {
          ImportID: logId,
          NamaFile: importFileName || 'pasted_text_data.data',
          JumlahData: parsedState.master.length - prev.master.length, // approximate new
          WaktuImport: new Date().toISOString(),
          Keterangan: `Berhasil mengimpor/sinkronisasi ${parsedState.master.length} gardu trafo`
        };

        return {
          ...parsedState,
          logs: [newLog, ...prev.logs]
        };
      });

      setImportText('');
      setImportFileName('');
      setImportSuccess(`Import data awal berhasil! Datastore sinkron dengan rekap terbaru.`);
      setTimeout(() => setImportSuccess(null), 5000);
    } catch (err) {
      alert('Gagal mendeteksi kolom data! Silakan periksa apakah separator tabel adalah TAB sesuai default spreadsheet.');
    }
  };

  // Drag and drop text import reader
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFileName(file.name);
    
    // Check if it is an excel spreadsheet
    if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const ab = evt.target?.result as ArrayBuffer;
          const workbook = XLSX.read(new Uint8Array(ab), { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const tsvText = XLSX.utils.sheet_to_txt(worksheet);
          setImportText(tsvText);
        } catch (err) {
          alert('Gagal membaca file Excel (.xlsx). Pastikan format tabel sesuai (memiliki kolom-kolom data trafo & fasa)');
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        setImportText(text);
      };
      reader.readAsText(file);
    }
  };

  // Reset/Empty Database state completely for re-uploading
  const handleResetDatabase = () => {
    onUpdateDbState(() => ({
      master: [],
      siang: {},
      malam: {},
      analisa: {},
      logs: [],
      gangguan: []
    }));
    setImportText('');
    setImportFileName('');
    setIsResetConfirming(false);
    setShowImportSection(true); // Auto expand importer for immediately uploading new file
    setImportSuccess("Database trafo berhasil dikosongkan secara instan! Silakan gunakan panel 'Import Data Awal' di bawah untuk mengunggah file XLSX yang baru.");
    
    // Smooth scroll to top of component to highlight the expanded Import Section
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      setImportSuccess(null);
    }, 10000);
  };

  // Open Add Trafo
  const openAddModal = () => {
    setEditingTrafo(null);
    setFormGardu('');
    setFormKonstruksi('PORTAL');
    setFormGarduInduk('');
    setFormPenyulang('');
    setFormMerkTrafo('');
    setFormNoSeri('');
    setFormTahun('');
    setFormType('OUTDOOR');
    setFormKapasitas(250);
    setFormStatusTrafo('Original');
    setFormTap(3);
    setFormPentanahanGround(0);
    setFormArusGround(0);
    setFormDaerahPasok('');
    setIsModalOpen(true);
  };

  // Open Edit Trafo
  const openEditModal = (t: MasterTrafo) => {
    setEditingTrafo(t);
    setFormGardu(t.Gardu);
    setFormKonstruksi(t.Konstruksi);
    setFormGarduInduk(t.GarduInduk);
    setFormPenyulang(t.Penyulang);
    setFormMerkTrafo(t.MerkTrafo);
    setFormNoSeri(t.NoSeri);
    setFormTahun(t.Tahun === 'UNKNOW' ? '' : String(t.Tahun));
    setFormType(t.Type);
    setFormKapasitas(t.Kapasitas);
    setFormStatusTrafo(t.StatusTrafo);
    setFormTap(t.Tap);
    setFormPentanahanGround(t.PentanahanGround);
    setFormArusGround(t.ArusGround);
    setFormDaerahPasok(t.DaerahPasok || '');
    setIsModalOpen(true);
  };

  // Submit Add/Edit form
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formGardu.trim()) return;

    const targetId = formGardu.trim().toUpperCase();

    const payload: MasterTrafo = {
      TrafoID: targetId,
      Gardu: formGardu.trim(),
      Konstruksi: formKonstruksi,
      GarduInduk: formGarduInduk.trim(),
      Penyulang: formPenyulang.trim(),
      MerkTrafo: normalizeMerkTrafo(formMerkTrafo.trim() || 'UNKNOW'),
      NoSeri: formNoSeri.trim() || 'UNKNOW',
      Tahun: formTahun.trim() ? parseInt(formTahun, 10) : 'UNKNOW',
      Type: formType,
      Kapasitas: Number(formKapasitas) || 250,
      StatusTrafo: formStatusTrafo,
      Tap: Number(formTap) || 3,
      PentanahanGround: Number(formPentanahanGround) || 0,
      ArusGround: Number(formArusGround) || 0,
      CreatedAt: editingTrafo ? editingTrafo.CreatedAt : new Date().toISOString(),
      UpdatedAt: new Date().toISOString(),
      DaerahPasok: formDaerahPasok.trim()
    };

    onUpdateDbState((prev) => {
      const updatedMaster = [...prev.master];
      const existIdx = updatedMaster.findIndex(m => m.TrafoID === targetId);

      if (existIdx >= 0) {
        updatedMaster[existIdx] = payload;
      } else {
        updatedMaster.push(payload);
      }

      // Re-run analyses
      const parsedState = { ...prev, master: updatedMaster };
      const updatedAnalisa = { ...prev.analisa };
      updatedAnalisa[targetId] = parseTSVData('', parsedState).analisa[targetId];

      return {
        ...parsedState,
        analisa: updatedAnalisa
      };
    });

    setIsModalOpen(false);
  };

  // Delete Trafo PK
  const handleDeleteTrafo = (trafoId: string) => {
    if (confirm(`Apakah Anda yakin ingin menghapus data trafo gardu ${trafoId}? Riwayat pembebanan juga akan terhapus.`)) {
      onUpdateDbState((prev) => {
        const nextMaster = prev.master.filter(m => m.TrafoID !== trafoId);
        const nextSiang = { ...prev.siang };
        delete nextSiang[trafoId];
        const nextMalam = { ...prev.malam };
        delete nextMalam[trafoId];
        const nextAnalisa = { ...prev.analisa };
        delete nextAnalisa[trafoId];

        return {
          ...prev,
          master: nextMaster,
          siang: nextSiang,
          malam: nextMalam,
          analisa: nextAnalisa
        };
      });
    }
  };

  return (
    <div className="space-y-6">
      
      {/* ACTION TOPBAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center space-x-2">
          <Sparkles className="text-indigo-500" size={20} />
          <div>
            <h3 className="text-sm font-bold text-gray-800">Manajemen & Impor Database Aset</h3>
            <p className="text-[11px] text-gray-500">Impor ribuan data sekaligus atau kelola CRUD gardu individual</p>
          </div>
        </div>

        <div className="flex items-center space-x-2 self-end md:self-auto">
          {userRole === 'admin' ? (
            <>
              {isResetConfirming ? (
                <div className="flex items-center space-x-1 p-1 bg-red-50 border border-red-200 rounded-xl transition-all">
                  <span className="text-[10px] font-bold text-red-700 px-1.5">Yakin kosongkan?</span>
                  <button
                    onClick={handleResetDatabase}
                    className="px-2.5 py-1 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-all cursor-pointer"
                  >
                    Ya, Kosongkan!
                  </button>
                  <button
                    onClick={() => setIsResetConfirming(false)}
                    className="px-2 py-1 text-[10px] font-bold text-gray-500 bg-white border border-gray-200 hover:bg-gray-100 rounded-lg transition-all cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setIsResetConfirming(true)}
                  className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-xl border border-red-200 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-all cursor-pointer"
                  title="Kosongkan seluruh database trafo untuk mengunggah ulang data awal"
                >
                  <Trash2 size={14} />
                  <span>Kosongkan Database</span>
                </button>
              )}

              <button
                onClick={() => setShowImportSection(!showImportSection)}
                className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-all cursor-pointer"
              >
                <Upload size={14} />
                <span>{showImportSection ? 'Sembunyikan Panel Import' : 'Import Data Awal'}</span>
              </button>
              
              <button
                onClick={openAddModal}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 transition-all shadow-sm shadow-indigo-100 cursor-pointer"
              >
                <Plus size={15} />
                <span>Tambah Gardu Baru</span>
              </button>
            </>
          ) : (
            <span className="px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-xs font-bold tracking-tight uppercase">
              🔒 Hak Akses Petugas (Hanya Baca Database)
            </span>
          )}
        </div>
      </div>

      {/* COMPREHENSIVE SPREADSHEET IMPORTER */}
      <AnimatePresence>
        {showImportSection && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden bg-slate-50 border border-gray-200 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <FileText className="text-indigo-500" size={18} />
                <h4 className="text-xs font-bold text-gray-800">Upload / Paste Database Excel (Tab Separated)</h4>
              </div>
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  alert('Sistem ini mengenali format salinan tabel Excel langsung dari Google Spreadsheet dengan 172 Kolom fasa.');
                }}
                className="text-[11px] font-bold text-indigo-600 flex items-center hover:underline"
              >
                <HelpCircle size={12} className="mr-1" />
                Format Kolom
              </a>
            </div>

            <form onSubmit={handleBulkImport} className="space-y-3">
              <div className="border-2 border-dashed border-gray-200 rounded-xl p-4 text-center bg-white hover:bg-gray-100/50 transition relative">
                <input
                  type="file"
                  accept=".txt,.tsv,.csv,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center space-y-1 pointer-events-none">
                  <Upload size={24} className="text-gray-400" />
                  <span className="text-xs font-semibold text-gray-700">
                    {importFileName ? `File Terpilih: ${importFileName}` : 'Seret & Letakkan file Excel / Teks di sini atau Klik untuk memilih'}
                  </span>
                  <span className="text-[10px] text-gray-400">Arsip Excel (.xlsx / .xls) atau file Txt (.txt / .tsv) ekspor spreadsheet</span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Atau Paste Teks TSV di Sini</label>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Kopikan baris data mentah di sini, baris berisi tab-separated values..."
                  className="w-full h-24 p-3 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                />
              </div>

              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => { setImportText(''); setImportFileName(''); }}
                  className="px-3.5 py-1.5 rounded-xl border border-gray-200 text-xs text-gray-600 bg-white hover:bg-gray-50 cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={!importText.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  Proses & Sinkronisasi
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {importSuccess && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl text-xs flex items-center space-x-2"
        >
          <CheckCircle size={16} className="text-emerald-500 flex-shrink-0" />
          <span>{importSuccess}</span>
        </motion.div>
      )}

      {/* FILTER PANEL */}
      <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Pencarian & Ringkasan Trafo</h4>
        
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {/* Realtime Match Input */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Cari Gardu, GI, Penyulang, No Seri, Merk..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
            />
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

          {/* Kapasitas */}
          <div>
            <select
              value={filterCap}
              onChange={(e) => setFilterCap(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
            >
              <option value="">Semua Kapasitas</option>
              {uniqueCaps.map(c => <option key={c} value={c}>{c} kVA</option>)}
            </select>
          </div>

          {/* Merk */}
          <div>
            <select
              value={filterMerk}
              onChange={(e) => setFilterMerk(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
            >
              <option value="">Semua Pabrikan</option>
              {uniqueBrands.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* TRAFO LIST SPREADSHEET */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
          <span className="text-xs font-bold text-gray-600">Daftar Gardu Trafo ({filteredTrafos.length} aset cocok)</span>
          <span className="text-[11px] text-gray-400 font-medium">Klik aksi untuk input Pengukuran atau melihat Laporan individual</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100">
            <thead>
              <tr className="text-left text-[11px] font-bold text-gray-400 uppercase bg-gray-50/30">
                <th className="py-3 px-4">Gardu ID (P.K)</th>
                <th className="py-3 px-4">Konstruksi</th>
                <th className="py-3 px-4">GI / Trafo</th>
                <th className="py-3 px-4">Penyulang</th>
                <th className="py-3 px-4">Manufaktur</th>
                <th className="py-3 px-4">No Seri</th>
                <th className="py-3 px-4">Tahun</th>
                <th className="py-3 px-4 text-right">Kapasitas</th>
                <th className="py-3 px-4 text-center">Aksi Operasional</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-xs">
              {filteredTrafos.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-gray-400 font-medium">
                    Tidak ada gardu trafo yang cocok dengan kriteria pencarian.
                  </td>
                </tr>
              ) : (
                filteredTrafos.map((m) => (
                  <tr key={m.TrafoID} className="hover:bg-gray-50/50">
                    <td className="py-3 px-4">
                      <div className="font-bold text-gray-900">{m.Gardu}</div>
                      <div className="text-[10px] text-gray-400">{m.StatusTrafo}</div>
                    </td>
                    <td className="py-3 px-4 text-gray-600 font-medium">{m.Konstruksi}</td>
                    <td className="py-3 px-4 text-gray-700 font-semibold">{m.GarduInduk}</td>
                    <td className="py-3 px-4 text-gray-600 font-semibold">{m.Penyulang}</td>
                    <td className="py-3 px-4 text-gray-700 font-semibold">{m.MerkTrafo}</td>
                    <td className="py-3 px-4 text-gray-700 font-mono text-[11px]">{m.NoSeri}</td>
                    <td className="py-3 px-4 text-gray-600 font-medium">{m.Tahun}</td>
                    <td className="py-3 px-4 text-right text-gray-900 font-mono font-bold">{m.Kapasitas} kVA</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center space-x-2">
                        {/* Input Siang */}
                        <button
                          onClick={() => onSelectTrafoForMeasurement(m, 'siang')}
                          className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-[10px] transition cursor-pointer"
                        >
                          Siang
                        </button>
                        {/* Input Malam */}
                        <button
                          onClick={() => onSelectTrafoForMeasurement(m, 'malam')}
                          className="px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px] transition cursor-pointer"
                        >
                          Malam
                        </button>
                        {/* Laporan */}
                        <button
                          onClick={() => onSelectTrafoForReport(m)}
                          className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[10px] transition cursor-pointer"
                        >
                          Laporan
                        </button>
                        {/* Edit */}
                        {userRole === 'admin' && (
                          <button
                            onClick={() => openEditModal(m)}
                            className="p-1 rounded text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title="Ubah Aset"
                          >
                            <Edit size={14} />
                          </button>
                        )}
                        {/* Delete */}
                        {userRole === 'admin' && (
                          <button
                            onClick={() => handleDeleteTrafo(m.TrafoID)}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Hapus Aset"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* IMPORT HISTORY LOGS */}
      {logs.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-3">
          <div className="flex items-center space-x-2 border-b border-gray-50 pb-2">
            <History size={16} className="text-gray-400" />
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Histori Import / Pembaruan</h4>
          </div>

          <div className="space-y-2 max-h-32 overflow-y-auto">
            {logs.map((log) => (
              <div key={log.ImportID} className="flex justify-between items-center text-xs p-2.5 bg-gray-50 rounded-xl">
                <div>
                  <span className="font-semibold text-gray-800">{log.NamaFile}</span>
                  <p className="text-[10px] text-gray-400">{log.Keterangan}</p>
                </div>
                <span className="text-[10px] text-gray-400 font-mono">
                  {new Date(log.WaktuImport).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-transparent flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-xs"
              onClick={() => setIsModalOpen(false)}
            />

            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden relative z-10 max-h-[90vh] flex flex-col"
            >
              <div className="px-5 py-4 border-b border-gray-100 bg-gray-55 flex justify-between items-center bg-indigo-50/50">
                <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">
                  {editingTrafo ? 'Ubah Data Master Trafo' : 'Tambah Aset Trafo Baru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-gray-400 hover:text-gray-600 text-lg font-bold"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
                {/* Gardu name acts as TrafoID */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Nama Gardu ID (P.K)</label>
                    <input
                      type="text"
                      required
                      disabled={!!editingTrafo}
                      placeholder="Contoh: MASK"
                      value={formGardu}
                      onChange={(e) => setFormGardu(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Konstruksi</label>
                    <select
                      value={formKonstruksi}
                      onChange={(e) => setFormKonstruksi(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    >
                      <option value="PORTAL">PORTAL</option>
                      <option value="CANTOL">CANTOL</option>
                      <option value="TEMBOK">TEMBOK</option>
                      <option value="GARPOR">GARPOR</option>
                      <option value="PADMOUNT">PADMOUNT</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Gardu Induk / Trafo</label>
                    <input
                      type="text"
                      placeholder="Contoh: BOGOR BARU / TRF 6"
                      value={formGarduInduk}
                      onChange={(e) => setFormGarduInduk(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Penyulang</label>
                    <input
                      type="text"
                      placeholder="Contoh: BOM"
                      value={formPenyulang}
                      onChange={(e) => setFormPenyulang(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Merk Trafo</label>
                    <input
                      type="text"
                      list="merk-trafo-options"
                      placeholder="Contoh: TRAFINDO"
                      value={formMerkTrafo}
                      onChange={(e) => setFormMerkTrafo(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                    <datalist id="merk-trafo-options">
                      {LIST_MERK_TRAFO.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                    <p className="text-[9px] text-indigo-500/80 mt-1 font-medium">Auto-koreksi ke standar pabrikan resmi Si-BETA.</p>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">No Seri</label>
                    <input
                      type="text"
                      placeholder="Contoh: 122342"
                      value={formNoSeri}
                      onChange={(e) => setFormNoSeri(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Kapasitas (kVA)</label>
                    <input
                      type="number"
                      required
                      value={formKapasitas}
                      onChange={(e) => setFormKapasitas(parseFloat(e.target.value) || 100)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Tahun Trafo</label>
                    <input
                      type="text"
                      placeholder="Contoh: 2017"
                      value={formTahun}
                      onChange={(e) => setFormTahun(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Tipe</label>
                    <select
                      value={formType}
                      onChange={(e) => setFormType(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    >
                      <option value="OUTDOOR">OUTDOOR</option>
                      <option value="INDOOR">INDOOR</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Status Trafo</label>
                    <input
                      type="text"
                      placeholder="Original / Revisi"
                      value={formStatusTrafo}
                      onChange={(e) => setFormStatusTrafo(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Tap Posisi (1-6)</label>
                    <input
                      type="number"
                      min="1"
                      max="6"
                      value={formTap}
                      onChange={(e) => setFormTap(parseInt(e.target.value, 10) || 3)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Daerah Pasok</label>
                    <input
                      type="text"
                      placeholder="Daerah Pasok"
                      value={formDaerahPasok}
                      onChange={(e) => setFormDaerahPasok(e.target.value)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Pentanahan Neutral-Ground (Ohm)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formPentanahanGround}
                      onChange={(e) => setFormPentanahanGround(parseFloat(e.target.value) || 0)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Arus Ground (Ampere)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formArusGround}
                      onChange={(e) => setFormArusGround(parseFloat(e.target.value) || 0)}
                      className="w-full p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100 flex justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 border border-gray-200 text-xs text-gray-600 rounded-xl bg-white hover:bg-gray-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl cursor-pointer"
                  >
                    Simpan Aset Trafo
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
