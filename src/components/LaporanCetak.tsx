import React, { useState, useMemo } from 'react';
import { MasterTrafo, DatabaseState, PengukuranData, AnalisaTrafo } from '../types';
import { FileText, Download, Printer, Filter, ChevronRight, CheckCircle, Calendar, Grid, Loader2, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

interface LaporanCetakProps {
  master: MasterTrafo[];
  existingState: DatabaseState;
}

export default function LaporanCetak({ master, existingState }: LaporanCetakProps) {
  // Report Filter states
  const [filterGardu, setFilterGardu] = useState('');
  const [filterPenyulang, setFilterPenyulang] = useState('');
  const [filterGI, setFilterGI] = useState('');
  const [filterMerk, setFilterMerk] = useState('');
  const [filterCap, setFilterCap] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterKondisi, setFilterKondisi] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Selected Trafo for single-focus preview
  const [targetTrafoId, setTargetTrafoId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [viewDashboardUnmeasured, setViewDashboardUnmeasured] = useState(false);
  const [visibleCount, setVisibleCount] = useState(15);
  const [isPrintingAll, setIsPrintingAll] = useState(false);

  // Reset pagination on filter updates to keep rendering lightning fast
  React.useEffect(() => {
    setVisibleCount(15);
  }, [filterGardu, filterPenyulang, filterGI, filterMerk, filterCap, filterStatus, filterKondisi, startDate, endDate]);

  // Filters calculation
  const uniquePenyulangs = useMemo(() => Array.from(new Set(master.map(m => m.Penyulang).filter(Boolean))), [master]);
  const uniqueGIs = useMemo(() => Array.from(new Set(master.map(m => m.GarduInduk).filter(Boolean))), [master]);
  const uniqueBrands = useMemo(() => Array.from(new Set(master.map(m => m.MerkTrafo).filter(Boolean))), [master]);
  const uniqueCaps = useMemo(() => Array.from(new Set(master.map(m => m.Kapasitas).filter(Boolean).sort((a,b) => a-b))), [master]);

  // Unmeasured Calculation
  const unmeasuredSiang = useMemo(() => master.filter(m => !existingState.siang[m.TrafoID]), [master, existingState.siang]);
  const unmeasuredMalam = useMemo(() => master.filter(m => !existingState.malam[m.TrafoID]), [master, existingState.malam]);
  
  // Groups unmeasured items by Penyulang
  const unmeasuredByPenyulang = useMemo(() => {
    const grouped: Record<string, {siang: MasterTrafo[], malam: MasterTrafo[]}> = {};
    
    uniquePenyulangs.forEach(p => {
      grouped[p] = { siang: [], malam: [] };
    });
    // For those with undefined penyulang
    grouped['Tidak Diketahui'] = { siang: [], malam: [] };

    master.forEach(m => {
      const p = m.Penyulang || 'Tidak Diketahui';
      if (!grouped[p]) {
        grouped[p] = { siang: [], malam: [] };
      }
      if (!existingState.siang[m.TrafoID]) grouped[p].siang.push(m);
      if (!existingState.malam[m.TrafoID]) grouped[p].malam.push(m);
    });

    return grouped;
  }, [master, existingState, uniquePenyulangs]);

  // Filter criteria logic mapping
  const filteredReports = useMemo(() => {
    return master.filter((m) => {
      const matchesGardu = filterGardu === '' || m.Gardu.toLowerCase().includes(filterGardu.toLowerCase());
      const matchesPenyulang = filterPenyulang === '' || m.Penyulang === filterPenyulang;
      const matchesGI = filterGI === '' || m.GarduInduk === filterGI;
      const matchesMerk = filterMerk === '' || m.MerkTrafo === filterMerk;
      const matchesCap = filterCap === '' || m.Kapasitas === parseFloat(filterCap);
      const matchesStatus = filterStatus === '' || m.StatusTrafo === filterStatus;

      // Filter by loading conditions
      const an = existingState.analisa[m.TrafoID];
      const matchesKondisi = filterKondisi === '' || (an && an.StatusPembebanan === filterKondisi);

      // Simple dates matching check on measurements
      const siangRecord = existingState.siang[m.TrafoID];
      if (startDate !== '' || endDate !== '') {
        if (!siangRecord) return false;
        const measDate = new Date(siangRecord.TanggalUkur);
        if (startDate !== '' && measDate < new Date(startDate)) return false;
        if (endDate !== '' && measDate > new Date(endDate)) return false;
      }

      return matchesGardu && matchesPenyulang && matchesGI && matchesMerk && matchesCap && matchesStatus && matchesKondisi;
    });
  }, [master, existingState, filterGardu, filterPenyulang, filterGI, filterMerk, filterCap, filterStatus, filterKondisi, startDate, endDate]);

  // If a single Trafo is isolated for printing, prioritize that
  const displayedReports = useMemo(() => {
    if (targetTrafoId) {
      return master.filter(m => m.TrafoID === targetTrafoId);
    }
    if (isPrintingAll) {
      return filteredReports;
    }
    return filteredReports.slice(0, visibleCount);
  }, [targetTrafoId, filteredReports, master, isPrintingAll, visibleCount]);

  // Clean-up isolated printing focus state after user initiates print/PDF save
  React.useEffect(() => {
    const handleAfterPrint = () => {
      setTargetTrafoId(null);
      setIsPrintingAll(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  // Download tabular report in CSV (compatible with MS Excel)
  const handleExportExcel = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    
    // Header columns
    csvContent += 'TrafoID,Gardu,Konstruksi,GarduInduk,Penyulang,Merk,NoSeri,Tahun,Kapasitas,StatusTrafo,RS_Siang,RN_Siang,I_Netral_Siang,RS_Malam,RN_Malam,I_Netral_Malam,Beban_Total_Max,Status_Pembebanan,Total_Losses_Watt\n';

    filteredReports.forEach((m) => {
      const siangRec = existingState.siang[m.TrafoID];
      const malamRec = existingState.malam[m.TrafoID];
      const an = existingState.analisa[m.TrafoID];

      const row = [
        m.TrafoID,
        m.Gardu,
        m.Konstruksi,
        m.GarduInduk,
        m.Penyulang,
        m.MerkTrafo,
        m.NoSeri,
        m.Tahun,
        m.Kapasitas,
        m.StatusTrafo,
        siangRec ? siangRec.RS : 0,
        siangRec ? siangRec.RN : 0,
        siangRec ? siangRec.jurusans.reduce((acc, curr) => acc + curr.n, 0) : 0,
        malamRec ? malamRec.RS : 0,
        malamRec ? malamRec.RN : 0,
        malamRec ? malamRec.jurusans.reduce((acc, curr) => acc + curr.n, 0) : 0,
        an ? an.PersenTotal.toFixed(1) : 0,
        an ? an.StatusPembebanan : 'Belum Terukur',
        an ? an.TotalLosses.toFixed(1) : 0
      ];

      csvContent += row.join(',') + '\n';
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `REKAPITULASI_LAPORAN_BETA_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Perform full visual document print trigger
  const handlePrint = (singleTrafoId: string | null) => {
    if (singleTrafoId) {
      setTargetTrafoId(singleTrafoId);
    } else {
      setTargetTrafoId(null);
      setIsPrintingAll(true);
    }
    setTimeout(() => {
      window.print();
    }, 500);
  };

  // Direct export to PDF without print dialog
  const handleExportPdfDirect = async (trafoId: string, garduName: string) => {
    setExportingId(trafoId);
    try {
      // Find the element
      const element = document.getElementById(`card-report-${trafoId}`);
      if (!element) {
        alert("Elemen laporan tidak ditemukan.");
        return;
      }

      // Hide print-hidden elements by changing visibility temporarily
      const hdElements: HTMLElement[] = [];
      const printHidden = element.querySelectorAll('.print\\:hidden');
      printHidden.forEach((el) => {
        const h = el as HTMLElement;
        if (h.style.display !== 'none') {
          h.style.display = 'none';
          hdElements.push(h);
        }
      });

      // Render canvas
      const canvas = await html2canvas(element, {
        scale: 2, // High DPI
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });

      // Restore visibility
      hdElements.forEach((el) => {
        el.style.display = 'inline-flex';
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 190; // margin left/right 10mm
      const pageHeight = 277; // roughly A4 printable height with margin
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      let heightLeft = imgHeight;
      let position = 10; // Top margin

      pdf.addImage(imgData, 'PNG', 10, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight + 10;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 10, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`LAPORAN_BETA_GARDU_${garduName.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Ada masalah saat ekspor PDF:', error);
      alert('Gagal menghasilkan PDF langsung. Silakan gunakan tombol "Ekspor PDF / Cetak" di sebelah kanan.');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* EXPORT CONTROL TAB */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
        <div>
          <h3 className="text-sm font-bold text-gray-800 tracking-tight">Kompilasi Laporan Teknis</h3>
          <p className="text-[11px] text-gray-400 mt-1">Cetak laporan individual, rekapitulasi filter, atau salin arsip Excel</p>
        </div>

        <div className="flex items-center space-x-2">
          {/* Export CSV button */}
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:shadow-xs transition"
          >
            <Download size={14} className="text-gray-500" />
            <span>Ekspor ke CSV/Excel</span>
          </button>
          
          {/* Print entire filter list */}
          <button
            onClick={() => handlePrint(null)}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-md shadow-indigo-100 transition cursor-pointer"
          >
            <Printer size={14} />
            <span>Cetak Seluruh Filter ({filteredReports.length})</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        
        {/* MULTIPLE SIDEBAR FILTERS CARD */}
        <div className="lg:col-span-1 bg-white p-5 rounded-3xl border border-gray-150 space-y-4">
          <div className="flex items-center space-x-2 border-b border-gray-50 pb-2">
            <Filter size={15} className="text-gray-400" />
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-widest">Filter Laporan</h4>
          </div>

          {/* Gardu */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Nama Gardu</label>
            <input
              type="text"
              placeholder="Cari nama gardu..."
              value={filterGardu}
              onChange={(e) => setFilterGardu(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/50"
            />
          </div>

          {/* Penyulang */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Penyulang</label>
            <select
              value={filterPenyulang}
              onChange={(e) => setFilterPenyulang(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/40"
            >
              <option value="">Semua Penyulang</option>
              {uniquePenyulangs.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          {/* GI */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Gardu Induk</label>
            <select
              value={filterGI}
              onChange={(e) => setFilterGI(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/40"
            >
              <option value="">Semua GI</option>
              {uniqueGIs.map(gi => <option key={gi} value={gi}>{gi}</option>)}
            </select>
          </div>

          {/* Kapasitas */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Kapasitas</label>
            <select
              value={filterCap}
              onChange={(e) => setFilterCap(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/40"
            >
              <option value="">Semua Kapasitas</option>
              {uniqueCaps.map(c => <option key={c} value={c}>{c} kVA</option>)}
            </select>
          </div>

          {/* Kondisi Pembebanan */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Kondisi Beban</label>
            <select
              value={filterKondisi}
              onChange={(e) => setFilterKondisi(e.target.value)}
              className="w-full text-xs p-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50/40"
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

          {/* Rentang Tanggal */}
          <div className="space-y-2 pt-2 border-t border-gray-100">
            <span className="text-[10px] font-bold text-gray-450 uppercase flex items-center mb-1">
              <Calendar size={12} className="mr-1 text-gray-400" />
              Rentang Tanggal
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full text-xs p-1.5 border border-gray-200 rounded-xl focus:outline-none bg-gray-50/50"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full text-xs p-1.5 border border-gray-200 rounded-xl focus:outline-none bg-gray-50/50"
            />
          </div>

          {/* Unmeasured Summary */}
          <div className="space-y-3 pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-rose-500 uppercase flex items-center">
                <AlertTriangle size={12} className="mr-1" />
                Belum Terukur
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center text-[10px]">
              <div className="bg-rose-50 p-2 rounded-xl border border-rose-100">
                <span className="block font-bold text-rose-800 text-lg">{unmeasuredSiang.length}</span>
                <span className="text-gray-500 mt-0.5 block">Siang</span>
              </div>
              <div className="bg-indigo-50 p-2 rounded-xl border border-indigo-100">
                <span className="block font-bold text-indigo-800 text-lg">{unmeasuredMalam.length}</span>
                <span className="text-gray-500 mt-0.5 block">Malam</span>
              </div>
            </div>
            <button 
              onClick={() => setViewDashboardUnmeasured(true)}
              className="w-full py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 transition cursor-pointer"
            >
              Buka Dashboard Monitoring
            </button>
          </div>
        </div>

        {/* COMPREHENSIVE RENDER CONTAINER FOR AUDITS */}
        <div id="printable-area" className="lg:col-span-3 space-y-6">
          {viewDashboardUnmeasured ? (
             <div className="space-y-6">
                {/* Header Dashboard */}
                <div className="flex items-center justify-between bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                   <div>
                     <h3 className="text-lg font-black text-gray-800 flex items-center">
                       <AlertTriangle className="mr-2 text-rose-500" />
                       Dashboard Monitoring Belum Terukur
                     </h3>
                     <p className="text-[11px] text-gray-400 mt-1">Daftar gardu yang belum dilaksanakan pengukuran beban, dikelompokkan per Penyulang.</p>
                   </div>
                   <button 
                     onClick={() => setViewDashboardUnmeasured(false)}
                     className="px-4 py-2 border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                   >
                     Tutup Dashboard
                   </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(Object.entries(unmeasuredByPenyulang) as [string, {siang: MasterTrafo[], malam: MasterTrafo[]}][]).map(([penyulang, data]) => {
                    const totalUnmeasured = data.siang.length + data.malam.length;
                    if (totalUnmeasured === 0) return null;
                    return (
                       <div key={penyulang} className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm">
                          <h4 className="font-bold text-gray-800 border-b border-gray-100 pb-2 mb-3">Penyulang: <span className="text-indigo-700">{penyulang}</span></h4>
                          <div className="space-y-4">
                            <div>
                               <span className="text-[10px] font-bold text-rose-700 uppercase block mb-2">Siang ({data.siang.length})</span>
                               {data.siang.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {data.siang.map(m => (
                                      <span key={`siang-${m.TrafoID}`} className="text-[11px] bg-rose-50 text-rose-800 border border-rose-200 px-2 py-1 rounded-lg">
                                        {m.Gardu}
                                      </span>
                                    ))}
                                  </div>
                               ) : <span className="text-[10px] text-gray-400 bg-gray-50 px-2 py-1 rounded-md border border-gray-100">Tuntas</span>}
                            </div>
                            <div>
                               <span className="text-[10px] font-bold text-indigo-700 uppercase block mb-2">Malam ({data.malam.length})</span>
                               {data.malam.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {data.malam.map(m => (
                                      <span key={`malam-${m.TrafoID}`} className="text-[11px] bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-1 rounded-lg">
                                        {m.Gardu}
                                      </span>
                                    ))}
                                  </div>
                               ) : <span className="text-[10px] text-gray-400 bg-gray-50 px-2 py-1 rounded-md border border-gray-100">Tuntas</span>}
                            </div>
                          </div>
                       </div>
                    );
                  })}
                </div>
             </div>
          ) : (
            <>
              {targetTrafoId && (
            <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50 border border-rose-200 p-4 rounded-3xl text-xs text-rose-900 font-semibold shadow-xs">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
                <span>Meninjau pratinjau <strong>Gardu: {displayedReports[0]?.Gardu}</strong>. Ekspor atau unduh instan:</span>
              </div>
              <div className="flex items-center gap-2 self-stretch sm:self-auto">
                <button
                  onClick={() => handleExportPdfDirect(displayedReports[0]?.TrafoID, displayedReports[0]?.Gardu)}
                  disabled={exportingId !== null}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-md shadow-indigo-100 transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {exportingId === displayedReports[0]?.TrafoID ? (
                    <>
                      <Loader2 size={12} className="animate-spin" />
                      <span>Mendownload PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download size={12} />
                      <span>Unduh PDF Langsung</span>
                    </>
                  )}
                </button>
                <button 
                  onClick={() => setTargetTrafoId(null)}
                  className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl bg-white border hover:bg-rose-100 border-rose-200 transition duration-150 text-rose-800 text-[11px] font-bold font-sans cursor-pointer text-center shrink-0"
                >
                  Batal / Kembali
                </button>
              </div>
            </div>
          )}

          {displayedReports.length === 0 ? (
            <div className="bg-white p-12 rounded-3xl border border-gray-100 shadow-sm text-center text-gray-400 font-medium">
              Tidak ada record yang sejalan dengan filter penelusuran.
            </div>
          ) : (
            displayedReports.map((t, index) => {
              const siang = existingState.siang[t.TrafoID] || null;
              const malam = existingState.malam[t.TrafoID] || null;
              const an = existingState.analisa[t.TrafoID] || null;

              return (
                <div 
                  key={t.TrafoID}
                  id={`card-report-${t.TrafoID}`}
                  className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden p-6 space-y-6 break-after-page page-break"
                >
                  
                  {/* DOCUMENT TITLE BLOCK */}
                  <div className="flex justify-between items-start border-b border-gray-100 pb-4">
                    <div>
                      <span className="text-[10px] font-bold text-indigo-600 tracking-widest uppercase">
                        Kompilasi Laporan Teknis Aset Listrik
                      </span>
                      <h3 className="text-xl font-black text-gray-800 mt-1">GARDU: {t.Gardu}</h3>
                      <p className="text-xs text-gray-400 mt-0.5">ID Aset: <span className="font-mono text-gray-600 font-bold">{t.TrafoID}</span></p>
                    </div>

                    <div className="text-right flex flex-col sm:flex-row items-stretch sm:items-center gap-2 print:hidden">
                      <button
                        onClick={() => handleExportPdfDirect(t.TrafoID, t.Gardu)}
                        disabled={exportingId !== null}
                        className="print:hidden inline-flex items-center justify-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition duration-150 cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap"
                      >
                        {exportingId === t.TrafoID ? (
                          <>
                            <Loader2 size={12} className="animate-spin text-indigo-600" />
                            <span>Mengekspor...</span>
                          </>
                        ) : (
                          <>
                            <Download size={12} className="text-indigo-600" />
                            <span>Unduh PDF Langsung</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => handlePrint(t.TrafoID)}
                        className="print:hidden inline-flex items-center justify-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition duration-150 cursor-pointer shadow-xs whitespace-nowrap"
                      >
                        <Printer size={12} className="text-rose-500" />
                        <span>Pratinjau / Cetak</span>
                      </button>
                    </div>
                  </div>

                  {/* IDENTITAS ASET */}
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs leading-relaxed">
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-wider">Merk Trafo</span>
                      <span className="font-semibold text-gray-800">{t.MerkTrafo}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-wider">No Seri / Tahun</span>
                      <span className="font-semibold text-gray-800">{t.NoSeri} &bull; {t.Tahun}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-wider">Kapasitas Daya</span>
                      <span className="font-black text-indigo-700">{t.Kapasitas} kVA</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-wider">GI / Penyulang</span>
                      <span className="font-semibold text-gray-800">{t.GarduInduk} / {t.Penyulang}</span>
                    </div>
                  </div>

                  {/* DOUBLE COLUMNS SIANG & MALAM */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                    
                    {/* SIANG TABLE SUMMARY */}
                    <div className="border border-gray-150 rounded-2xl overflow-hidden p-4 space-y-3 bg-amber-500/2">
                      <div className="flex items-center justify-between border-b pb-1.5 border-gray-100">
                        <span className="text-xs font-bold text-amber-800 tracking-tight flex items-center">
                          <span className="w-2 h-2 rounded-full bg-amber-500 mr-2"></span>
                          Rekap Beban Siang
                        </span>
                        {siang ? (
                          <span className="text-[10px] font-mono text-gray-400">{siang.TanggalUkur} pukul {siang.JamUkur || '12:00'}</span>
                        ) : (
                          <span className="text-[10px] text-rose-500 font-bold">Belum Terukur</span>
                        )}
                      </div>

                      {siang && (
                        <div className="space-y-2 text-xs">
                          <div className="grid grid-cols-3 gap-2 font-mono text-[10px] bg-slate-50 p-2 rounded-lg border text-center font-bold">
                            <div>R-N: {siang.RN}V</div>
                            <div>S-N: {siang.SN}V</div>
                            <div>T-N: {siang.TN}V</div>
                          </div>

                          <div className="space-y-1 leading-none max-h-32 overflow-y-auto pr-1">
                            {siang.jurusans.map((jur, k) => {
                              const active = jur.r > 1 || jur.s > 1 || jur.t > 1;
                              if (!active) return null;
                              return (
                                <div key={k} className="flex justify-between p-1.5 bg-white border-b hover:bg-slate-50">
                                  <span className="font-semibold text-gray-500">J{k+1}</span>
                                  <span className="font-mono text-gray-700">R:{jur.r}A &bull; S:{jur.s}A &bull; T:{jur.t}A &bull; N:{jur.n}A</span>
                                </div>
                              );
                            })}
                          </div>
                          <div className="text-[10px] text-gray-400 mt-1">Petugas: <span className="font-bold text-gray-600">{siang.NamaPetugas}</span></div>
                        </div>
                      )}
                    </div>

                    {/* MALAM TABLE SUMMARY */}
                    <div className="border border-gray-150 rounded-2xl overflow-hidden p-4 space-y-3 bg-indigo-500/2">
                      <div className="flex items-center justify-between border-b pb-1.5 border-gray-100">
                        <span className="text-xs font-bold text-indigo-800 tracking-tight flex items-center">
                          <span className="w-2 h-2 rounded-full bg-indigo-500 mr-2"></span>
                          Rekap Beban Malam
                        </span>
                        {malam ? (
                          <span className="text-[10px] font-mono text-gray-400">{malam.TanggalUkur} pukul {malam.JamUkur || '19:00'}</span>
                        ) : (
                          <span className="text-[10px] text-rose-500 font-bold">Belum Terukur</span>
                        )}
                      </div>

                      {malam && (
                        <div className="space-y-2 text-xs">
                          <div className="grid grid-cols-3 gap-2 font-mono text-[10px] bg-slate-50 p-2 rounded-lg border text-center font-bold">
                            <div>R-N: {malam.RN}V</div>
                            <div>S-N: {malam.SN}V</div>
                            <div>T-N: {malam.TN}V</div>
                          </div>

                          <div className="space-y-1 leading-none max-h-32 overflow-y-auto pr-1">
                            {malam.jurusans.map((jur, k) => {
                              const active = jur.r > 1 || jur.s > 1 || jur.t > 1;
                              if (!active) return null;
                              return (
                                <div key={k} className="flex justify-between p-1.5 bg-white border-b hover:bg-slate-50">
                                  <span className="font-semibold text-gray-500">J{k+1}</span>
                                  <span className="font-mono text-gray-700">R:{jur.r}A &bull; S:{jur.s}A &bull; T:{jur.t}A &bull; N:{jur.n}A</span>
                                </div>
                              );
                            })}
                          </div>
                          <div className="text-[10px] text-gray-400 mt-1">Petugas: <span className="font-bold text-gray-600">{malam.NamaPetugas}</span></div>
                        </div>
                      )}
                    </div>

                  </div>

                  {/* ANALISA PARAMETER RESUME */}
                  {an && (
                    <div className="p-4 bg-gray-50 rounded-2xl border border-gray-150 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Status Pembebanan</span>
                        <span className="text-sm font-black text-indigo-900">{an.StatusPembebanan}</span>
                        <span className="text-[10px] text-gray-500 block font-mono font-semibold mt-1">Load Maks: {an.PersenTotal.toFixed(1)}%</span>
                      </div>

                      <div>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Unbalance & nominal</span>
                        <span className="font-mono font-bold text-gray-700 block mt-1">Unbalance: {an.PersenUnbalance.toFixed(1)}%</span>
                        <span className="text-[10px] text-gray-500 block font-mono">I Nom: {an.INominal.toFixed(1)} Ampere</span>
                      </div>

                      <div className="md:col-span-2">
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Rugi-Rugi Daya (Losses)</span>
                        <div className="grid grid-cols-2 gap-2 mt-1 leading-tight text-[11px]">
                          <div>Losses Netral: <span className="font-bold text-gray-700 font-mono">{an.LossesNetral.toFixed(1)}W</span></div>
                          <div>Losses Grounding: <span className="font-bold text-gray-700 font-mono">{an.LossesGround.toFixed(1)}W</span></div>
                        </div>
                        <div className="text-rose-700 font-semibold font-mono mt-1 text-[11px]">Total Losses Tergabung: {an.TotalLosses.toFixed(1)} Watt</div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Lazy Load Pagination */}
          {displayedReports.length > 0 && !targetTrafoId && !isPrintingAll && filteredReports.length > visibleCount && (
            <div className="print:hidden flex flex-col items-center justify-center p-6 bg-white rounded-3xl border border-gray-150 shadow-xs space-y-2 text-center mt-4">
              <p className="text-xs text-gray-500">
                Menampilkan <strong>{displayedReports.length}</strong> dari <strong>{filteredReports.length}</strong> Gardu yang terfilter.
              </p>
              <div className="flex gap-2.5">
                <button
                  onClick={() => setVisibleCount(prev => prev + 15)}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition duration-150 cursor-pointer shadow-md shadow-indigo-100"
                >
                  Tampilkan Lebih Banyak (+15)
                </button>
                <button
                  onClick={() => setVisibleCount(filteredReports.length)}
                  className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition duration-150 cursor-pointer border border-slate-200"
                >
                  Tampilkan Semua
                </button>
              </div>
            </div>
          )}
          </>
          )}
        </div>

      </div>

    </div>
  );
}
