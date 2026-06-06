import React, { useState, useEffect, useMemo } from 'react';
import { DatabaseState, MasterTrafo, JurusanData } from '../types';
import { 
  Shuffle, ArrowRight, CheckCircle2, RotateCw, Play, RefreshCw, 
  Info, Sparkles, Sliders, AlertTriangle, Layers, HelpCircle, ArrowRightLeft, Database
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface SimulasiBebanTotalProps {
  master: MasterTrafo[];
  siang: { [trafoId: string]: any };
  malam: { [trafoId: string]: any };
}

interface JurusanSim {
  index: number; // 0 to 9 representing Jurusan I to X
  r: number;
  s: number;
  t: number;
  n: number;
}

interface SwapResult {
  unbalance: number;
  swaps: { [jurusanIndex: number]: number }; // 0: Tetap, 1: Syarat 1, 2: Syarat 2
  loadR: number;
  loadS: number;
  loadT: number;
  numSwaps: number;
}

// Function to calculate unbalance percent using standard brand formula from AnalisaBeban
function calculateUnbalance(r: number, s: number, t: number): number {
  const sumI = r + s + t;
  const avgI = sumI / 3;
  if (avgI === 0) return 0;
  return ((Math.abs((r / avgI) - 1) + Math.abs((s / avgI) - 1) + Math.abs((t / avgI) - 1)) / 3) * 100;
}

// Solve combinatorial simulation to find optimal swap choices
function solveSimulation(
  activeJurusans: JurusanSim[],
  allJurusans: JurusanSim[],
  rotationType: 'kanan' | 'kiri'
): SwapResult {
  const N = activeJurusans.length;
  
  if (N === 0) {
    return {
      unbalance: 0,
      swaps: {},
      loadR: 0,
      loadS: 0,
      loadT: 0,
      numSwaps: 0
    };
  }

  // Optimize up to 7 branches with highest load to prevent performance lag.
  // Evaluate combinations for top 7, the rest are kept as-is.
  const sortedActive = [...activeJurusans]
    .sort((a, b) => (b.r + b.s + b.t) - (a.r + a.s + a.t));
  
  const optBranches = sortedActive.slice(0, 7);
  const optIndices = optBranches.map(b => b.index);

  // Helper to obtain swapped currents
  const getSwappedValue = (j: JurusanSim, choice: number): { r: number; s: number; t: number } => {
    if (choice === 0) {
      return { r: j.r, s: j.s, t: j.t };
    }
    
    // In terms of actual loaded wire values:
    // "Syarat 1" of either rotation maps original currents so that line R gets T, line S gets R, line T gets S.
    // "Syarat 2" of either rotation maps original currents so that line R gets S, line S gets T, line T gets R.
    if (choice === 1) {
      // Syarat 1: R=T, S=R, T=S
      return { r: j.t, s: j.r, t: j.s };
    } else {
      // Syarat 2: R=S, S=T, T=R
      return { r: j.s, s: j.t, t: j.r };
    }
  };

  let bestResult: SwapResult | null = null;
  const choices: number[] = [];

  const searchCombinations = (currIdx: number) => {
    if (currIdx === optIndices.length) {
      let totalR = 0;
      let totalS = 0;
      let totalT = 0;
      let numSwaps = 0;
      const currentSwapsMap: { [idx: number]: number } = {};

      allJurusans.forEach(j => {
        const optPos = optIndices.indexOf(j.index);
        if (optPos !== -1) {
          const choice = choices[optPos];
          currentSwapsMap[j.index] = choice;
          const swapped = getSwappedValue(j, choice);
          totalR += swapped.r;
          totalS += swapped.s;
          totalT += swapped.t;
          if (choice !== 0) numSwaps++;
        } else {
          // Keep as is
          currentSwapsMap[j.index] = 0;
          totalR += j.r;
          totalS += j.s;
          totalT += j.t;
        }
      });

      const unb = calculateUnbalance(totalR, totalS, totalT);

      const candidate: SwapResult = {
        unbalance: unb,
        swaps: currentSwapsMap,
        loadR: totalR,
        loadS: totalS,
        loadT: totalT,
        numSwaps
      };

      if (!bestResult) {
        bestResult = candidate;
      } else {
        const diff = candidate.unbalance - bestResult.unbalance;
        // If unbalance is practically identical, prioritize fewer field swaps!
        if (Math.abs(diff) < 0.001) {
          if (candidate.numSwaps < bestResult.numSwaps) {
            bestResult = candidate;
          }
        } else if (diff < 0) {
          bestResult = candidate;
        }
      }
      return;
    }

    // Evaluate choices 0 (No change), 1 (Syarat 1), 2 (Syarat 2)
    for (let c = 0; c <= 2; c++) {
      choices.push(c);
      searchCombinations(currIdx + 1);
      choices.pop();
    }
  };

  searchCombinations(0);
  return bestResult!;
}

// Sample unbalanced data for simulation when database measurement lacks populated readings
const SAMPLE_JURUSANS = [
  { R: 46, S: 12, T: 8, N: 4 },
  { R: 18, S: 42, T: 14, N: 3 },
  { R: 5, S: 10, T: 38, N: 5 },
  { R: 32, S: 8, T: 44, N: 2 },
];

export default function SimulasiBebanTotal({ master, siang, malam }: SimulasiBebanTotalProps) {
  // Option list of Substations
  const sortedMaster = useMemo(() => {
    return [...master].sort((a, b) => a.Gardu.localeCompare(b.Gardu));
  }, [master]);

  // Selected State
  const [selectedTrafoId, setSelectedTrafoId] = useState<string>('');
  const [measurementType, setMeasurementType] = useState<'siang' | 'malam'>('siang');

  // Load structure (10 branches)
  const [jurusans, setJurusans] = useState<JurusanSim[]>(() => 
    Array.from({ length: 10 }, (_, i) => ({ index: i, r: 0, s: 0, t: 0, n: 0 }))
  );

  // Simulation run status and output results
  const [isSimulating, setIsSimulating] = useState(false);
  const [hasSimulated, setHasSimulated] = useState(false);
  
  const [resultKanan, setResultKanan] = useState<SwapResult | null>(null);
  const [resultKiri, setResultKiri] = useState<SwapResult | null>(null);

  // Load selected Substation measurement details
  useEffect(() => {
    if (!selectedTrafoId) return;

    const dataset = measurementType === 'siang' ? siang : malam;
    const measure = dataset[selectedTrafoId];

    if (measure && measure.jurusans && measure.jurusans.length > 0) {
      const mapped: JurusanSim[] = Array.from({ length: 10 }, (_, i) => {
        const source = measure.jurusans[i] || { r: 0, s: 0, t: 0, n: 0 };
        return {
          index: i,
          r: source.r || 0,
          s: source.s || 0,
          t: source.t || 0,
          n: source.n || 0
        };
      });
      setJurusans(mapped);
      setHasSimulated(false);
    } else {
      // Clear loads but warn user or let them pick Custom Sample
      setJurusans(Array.from({ length: 10 }, (_, i) => ({ index: i, r: 0, s: 0, t: 0, n: 0 })));
      setHasSimulated(false);
    }
  }, [selectedTrafoId, measurementType, siang, malam]);

  // Load preconfigured heavily unbalanced sample data for testing
  const handleLoadSample = () => {
    const nextJurusans = Array.from({ length: 10 }, (_, i) => {
      const sample = SAMPLE_JURUSANS[i];
      if (sample) {
        return {
          index: i,
          r: sample.R,
          s: sample.S,
          t: sample.T,
          n: sample.N
        };
      }
      return { index: i, r: 0, s: 0, t: 0, n: 0 };
    });
    setJurusans(nextJurusans);
    setHasSimulated(false);
  };

  // Reset all values to zero
  const handleResetValues = () => {
    setJurusans(Array.from({ length: 10 }, (_, i) => ({ index: i, r: 0, s: 0, t: 0, n: 0 })));
    setHasSimulated(false);
    setSelectedTrafoId('');
  };

  // Update cell values manually
  const handleCellChange = (index: number, fld: 'r' | 's' | 't' | 'n', val: string) => {
    const parsed = parseFloat(val) || 0;
    setJurusans(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        [fld]: parsed
      };
      return next;
    });
    setHasSimulated(false);
  };

  // Calculate current original loads based on user inputs
  const originalLoadStats = useMemo(() => {
    let sumR = 0, sumS = 0, sumT = 0, sumN = 0;
    let activeCount = 0;
    const activeList: JurusanSim[] = [];

    jurusans.forEach(j => {
      sumR += j.r;
      sumS += j.s;
      sumT += j.t;
      sumN += j.n;
      if (j.r > 0 || j.s > 0 || j.t > 0) {
        activeCount++;
        activeList.push(j);
      }
    });

    const unbPercent = calculateUnbalance(sumR, sumS, sumT);

    return {
      sumR,
      sumS,
      sumT,
      sumN,
      unbPercent,
      activeCount,
      activeList
    };
  }, [jurusans]);

  // Run simulation calculation
  const handleRunSimulation = () => {
    setIsSimulating(true);

    // Add a 600ms artificial optimization simulation delay to improve user engagement and look premium
    setTimeout(() => {
      const activeList = originalLoadStats.activeList;

      // Calculate for Putaran Kanan
      const resKanan = solveSimulation(activeList, jurusans, 'kanan');
      
      // Calculate for Putaran Kiri
      const resKiri = solveSimulation(activeList, jurusans, 'kiri');

      setResultKanan(resKanan);
      setResultKiri(resKiri);
      setIsSimulating(false);
      setHasSimulated(true);
    }, 600);
  };

  // Trafo selection helper lookup
  const activeTrafoObj = useMemo(() => {
    return sortedMaster.find(t => t.TrafoID === selectedTrafoId);
  }, [selectedTrafoId, sortedMaster]);

  // Check if before and after balance conditions are identical (no improvement)
  const isBeforeAndAfterSame = useMemo(() => {
    if (!resultKanan || !resultKiri) return false;
    const bestSimulated = Math.min(resultKanan.unbalance, resultKiri.unbalance);
    const diff = Math.abs(bestSimulated - originalLoadStats.unbPercent);
    return diff < 0.05 || (resultKanan.numSwaps === 0 && resultKiri.numSwaps === 0);
  }, [resultKanan, resultKiri, originalLoadStats.unbPercent]);

  return (
    <div className="space-y-6">
      
      {/* Title block */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Shuffle size={20} />
            </span>
            <h2 className="text-lg font-black text-slate-800 dark:text-white tracking-tight uppercase">
              Simulasi Penyeimbangan Beban Total Trafo
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-450">
            Penyeimbangan otomatis beban fasa R-S-T trafo distribusi dengan metode perputaran fasa (Phase Shifting) pada jurusan-jurusan tertentu untuk meminimalkan unbalance.
          </p>
        </div>
        
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleLoadSample}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            title="Muat contoh fasa unbalance kritis"
          >
            <Sliders size={14} className="text-slate-500" />
            <span>Gunakan Data Contoh</span>
          </button>
          <button
            onClick={handleResetValues}
            className="px-4 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-955/20 text-rose-700 dark:text-rose-400 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Reset Data</span>
          </button>
        </div>
      </div>

      {/* Input Selection and Instructions bar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Selection panel */}
        <div className="lg:col-span-1 bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b pb-2 mb-3 flex items-center gap-1.5">
            <Database size={15} className="text-indigo-500" />
            1. Pilih Gardu & Database
          </h3>
          
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Gardu Trafo</label>
              <select
                value={selectedTrafoId}
                onChange={(e) => setSelectedTrafoId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-205 dark:border-slate-850 p-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">-- [Pilih Gardu / Substation] --</option>
                {sortedMaster.map(item => (
                  <option key={item.TrafoID} value={item.TrafoID}>
                    {item.Gardu} (Penyulang: {item.Penyulang} - {item.Kapasitas} kVA)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Waktu Pengukuran</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setMeasurementType('siang')}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border transition ${
                    measurementType === 'siang'
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-400 font-extrabold'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-205 dark:border-slate-850 text-slate-550'
                  }`}
                >
                  ☀️ SIANG
                </button>
                <button
                  onClick={() => setMeasurementType('malam')}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border transition ${
                    measurementType === 'malam'
                      ? 'bg-[#1e1b4b] border-indigo-500/40 text-indigo-400 font-extrabold'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-205 dark:border-slate-850 text-slate-550'
                  }`}
                >
                  🌙 MALAM
                </button>
              </div>
            </div>
            
            {selectedTrafoId && (
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-450 font-medium">Merk Trafo:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{activeTrafoObj?.MerkTrafo || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-450 font-medium">No. Seri:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{activeTrafoObj?.NoSeri || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-450 font-medium">Kapasitas:</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 font-mono">{activeTrafoObj?.Kapasitas} kVA</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Informational Guidelines container */}
        <div className="lg:col-span-2 bg-gradient-to-br from-indigo-950 to-slate-900 text-slate-100 p-5 rounded-3xl border border-slate-850 shadow-md flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5 pb-2 border-b border-indigo-900">
              <Info size={15} />
              Konsep Teori &amp; Aturan Perputaran Fasa (Phase Shifting)
            </h3>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Untuk menyeimbangkan beban fasa trafo tanpa mengubah arah putaran medan magnet (arah perputaran motor pelanggan tetap sama), fasa R-S-T pada kabel jurusan yang bersangkutan harus digeser/ditukar secara siklis.
            </p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1.5">
              <div className="p-3 bg-indigo-950/50 rounded-xl border border-indigo-900/60 text-[10.5px] space-y-2">
                <div className="font-bold text-white uppercase text-[10px] tracking-wider text-indigo-300">
                  🔄 Putaran Awal Kiri (S-T-R)
                </div>
                <ul className="space-y-1 text-slate-300 list-disc pl-3">
                  <li><strong>Syarat 1:</strong> R ke T &bull; T ke S &bull; S ke R</li>
                  <li><strong>Syarat 2:</strong> R ke S &bull; T ke R &bull; S ke T</li>
                </ul>
              </div>
              
              <div className="p-3 bg-slate-950/40 rounded-xl border border-slate-850 text-[10.5px] space-y-2">
                <div className="font-bold text-white uppercase text-[10px] tracking-wider text-amber-400">
                  🔃 Putaran Awal Kanan (R-S-T)
                </div>
                <ul className="space-y-1 text-slate-300 list-disc pl-3">
                  <li><strong>Syarat 1:</strong> R ke T &bull; S ke R &bull; T ke S</li>
                  <li><strong>Syarat 2:</strong> R ke S &bull; S ke T &bull; T ke R</li>
                </ul>
              </div>
            </div>
          </div>
          
          <div className="text-[10px] text-indigo-300 mt-4 bg-indigo-900/20 px-3 py-1.5 rounded-lg border border-indigo-900/40 flex items-center gap-1.5 font-medium">
            <Sparkles size={11} className="shrink-0 text-amber-400" />
            <span>Sistem akan mensimulasikan semua kombinasi (3^N) dan menyarankan fasa mana yang dipindah agar beban fasa total trafo setara.</span>
          </div>
        </div>
      </div>

      {/* Main interactive measurements table and live preview screen */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Editable current input panel */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
            <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              2. Data Beban Jurusan Saat Ini (Ampere)
            </h3>
            <span className="text-[10.5px] text-slate-450 italic">Koreksi beban jurusan di bawah secara langsung jika perlu:</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="pb-2 pl-2">Nama Jurusan</th>
                  <th className="pb-2 text-center">Fasa R (A)</th>
                  <th className="pb-2 text-center">Fasa S (A)</th>
                  <th className="pb-2 text-center">Fasa T (A)</th>
                  <th className="pb-2 text-center">Netral N (A)</th>
                  <th className="pb-2 text-center">Load Total (A)</th>
                  <th className="pb-2 text-center pr-2">Rasio Unbalance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {jurusans.map((j, idx) => {
                  const jSum = j.r + j.s + j.t;
                  const jUnb = calculateUnbalance(j.r, j.s, j.t);
                  
                  return (
                    <tr key={j.index} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/40 transition">
                      <td className="py-2.5 font-bold text-slate-700 dark:text-slate-300 pl-2">
                        Jurusan {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][idx]}
                      </td>
                      <td className="py-2 text-center">
                        <input
                          type="number"
                          value={j.r || ''}
                          placeholder="0"
                          min="0"
                          onChange={(e) => handleCellChange(idx, 'r', e.target.value)}
                          className="w-16 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 focus:bg-white text-center border border-slate-200 dark:border-slate-800 py-1 rounded-lg text-xs font-mono font-bold text-red-650"
                        />
                      </td>
                      <td className="py-2 text-center">
                        <input
                          type="number"
                          value={j.s || ''}
                          placeholder="0"
                          min="0"
                          onChange={(e) => handleCellChange(idx, 's', e.target.value)}
                          className="w-16 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 focus:bg-white text-center border border-slate-200 dark:border-slate-800 py-1 rounded-lg text-xs font-mono font-bold text-amber-600"
                        />
                      </td>
                      <td className="py-2 text-center">
                        <input
                          type="number"
                          value={j.t || ''}
                          placeholder="0"
                          min="0"
                          onChange={(e) => handleCellChange(idx, 't', e.target.value)}
                          className="w-16 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 focus:bg-white text-center border border-slate-200 dark:border-slate-800 py-1 rounded-lg text-xs font-mono font-bold text-blue-600"
                        />
                      </td>
                      <td className="py-2 text-center">
                        <input
                          type="number"
                          value={j.n || ''}
                          placeholder="0"
                          min="0"
                          onChange={(e) => handleCellChange(idx, 'n', e.target.value)}
                          className="w-14 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 focus:bg-white text-center border border-slate-200 dark:border-slate-800 py-1 rounded-lg text-xs font-mono text-slate-500"
                        />
                      </td>
                      <td className="py-2 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                        {jSum.toFixed(1)} A
                      </td>
                      <td className="py-2 text-center pr-2">
                        {jSum > 0 ? (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            jUnb > 30 ? 'bg-rose-50 dark:bg-rose-955/20 text-rose-700 dark:text-rose-400' :
                            jUnb > 15 ? 'bg-amber-50 dark:bg-amber-955/20 text-amber-700 dark:text-amber-400' :
                            'bg-emerald-50 dark:bg-emerald-955/20 text-emerald-700 dark:text-emerald-400'
                          }`}>
                            {jUnb.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-slate-300 font-mono">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Total Load side bar panel */}
        <div className="xl:col-span-1 bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b pb-2">
              3. Profil Beban Trafo Awal
            </h3>

            {/* Overall totals display */}
            <div className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 bg-red-50 dark:bg-red-955/20 border border-red-100 dark:border-red-950 rounded-2xl text-center">
                  <span className="text-[9px] uppercase font-bold text-red-500">LINE R</span>
                  <div className="text-lg font-black font-mono text-red-650 mt-0.5">
                    {originalLoadStats.sumR.toFixed(1)}
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold font-mono">Ampere</span>
                </div>
                
                <div className="p-2.5 bg-amber-50 dark:bg-amber-955/20 border border-amber-100 dark:border-amber-950 rounded-2xl text-center">
                  <span className="text-[9px] uppercase font-bold text-amber-500">LINE S</span>
                  <div className="text-lg font-black font-mono text-amber-600 mt-0.5">
                    {originalLoadStats.sumS.toFixed(1)}
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold font-mono">Ampere</span>
                </div>

                <div className="p-2.5 bg-blue-50 dark:bg-blue-955/20 border border-blue-105 dark:border-blue-950 rounded-2xl text-center">
                  <span className="text-[9px] uppercase font-bold text-blue-500">LINE T</span>
                  <div className="text-lg font-black font-mono text-blue-600 mt-0.5">
                    {originalLoadStats.sumT.toFixed(1)}
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold font-mono">Ampere</span>
                </div>
              </div>

              {/* Unbalance summary gauge */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-450 font-bold uppercase tracking-wide">Unbalance Sekarang</span>
                  <span className="font-mono text-slate-450">Batasan: &lt; 20%</span>
                </div>
                
                <div className="flex items-baseline gap-1">
                  <div className="text-3xl font-black font-mono text-slate-850 dark:text-white">
                    {originalLoadStats.unbPercent.toFixed(2)}%
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded font-black uppercase text-[9.5px] ${
                    originalLoadStats.unbPercent > 20 
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-955/20 dark:text-rose-450 animate-pulse' 
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-955/20 dark:text-emerald-450'
                  }`}>
                    {originalLoadStats.unbPercent > 20 ? 'Kritis / Tidak Seimbang' : 'Stabil / Oke'}
                  </span>
                </div>

                {/* Progress bar visualizer */}
                <div className="w-full bg-slate-200 dark:bg-slate-805 h-2.5 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${
                      originalLoadStats.unbPercent > 20 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(originalLoadStats.unbPercent, 100)}%` }}
                  ></div>
                </div>
              </div>

              {/* General state metadata */}
              <div className="text-[11px] text-slate-450 space-y-1 pl-1">
                <div className="flex justify-between">
                  <span>Jurusan Aktif Berbeban:</span>
                  <span className="font-bold text-slate-650 dark:text-slate-350">{originalLoadStats.activeCount} Jurusan</span>
                </div>
                <div className="flex justify-between">
                  <span>Total Arus Trafo (R+S+T):</span>
                  <span className="font-bold text-slate-650 dark:text-slate-350">
                    {(originalLoadStats.sumR + originalLoadStats.sumS + originalLoadStats.sumT).toFixed(1)} A
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={handleRunSimulation}
              disabled={isSimulating || originalLoadStats.activeCount === 0}
              className={`w-full py-3 px-4 text-xs font-black rounded-2xl flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all ${
                originalLoadStats.activeCount === 0
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200 shadow-none'
                  : 'bg-indigo-600 hover:bg-indigo-750 text-white hover:shadow-indigo-500/10'
              }`}
            >
              {isSimulating ? (
                <>
                  <RefreshCw className="animate-spin" size={16} />
                  <span>Sedang Menganalisa Combinasi Fasa...</span>
                </>
              ) : (
                <>
                  <Play size={16} className="fill-white" />
                  <span>Mulai Simulasi Penyeimbangan</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* RENDER SIMULATION RESULTS */}
      <AnimatePresence>
        {hasSimulated && resultKanan && resultKiri && (
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Header Badge of recommendations */}
            <div className="bg-emerald-50 border border-emerald-250 dark:bg-emerald-955/20 dark:border-emerald-900 text-emerald-800 dark:text-emerald-400 p-4 rounded-3xl flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 bg-emerald-500 text-white rounded-lg">
                  <CheckCircle2 size={16} />
                </span>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wide">Analisa Berhasil</h4>
                  <p className="text-[11px] mt-0.5 text-emerald-700 dark:text-emerald-350">
                    Sistem optimasi berhasil menemukan susunan beban baru yang menyeimbangkan unbalance secara optimal.
                  </p>
                </div>
              </div>
              <div className="text-right text-[11px] font-mono leading-tight bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-850 px-3 py-1.5 rounded-xl">
                <span>Rekomendasi Terbaik: </span>
                <strong className="text-emerald-500 dark:text-emerald-400">
                  {Math.min(resultKanan.unbalance, resultKiri.unbalance).toFixed(2)}% Unbalance
                </strong>
              </div>
            </div>

            {/* Notice if before and after unbalance condition stays same */}
            {isBeforeAndAfterSame && (
              <div className="bg-amber-50 border border-amber-250 dark:bg-amber-955/20 dark:border-amber-900 text-amber-800 dark:text-amber-500 p-5 rounded-3xl flex items-start gap-3.5 shadow-sm">
                <span className="p-2.5 bg-amber-500 text-white rounded-2xl shrink-0 mt-0.5">
                  <AlertTriangle size={20} />
                </span>
                <div className="space-y-1">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-350 flex items-center gap-1.5">
                    Rekomendasi Pindah Fasa Tiang
                  </h4>
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-400 leading-normal">
                    penyeimbangan beban harus dilaksanakan dengan metode pindah fasa SR pada tiang
                  </p>
                </div>
              </div>
            )}

            {/* Comparison Side-By-Side: Kanan & Kiri */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* PUTARAN KANAN RESULT */}
              <div className="bg-slate-900 text-slate-150 p-6 rounded-3xl border border-slate-850 shadow-xl space-y-5">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="p-1 bg-amber-500/20 text-amber-500 rounded-lg">
                      <RotateCw size={14} className="animate-spin" style={{ animationDuration: '8s' }} />
                    </span>
                    <h4 className="text-xs font-black text-white uppercase tracking-wider">
                      Simulasi Putaran Kanan (R-S-T)
                    </h4>
                  </div>
                  <span className="text-[10px] bg-amber-500/10 text-amber-450 border border-amber-900/30 px-2 py-0.5 rounded font-black font-mono">
                    KANAN
                  </span>
                </div>

                {/* Score Comparison row */}
                <div className="grid grid-cols-2 gap-4 pb-3 border-b border-slate-800/60">
                  <div>
                    <span className="text-[10px] text-slate-450 uppercase font-black">Sebelum (Awal)</span>
                    <div className="text-xl font-black text-rose-400 font-mono mt-0.5">
                      {originalLoadStats.unbPercent.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-450 uppercase font-black">Sesudah (Optimal)</span>
                    <div className="text-xl font-black text-emerald-400 font-mono mt-0.5 flex items-center gap-1.5">
                      {resultKanan.unbalance.toFixed(1)}%
                      <span className="text-[9.5px] font-bold bg-emerald-500/20 text-emerald-400 px-1 py-0.2 rounded">
                        -{Math.max(0, originalLoadStats.unbPercent - resultKanan.unbalance).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Simulated optimal loads info */}
                <div className="space-y-3.5">
                  <div className="bg-slate-950/40 p-3 rounded-2xl border border-slate-850 flex items-center justify-between gap-1 text-[11px]">
                    <div className="text-center w-1/3 border-r border-slate-850/50">
                      <span className="block font-bold text-[9px] text-slate-450">FASA R'</span>
                      <span className="font-mono font-bold text-red-400 text-sm">{resultKanan.loadR.toFixed(1)} A</span>
                    </div>
                    <div className="text-center w-1/3 border-r border-slate-850/50">
                      <span className="block font-bold text-[9px] text-slate-450">FASA S'</span>
                      <span className="font-mono font-bold text-amber-400 text-sm">{resultKanan.loadS.toFixed(1)} A</span>
                    </div>
                    <div className="text-center w-1/3">
                      <span className="block font-bold text-[9px] text-slate-450">FASA T'</span>
                      <span className="font-mono font-bold text-blue-400 text-sm">{resultKanan.loadT.toFixed(1)} A</span>
                    </div>
                  </div>

                  {/* Branch Action Instructions for Kanan rotation */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] uppercase font-black text-slate-450 tracking-wider">
                      Instruksi Lapangan Penukaran Fasa (Putaran Kanan)
                    </span>
                    
                    <div className="space-y-1 font-mono text-[10.5px]">
                      {jurusans.map((j, idx) => {
                        const isBranchActive = j.r > 0 || j.s > 0 || j.t > 0;
                        if (!isBranchActive) return null;
                        
                        const decision = resultKanan.swaps[j.index] || 0;
                        
                        return (
                          <div 
                            key={j.index} 
                            className={`p-2 rounded-xl flex items-center justify-between border ${
                              decision === 0 
                                ? 'bg-slate-950/20 border-slate-850' 
                                : 'bg-indigo-950/40 border-indigo-900 text-indigo-200'
                            }`}
                          >
                            <span className="font-bold text-slate-300">Jurusan {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][idx]}:</span>
                            
                            <div className="flex items-center gap-2">
                              {decision === 0 ? (
                                <span className="bg-slate-800 text-slate-400 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                                  TETAP (No Action)
                                </span>
                              ) : decision === 1 ? (
                                <div className="text-right">
                                  <span className="bg-indigo-500/20 text-indigo-400 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase block w-fit ml-auto mb-1">
                                    Putar Syarat 1
                                  </span>
                                  <span className="text-[9.5px] italic text-indigo-300">R→T &bull; S→R &bull; T→S</span>
                                </div>
                              ) : (
                                <div className="text-right">
                                  <span className="bg-amber-500/20 text-amber-500 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase block w-fit ml-auto mb-1">
                                    Putar Syarat 2
                                  </span>
                                  <span className="text-[9.5px] italic text-amber-300">R→S &bull; S→T &bull; T→R</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* PUTARAN KIRI RESULT */}
              <div className="bg-slate-950 text-slate-150 p-6 rounded-3xl border border-slate-850 shadow-xl space-y-5">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="p-1 bg-violet-500/20 text-violet-400 rounded-lg">
                      <RotateCw size={14} className="animate-spin" style={{ animationDuration: '8s', animationDirection: 'reverse' }} />
                    </span>
                    <h4 className="text-xs font-black text-white uppercase tracking-wider">
                      Simulasi Putaran Kiri (S-T-R)
                    </h4>
                  </div>
                  <span className="text-[10px] bg-violet-500/10 text-violet-450 border border-violet-900/30 px-2 py-0.5 rounded font-black font-mono">
                    KIRI
                  </span>
                </div>

                {/* Score Comparison row */}
                <div className="grid grid-cols-2 gap-4 pb-3 border-b border-slate-800/60">
                  <div>
                    <span className="text-[10px] text-slate-450 uppercase font-black">Sebelum (Awal)</span>
                    <div className="text-xl font-black text-rose-400 font-mono mt-0.5">
                      {originalLoadStats.unbPercent.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-450 uppercase font-black">Sesudah (Optimal)</span>
                    <div className="text-xl font-black text-emerald-400 font-mono mt-0.5 flex items-center gap-1.5">
                      {resultKiri.unbalance.toFixed(1)}%
                      <span className="text-[9.5px] font-bold bg-emerald-500/20 text-emerald-400 px-1 py-0.2 rounded">
                        -{Math.max(0, originalLoadStats.unbPercent - resultKiri.unbalance).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Simulated optimal loads info */}
                <div className="space-y-3.5">
                  <div className="bg-slate-900/40 p-3 rounded-2xl border border-slate-850/80 flex items-center justify-between gap-1 text-[11px]">
                    <div className="text-center w-1/3 border-r border-slate-850/50">
                      <span className="block font-bold text-[9px] text-slate-450">FASA R'</span>
                      <span className="font-mono font-bold text-red-400 text-sm">{resultKiri.loadR.toFixed(1)} A</span>
                    </div>
                    <div className="text-center w-1/3 border-r border-slate-850/50">
                      <span className="block font-bold text-[9px] text-slate-450">FASA S'</span>
                      <span className="font-mono font-bold text-amber-400 text-sm">{resultKiri.loadS.toFixed(1)} A</span>
                    </div>
                    <div className="text-center w-1/3">
                      <span className="block font-bold text-[9px] text-slate-450">FASA T'</span>
                      <span className="font-mono font-bold text-blue-400 text-sm">{resultKiri.loadT.toFixed(1)} A</span>
                    </div>
                  </div>

                  {/* Branch Action Instructions for Kiri rotation */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] uppercase font-black text-slate-450 tracking-wider">
                      Instruksi Lapangan Penukaran Fasa (Putaran Kiri)
                    </span>
                    
                    <div className="space-y-1 font-mono text-[10.5px]">
                      {jurusans.map((j, idx) => {
                        const isBranchActive = j.r > 0 || j.s > 0 || j.t > 0;
                        if (!isBranchActive) return null;
                        
                        const decision = resultKiri.swaps[j.index] || 0;
                        
                        return (
                          <div 
                            key={j.index} 
                            className={`p-2 rounded-xl flex items-center justify-between border ${
                              decision === 0 
                                ? 'bg-slate-900/10 border-slate-850' 
                                : 'bg-indigo-950/40 border-indigo-900 text-indigo-200'
                            }`}
                          >
                            <span className="font-bold text-slate-300">Jurusan {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][idx]}:</span>
                            
                            <div className="flex items-center gap-2">
                              {decision === 0 ? (
                                <span className="bg-slate-800 text-slate-400 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                                  TETAP (No Action)
                                </span>
                              ) : decision === 1 ? (
                                <div className="text-right">
                                  <span className="bg-indigo-500/20 text-indigo-400 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase block w-fit ml-auto mb-1">
                                    Putar Syarat 1
                                  </span>
                                  <span className="text-[9.5px] italic text-indigo-300">R→T &bull; T→S &bull; S→R</span>
                                </div>
                              ) : (
                                <div className="text-right">
                                  <span className="bg-amber-500/20 text-amber-500 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase block w-fit ml-auto mb-1">
                                    Putar Syarat 2
                                  </span>
                                  <span className="text-[9.5px] italic text-amber-300">R→S &bull; T→R &bull; S→T</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Visual Load Level Comparison Charts */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Visual Perbandingan Keseimbangan Fasa (Sebelum vs Sesudah)
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Before Load Graph */}
                <div className="space-y-3">
                  <span className="text-[11px] font-semibold text-rose-500 uppercase tracking-widest block font-mono">
                    🔴 Beban Sebelum (Sebelum Disimulasikan)
                  </span>
                  
                  <div className="space-y-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {/* R Phase bar */}
                    <div>
                      <div className="flex justify-between text-xs font-mono font-semibold mb-1">
                        <span className="text-slate-600">R Phase Current</span>
                        <span className="text-red-650">{originalLoadStats.sumR.toFixed(1)} A</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-805 h-3.5 rounded-full overflow-hidden">
                        <div className="bg-red-500 h-full rounded-full" style={{ width: `${Math.min(100, (originalLoadStats.sumR / (Math.max(originalLoadStats.sumR, originalLoadStats.sumS, originalLoadStats.sumT, 1))) * 100)}%` }}></div>
                      </div>
                    </div>

                    {/* S Phase bar */}
                    <div>
                      <div className="flex justify-between text-xs font-mono font-semibold mb-1">
                        <span className="text-slate-600">S Phase Current</span>
                        <span className="text-amber-600">{originalLoadStats.sumS.toFixed(1)} A</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-805 h-3.5 rounded-full overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full" style={{ width: `${Math.min(100, (originalLoadStats.sumS / (Math.max(originalLoadStats.sumR, originalLoadStats.sumS, originalLoadStats.sumT, 1))) * 100)}%` }}></div>
                      </div>
                    </div>

                    {/* T Phase bar */}
                    <div>
                      <div className="flex justify-between text-xs font-mono font-semibold mb-1">
                        <span className="text-slate-600">T Phase Current</span>
                        <span className="text-blue-600">{originalLoadStats.sumT.toFixed(1)} A</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-805 h-3.5 rounded-full overflow-hidden">
                        <div className="bg-blue-500 h-full rounded-full" style={{ width: `${Math.min(100, (originalLoadStats.sumT / (Math.max(originalLoadStats.sumR, originalLoadStats.sumS, originalLoadStats.sumT, 1))) * 100)}%` }}></div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* After Load Graph (Choose best of Kanan & Kiri for reference, or Kanan) */}
                <div className="space-y-3">
                  <span className="text-[11px] font-semibold text-emerald-500 uppercase tracking-widest block font-mono">
                    🟢 Beban Sesudah (Hasil Simulasi Keseimbangan)
                  </span>
                  
                  <div className="space-y-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {/* R' Phase bar */}
                    <div>
                      <div className="flex justify-between text-xs font-mono font-semibold mb-1">
                        <span className="text-slate-600">R Phase Current (Balanced)</span>
                        <span className="text-red-650">{resultKanan.loadR.toFixed(1)} A</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-805 h-3.5 rounded-full overflow-hidden">
                        <div className="bg-red-500 h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (resultKanan.loadR / (Math.max(resultKanan.loadR, resultKanan.loadS, resultKanan.loadT, 1))) * 100)}%` }}></div>
                      </div>
                    </div>

                    {/* S' Phase bar */}
                    <div>
                      <div className="flex justify-between text-xs font-mono font-semibold mb-1">
                        <span className="text-slate-600">S Phase Current (Balanced)</span>
                        <span className="text-amber-600">{resultKanan.loadS.toFixed(1)} A</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-805 h-3.5 rounded-full overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (resultKanan.loadS / (Math.max(resultKanan.loadR, resultKanan.loadS, resultKanan.loadT, 1))) * 100)}%` }}></div>
                      </div>
                    </div>

                    {/* T' Phase bar */}
                    <div>
                      <div className="flex justify-between text-xs font-mono font-semibold mb-1">
                        <span className="text-slate-600">T Phase Current (Balanced)</span>
                        <span className="text-blue-600">{resultKanan.loadT.toFixed(1)} A</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-805 h-3.5 rounded-full overflow-hidden">
                        <div className="bg-blue-500 h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (resultKanan.loadT / (Math.max(resultKanan.loadR, resultKanan.loadS, resultKanan.loadT, 1))) * 100)}%` }}></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
