import React, { useState, useEffect, useTransition } from 'react';
import { DatabaseState, MasterTrafo } from './types';
import { parseTSVData } from './utils/parser';
import { RAW_SEED_DATA } from './utils/rawSeedData';
import userAvatar from './assets/images/user_avatar_1780243798737.png';
import { initAuth } from './utils/firebaseAuth';
import { pullDataFromSheets, pushDataToSheets } from './utils/googleSheets';
import { loadGangguanFromLocalStorage } from './data/rekapGangguan';

// Subcomponents import
import Dashboard from './components/Dashboard';
import DatabaseTrafo from './components/DatabaseTrafo';
import InputPengukuran from './components/InputPengukuran';
import AnalisaTrafo from './components/AnalisaTrafo';
import LaporanCetak from './components/LaporanCetak';
import SheetsSync from './components/SheetsSync';
import RekapGangguan from './components/RekapGangguan';
import SimulasiBebanTotal from './components/SimulasiBebanTotal';
import Login from './components/Login';
import { motion } from 'motion/react';

// Icons import
import { LayoutDashboard, Database, ClipboardSignature, Calculator, FileCheck, Shield, Users, User, Bolt, Menu, X, LogOut, Sun, Moon, Cloud, AlertTriangle, Shuffle } from 'lucide-react';

const LOCAL_STORAGE_KEY = 'si_beta_datastore_v2';

export default function App() {
  // Theme State with System Preference detection
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const cached = localStorage.getItem('si_beta_theme');
    if (cached === 'light' || cached === 'dark') {
      return cached;
    }
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return systemPrefersDark ? 'dark' : 'light';
  });

  // Sync theme with HTML DOM element classes
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('si_beta_theme', theme);
  }, [theme]);

  // Global Database State
  const [dbState, setDbState] = useState<DatabaseState>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (!parsed.gangguan) {
          parsed.gangguan = loadGangguanFromLocalStorage();
        }
        return parsed;
      }
    } catch (e) {
      console.error('Failed to parse cached datastore', e);
    }

    // Ingest RAW SEED DATA from prompt on first load
    return parseTSVData(RAW_SEED_DATA);
  });

  // Save changes to localStorage automatically
  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(dbState));
  }, [dbState]);

  // Current active main tab selection
  const [activeTab, setActiveTab] = useState<string>('dashboard');

  // Mobile sidebar toggle state
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Load spreadsheet id for ui display
  const [spreadsheetId, setSpreadsheetId] = useState(() => {
    const cached = localStorage.getItem('si_beta_spreadsheet_id');
    if (!cached || cached === '1o64LapgSx0y3_Y7L6fRlgbvjd3i6MH_HYjmDwKsiM90') {
      localStorage.setItem('si_beta_spreadsheet_id', '12z2n0tx3hRut49g-WhtAktgs72gG7J16zqGPHBsRc28');
      return '12z2n0tx3hRut49g-WhtAktgs72gG7J16zqGPHBsRc28';
    }
    return cached;
  });

  // Re-read when activeTab changes
  useEffect(() => {
    if (activeTab !== 'sheets') {
      const cached = localStorage.getItem('si_beta_spreadsheet_id');
      if (!cached || cached === '1o64LapgSx0y3_Y7L6fRlgbvjd3i6MH_HYjmDwKsiM90') {
        localStorage.setItem('si_beta_spreadsheet_id', '12z2n0tx3hRut49g-WhtAktgs72gG7J16zqGPHBsRc28');
        setSpreadsheetId('12z2n0tx3hRut49g-WhtAktgs72gG7J16zqGPHBsRc28');
      } else {
        setSpreadsheetId(cached);
      }
    }
  }, [activeTab]);

  // Auth state
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    return localStorage.getItem('si_beta_is_logged_in') === 'true';
  });

  // Role Access control state
  const [userRole, setUserRole] = useState<'admin' | 'petugas'>(() => {
    const cachedRole = localStorage.getItem('si_beta_user_role');
    return (cachedRole === 'admin' || cachedRole === 'petugas') ? cachedRole : 'admin';
  });

  // Handle Login session
  const handleLogin = (role: 'admin' | 'petugas') => {
    setUserRole(role);
    setIsLoggedIn(true);
    localStorage.setItem('si_beta_is_logged_in', 'true');
    localStorage.setItem('si_beta_user_role', role);
  };

  // Handle Logout session
  const handleLogout = () => {
    setIsLoggedIn(false);
    localStorage.setItem('si_beta_is_logged_in', 'false');
    localStorage.removeItem('si_beta_user_role');
  };

  // Google Sheets Auto-Sync Engine state
  const [googleUser, setGoogleUser] = useState<any>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error' | 'expired'>('idle');
  const [hasPulledOnMount, setHasPulledOnMount] = useState(false);
  const [initialPullCompleted, setInitialPullCompleted] = useState(false);
  const [hasLocalChanges, setHasLocalChanges] = useState(false);

  // Monitor Google Authentication for sheets sync
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
        setSyncState('synced');
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
        if (localStorage.getItem('si_beta_sheets_oauth_active') === 'true') {
          setSyncState('expired');
        } else {
          setSyncState('idle');
        }
      }
    );
    return () => unsubscribe();
  }, []);

  // Background Bidirectional Pull & Merge on mount
  useEffect(() => {
    if (googleToken && !hasPulledOnMount) {
      setHasPulledOnMount(true);
      setSyncState('syncing');
      pullDataFromSheets(googleToken, spreadsheetId, dbState)
        .then((updated) => {
          setDbState(updated);
          setSyncState('synced');
          setInitialPullCompleted(true); // Mark pull done so subsequent pushes can start
          setHasLocalChanges(false); // Reset session dirty flag as we are fully synchronized now with cloud
          localStorage.setItem('si_beta_last_sheets_sync_time', new Date().toLocaleString('id-ID', { hour12: false }));
        })
        .catch((err) => {
          console.error('Initial auto-pull failed:', err);
          setSyncState('error');
        });
    }
  }, [googleToken, hasPulledOnMount, spreadsheetId]);

  // Background auto-push when local dbState modifies
  useEffect(() => {
    // CRITICAL SECURITY RULE: Do NOT auto-push until googleToken is available,
    // the initial pull/merge has completed, AND there are active local user modifications (hasLocalChanges).
    // This absolutely prevents race conditions and overwriting newer Google Sheets records on mount.
    if (!googleToken || !initialPullCompleted || !hasLocalChanges) return;

    // Debounce Google Sheets writes to prevent API quota issues and rate-limit spam
    const timer = setTimeout(() => {
      setSyncState('syncing');
      pushDataToSheets(googleToken, spreadsheetId, dbState)
        .then(() => {
          setSyncState('synced');
          setHasLocalChanges(false); // Clear session dirty flag after successful push
          localStorage.setItem('si_beta_last_sheets_sync_time', new Date().toLocaleString('id-ID', { hour12: false }));
        })
        .catch((err) => {
          console.error('Auto-push synchronization failed:', err);
          setSyncState('error');
        });
    }, 2000);

    return () => clearTimeout(timer);
  }, [dbState, googleToken, initialPullCompleted, hasLocalChanges, spreadsheetId]);

  // Selected trafo pointer state to share with measurement-input tab
  const [selectedTrafoForMeasurement, setSelectedTrafoForMeasurement] = useState<MasterTrafo | null>(null);
  const [measurementInitialType, setMeasurementInitialType] = useState<'siang' | 'malam'>('siang');

  // Real-time device clock state
  const [deviceTime, setDeviceTime] = useState<Date>(new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setDeviceTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatDeviceTime = (date: Date) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = date.getDate();
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${day} ${month} ${year} - ${hours}:${minutes}:${seconds}`;
  };

  // Unified State Modifier callback (provides type safety and atomic updates)
  const handleUpdateDbState = (updateFn: (prev: DatabaseState) => DatabaseState, markDirty = true) => {
    setDbState((prev) => {
      const next = updateFn(prev);
      return next;
    });
    if (markDirty) {
      setHasLocalChanges(true); // Tag session as modified by local user edits
    }
  };

  // Helper trigger to select a trafo and route the user to measurement input immediately
  const handleRouteToMeasurement = (t: MasterTrafo, type: 'siang' | 'malam') => {
    setSelectedTrafoForMeasurement(t);
    setMeasurementInitialType(type);
    setActiveTab('pengukuran');
  };

  // Helper trigger to route to reports tab (or filter reports by clicked trafo)
  const handleRouteToReport = (t: MasterTrafo) => {
    setActiveTab('laporan');
  };

  const getTabTitle = () => {
    switch (activeTab) {
      case 'dashboard': return 'Dashboard Ringkasan';
      case 'database': return 'Database Trafo';
      case 'pengukuran': return 'Sistem Pengukuran';
      case 'analisa': return 'Analisa Beban Trafo';
      case 'laporan': return 'Laporan Teknis';
      case 'gangguan': return 'Rekap Gangguan Trafo';
      case 'simulasi': return 'Simulasi Penyeimbangan Beban';
      case 'sheets': return 'Google Sheets Database';
      default: return 'Si-BETA';
    }
  };

  if (!isLoggedIn) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans antialiased text-slate-800">
      
      {/* MOBILE BAR */}
      <div className="flex md:hidden h-16 bg-[#0F172A] text-white items-center justify-between px-4 sticky top-0 z-50 shrink-0 border-b border-slate-850">
        <div className="flex items-center gap-2.5">
          <motion.img
            src="https://i.ibb.co.com/7tL6KJv0/Chat-GPT-Image-May-31-2026-03-08-08-AM-removebg-preview.png"
            alt="Si-BETA Logo"
            referrerPolicy="no-referrer"
            className="w-10 h-10 object-contain drop-shadow-[0_2px_8px_rgba(59,130,246,0.2)]"
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          />
          <div>
            <h1 className="text-white font-bold leading-none text-base tracking-tight">Si-BETA</h1>
            <p className="text-slate-400 text-[6px] uppercase tracking-widest mt-0.5">Sistem Analisa Beban Trafo</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Theme Toggle Button for Mobile screen */}
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-amber-400 transition-all cursor-pointer flex items-center justify-center"
            title="Ubah Mode Layar"
          >
            {theme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
          </button>
          
          <button 
            onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            className="p-1.5 text-slate-300 hover:text-white transition-colors"
          >
            {isMobileSidebarOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* MOBILE SIDEBAR PANEL (Drawer overlay) */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 bg-[#0F172A]/90 backdrop-blur-xs z-40 md:hidden" onClick={() => setIsMobileSidebarOpen(false)}>
          <div 
            className="w-72 bg-[#0F172A] h-full flex flex-col p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <motion.img
                  src="https://i.ibb.co.com/7tL6KJv0/Chat-GPT-Image-May-31-2026-03-08-08-AM-removebg-preview.png"
                  alt="Si-BETA Logo"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 object-contain drop-shadow-[0_4px_10px_rgba(59,130,246,0.25)]"
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                />
                <div>
                  <h1 className="text-white font-bold leading-none text-md">Si-BETA</h1>
                  <p className="text-slate-400 text-[7.5px] uppercase tracking-widest mt-0.5">Sistem Analisa Beban Trafo</p>
                </div>
              </div>
              <button onClick={() => setIsMobileSidebarOpen(false)} className="text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <nav className="flex-1 space-y-1">
              {[
                { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
                { id: 'database', label: 'Database Trafo', icon: Database },
                { id: 'pengukuran', label: 'Pengukuran', icon: ClipboardSignature },
                { id: 'analisa', label: 'Analisa Beban', icon: Calculator },
                { id: 'laporan', label: 'Laporan Teknis', icon: FileCheck },
                { id: 'gangguan', label: 'Rekap Gangguan Trafo', icon: AlertTriangle },
                { id: 'simulasi', label: 'Simulasi Penyeimbangan Beban', icon: Shuffle },
                { id: 'sheets', label: 'Google Sheets', icon: Cloud },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer text-left ${
                      isActive 
                        ? 'bg-blue-600/10 text-blue-400 border-r-4 border-blue-500 font-semibold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 bg-slate-800/40 rounded-xl space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-500/30 flex items-center justify-center bg-slate-850 shrink-0">
                  <img 
                    src={userAvatar} 
                    alt="Admin Teknik Avatar" 
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <p className="text-xs text-white font-semibold truncate leading-tight">
                    {userRole === 'admin' ? 'Teknik (Admin)' : 'Inspeksi (Petugas)'}
                  </p>
                  <p className="text-[10px] text-slate-450 mt-0.5">ULP Bogor Kota</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-red-650/15 hover:bg-red-655 text-red-400 rounded-xl text-xs font-bold transition-all border border-red-500/15 cursor-pointer ml-0"
              >
                <LogOut size={13} />
                <span>Log Out (Keluar)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex w-64 bg-[#0F172A] flex-col shrink-0 sticky top-0 h-screen text-slate-300">
        <div className="p-6 flex items-center gap-3.5 border-b border-slate-850">
          <motion.img
            src="https://i.ibb.co.com/7tL6KJv0/Chat-GPT-Image-May-31-2026-03-08-08-AM-removebg-preview.png"
            alt="Si-BETA Logo"
            referrerPolicy="no-referrer"
            className="w-13 h-13 object-contain drop-shadow-[0_8px_16px_rgba(59,130,246,0.3)]"
            animate={{
              y: [0, -4, 0],
              scale: [1, 1.04, 1]
            }}
            transition={{
              y: { duration: 4, repeat: Infinity, ease: "easeInOut" },
              scale: { duration: 4, repeat: Infinity, ease: "easeInOut" }
            }}
          />
          <div>
            <h1 className="text-white font-bold leading-none text-lg tracking-tight">Si-BETA</h1>
            <p className="text-slate-400 text-[7.5px] uppercase tracking-widest mt-1">Sistem Analisa Beban Trafo</p>
          </div>
        </div>

        <nav className="flex-1 px-4 mt-6 space-y-1">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'database', label: 'Database Trafo', icon: Database },
            { id: 'pengukuran', label: 'Pengukuran', icon: ClipboardSignature },
            { id: 'analisa', label: 'Analisa Beban', icon: Calculator },
            { id: 'laporan', label: 'Laporan Teknis', icon: FileCheck },
            { id: 'gangguan', label: 'Rekap Gangguan Trafo', icon: AlertTriangle },
            { id: 'simulasi', label: 'Simulasi Penyeimbangan Beban', icon: Shuffle },
            { id: 'sheets', label: 'Google Sheets', icon: Cloud },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 font-medium text-sm transition-colors rounded-lg cursor-pointer text-left ${
                  isActive 
                    ? 'bg-blue-600/10 text-blue-400 border-r-4 border-blue-500 font-semibold rounded-r-none' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Sidebar Bottom Active Info Panel & Switcher */}
        <div className="mt-auto p-4 bg-slate-950 border-t border-slate-900">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8.5 h-8.5 rounded-full overflow-hidden border border-amber-500/30 flex items-center justify-center bg-slate-900 shrink-0">
              <img 
                src={userAvatar} 
                alt="Admin Teknik Avatar" 
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs text-white font-semibold truncate leading-tight">
                {userRole === 'admin' ? 'Teknik (Admin)' : 'Inspeksi (Petugas)'}
              </p>
              <p className="text-[10px] text-slate-450 mt-0.5 font-medium">ULP Bogor Kota</p>
            </div>
          </div>
          
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-red-650/15 hover:bg-red-600 hover:text-white text-red-400 rounded-xl text-xs font-bold transition-all border border-red-500/15 cursor-pointer"
          >
            <LogOut size={13} />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        
        {/* DESKTOP/MOBILE COMPATIBLE HEADER */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 md:px-8 shrink-0 sticky top-0 z-20 shadow-xs">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-slate-800">{getTabTitle()}</h2>
            <span className="px-2 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded uppercase tracking-wider">
              System Online
            </span>
          </div>

          <div className="flex items-center gap-6">
            {/* Smooth Theme Switcher */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="flex items-center justify-center p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-all cursor-pointer relative overflow-hidden shadow-xs"
              title={theme === 'dark' ? 'Ganti ke Mode Siang' : 'Ganti ke Mode Malam'}
            >
              <motion.div
                initial={false}
                animate={{ rotate: theme === 'dark' ? 180 : 0 }}
                transition={{ duration: 0.5, ease: "easeInOut" }}
                className="flex items-center"
              >
                {theme === 'dark' ? (
                  <Sun size={18} className="text-amber-500" />
                ) : (
                  <Moon size={18} className="text-indigo-600" />
                )}
              </motion.div>
            </button>

            {/* Interactive Dynamic Auto-Sync Badge */}
            <button
              onClick={() => setActiveTab('sheets')}
              className={`hidden lg:flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer shadow-xs border ${
                syncState === 'syncing' 
                  ? 'bg-amber-50 border-amber-200 text-amber-700 animate-pulse'
                  : syncState === 'synced'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : syncState === 'expired'
                  ? 'bg-rose-50 border-rose-200 text-rose-700 animate-pulse'
                  : syncState === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
              title={
                syncState === 'syncing'
                  ? 'Sedang mensinkronisasikan perubahan data ke Google Sheets...'
                  : syncState === 'synced'
                  ? `Sinkronisasi Otomatis Google Sheets Aktif. ID: ${spreadsheetId}`
                  : syncState === 'expired'
                  ? 'Sesi Google Sheets kedaluwarsa. Klik di sini untuk Masuk kembali.'
                  : syncState === 'error'
                  ? 'Koneksi Spreadsheet Gagal. Klik untuk memeriksa pengaturan.'
                  : 'Google Sheets sync belum diaktifkan. Klik untuk mensinkronisasi.'
              }
            >
              {syncState === 'syncing' && (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0" />
                  <span>🔄 Sinkronisasi...</span>
                </>
              )}
              {syncState === 'synced' && (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                  <span>🟢 Cloud Sinkron (Auto)</span>
                </>
              )}
              {syncState === 'expired' && (
                <>
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span>⚠️ Sesi Expired (Ketuk)</span>
                </>
              )}
              {syncState === 'error' && (
                <>
                  <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                  <span>❌ Gangguan Sync (Ketuk)</span>
                </>
              )}
              {syncState === 'idle' && (
                <>
                  <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                  <span>⚪ Google Sync Nonaktif</span>
                </>
              )}
            </button>

            <div className="text-right">
              <p className="text-[9px] text-slate-400 uppercase font-bold tracking-wider leading-none">Waktu Device</p>
              <p className="text-xs font-mono text-slate-700 mt-1 font-bold">{formatDeviceTime(deviceTime)}</p>
            </div>
          </div>
        </header>

        {/* CONTENT VIEW ENVELOPE */}
        <div className="p-6 md:p-8 flex-1 space-y-6">
          {activeTab === 'dashboard' && (
            <Dashboard 
              master={dbState.master} 
              siang={dbState.siang} 
              malam={dbState.malam} 
              analisa={dbState.analisa} 
            />
          )}

          {activeTab === 'database' && (
            <DatabaseTrafo
              master={dbState.master}
              logs={dbState.logs}
              userRole={userRole}
              onUpdateDbState={handleUpdateDbState}
              onSelectTrafoForMeasurement={handleRouteToMeasurement}
              onSelectTrafoForReport={handleRouteToReport}
            />
          )}

          {activeTab === 'pengukuran' && (
            <InputPengukuran
              trafo={selectedTrafoForMeasurement}
              masterList={dbState.master}
              existingState={dbState}
              initialType={measurementInitialType}
              onUpdateDbState={handleUpdateDbState}
              onGoToTab={setActiveTab}
              onClearSelectedTrafo={() => {
                setSelectedTrafoForMeasurement(null);
                setActiveTab('database');
              }}
            />
          )}

          {activeTab === 'analisa' && (
            <AnalisaTrafo
              master={dbState.master}
              existingState={dbState}
              onGoToTab={setActiveTab}
              onSelectTrafoForMeasurement={handleRouteToMeasurement}
            />
          )}

          {activeTab === 'laporan' && (
            <LaporanCetak
              master={dbState.master}
              existingState={dbState}
            />
          )}

          {activeTab === 'gangguan' && (
            <RekapGangguan
              gangguanList={dbState.gangguan}
              onUpdateGangguan={(newList) => {
                handleUpdateDbState(prev => ({
                  ...prev,
                  gangguan: newList
                }));
              }}
            />
          )}

          {activeTab === 'simulasi' && (
            <SimulasiBebanTotal
              master={dbState.master}
              siang={dbState.siang}
              malam={dbState.malam}
            />
          )}

          {activeTab === 'sheets' && (
            <SheetsSync
              dbState={dbState}
              onUpdateDbState={handleUpdateDbState}
            />
          )}
        </div>

        {/* SUBTLE FOOTER */}
        <footer className="bg-white border-t border-slate-200 py-4 px-6 md:px-8 print:hidden text-[11px] text-slate-400 flex flex-col md:flex-row items-center justify-between gap-2 mt-auto">
          <div className="flex items-center space-x-2 font-medium">
            <span>Si-BETA (Sistem Analisa Beban Trafo) &copy; 2026</span>
            <span>&bull;</span>
            <span className="text-slate-500 font-bold uppercase">Powered by Teknik Bogor Kota</span>
          </div>
          <div>
            Aktif Peran: <span className="font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded capitalize">{userRole}</span>
          </div>
        </footer>

      </main>

    </div>
  );
}
