import React, { useState, useEffect } from 'react';
import { DatabaseState } from '../types';
import { initAuth, googleSignIn, logoutGoogleSheets, getAccessToken } from '../utils/firebaseAuth';
import { pullDataFromSheets, pushDataToSheets, getSpreadsheetMetaData } from '../utils/googleSheets';
import { RefreshCw, Cloud, CloudDownload, CloudUpload, CheckCircle, AlertTriangle, Loader2, LogOut } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';

interface SheetsSyncProps {
  dbState: DatabaseState;
  onUpdateDbState: (updateFn: (prev: DatabaseState) => DatabaseState, markDirty?: boolean) => void;
}



export default function SheetsSync({ dbState, onUpdateDbState }: SheetsSyncProps) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'pulling' | 'pushing' | 'success' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(() => {
    return localStorage.getItem('si_beta_last_sheets_sync_time');
  });
  const [spreadsheetId, setSpreadsheetId] = useState(() => {
    const cached = localStorage.getItem('si_beta_spreadsheet_id');
    if (!cached || cached === '1o64LapgSx0y3_Y7L6fRlgbvjd3i6MH_HYjmDwKsiM90') {
      localStorage.setItem('si_beta_spreadsheet_id', '12z2n0tx3hRut49g-WhtAktgs72gG7J16zqGPHBsRc28');
      return '12z2n0tx3hRut49g-WhtAktgs72gG7J16zqGPHBsRc28';
    }
    return cached;
  });
  const [isEditingId, setIsEditingId] = useState(false);
  const [tempId, setTempId] = useState('');

  // Track auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, accessToken) => {
        setUser(currentUser);
        setToken(accessToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Handle SignIn popup
  const handleLogin = async () => {
    setIsLoggingIn(true);
    setStatusMessage('');
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error('Sign in failed:', err);
      setStatusMessage('Gagal masuk log: ' + (err.message || 'Izin Google ditolak atau ditutup.'));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutGoogleSheets();
      setUser(null);
      setToken(null);
      setNeedsAuth(true);
      setStatusMessage('Berhasil keluar dari sesi Google.');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  // Pull data from spreadsheet
  const handlePullData = async () => {
    const activeToken = token || (await getAccessToken());
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }

    setSyncStatus('pulling');
    setStatusMessage('Menghubungkan ke Google Sheets dan membaca baris data...');
    
    try {
      const updatedState = await pullDataFromSheets(activeToken, spreadsheetId, dbState);
      
      // Update global application database state (do not mark dirty to avoid immediate auto-pushing of identical data)
      onUpdateDbState(() => updatedState, false);

      const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
      setLastSyncTime(nowStr);
      localStorage.setItem('si_beta_last_sheets_sync_time', nowStr);
      
      setSyncStatus('success');
      setStatusMessage(`Sinkronisasi berhasil! Berhasil memuat ${updatedState.master.length} data trafo, ${Object.keys(updatedState.siang).length} pengukuran siang, dan ${Object.keys(updatedState.malam).length} pengukuran malam dari Google Spreadsheet.`);
    } catch (err: any) {
      console.error('Pulling data failed:', err);
      setSyncStatus('error');
      setStatusMessage('Gagal mengambil data dari Spreadsheet: ' + (err.message || 'Sila pastikan Isian ID Spreadsheet benar dan Anda memiliki hak akses baca.'));
    }
  };

  // Push data to spreadsheet with required confirmation dialog
  const handlePushData = async () => {
    const activeToken = token || (await getAccessToken());
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }

    // MANDATORY confirmation dialog for destructive/mutating operation
    const confirmation = window.confirm(
      `⚠️ PERINGATAN MUTASI DATA SPREADSHEET\n\n` +
      `Apakah Anda yakin ingin menimpa data di Google Spreadsheet?\n` +
      `Tindakan ini akan menghapus seluruh data yang ada pada sheet:\n` +
      `- MasterTrafo\n- PengukuranSiang\n- PengukuranMalam\n- AnalisaTrafo\n\n` +
      `Dan menggantinya dengan total:\n` +
      `- ${dbState.master.length} data Trafo lokal saat ini\n` +
      `- ${Object.keys(dbState.siang).length} hasil ukur siang lokal\n` +
      `- ${Object.keys(dbState.malam).length} hasil ukur malam lokal\n\n` +
      `Tindakan ini bersifat final dan tidak dapat dibatalkan. Tekan OK untuk melanjutkan.`
    );

    if (!confirmation) {
      return;
    }

    setSyncStatus('pushing');
    setStatusMessage('Mengonversi data lokal dan menulis baris ke Google Spreadsheet...');

    try {
      await pushDataToSheets(activeToken, spreadsheetId, dbState);

      const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
      setLastSyncTime(nowStr);
      localStorage.setItem('si_beta_last_sheets_sync_time', nowStr);

      setSyncStatus('success');
      setStatusMessage('Unggahan berhasil! Google Spreadsheet telah terbarui dengan modul data lokal terbaru.');
    } catch (err: any) {
      console.error('Pushing data failed:', err);
      setSyncStatus('error');
      setStatusMessage('Gagal mengirim data ke Spreadsheet: ' + (err.message || 'Sila pastikan Anda memiliki akses tulis (Editor) pada spreadsheet ini.'));
    }
  };

  return (
    <div className="space-y-6">
      
      {/* HEADER EXPLANATORY CARD */}
      <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white p-6 rounded-3xl shadow-xl relative overflow-hidden border border-indigo-950">
        <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 opacity-10 pointer-events-none">
          <Cloud size={240} className="text-white" />
        </div>
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center space-x-2 bg-indigo-500/20 text-indigo-300 border border-indigo-400/10 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
            <Cloud className="w-3.5 h-3.5" />
            <span>Integrasi Cloud Database</span>
          </div>
          <h3 className="text-xl font-black md:text-2xl tracking-tight leading-tight">
            Sinkronisasi Google Spreadsheet
          </h3>
          <p className="text-xs text-indigo-200/80 leading-relaxed font-sans">
            Menyinkronkan data transformator gardu distribusi, hasil pengukuran beban siang/malam, dan hasil analisa fasa secara langsung dengan Spreadsheet di Google Drive. Memungkinkan kerja kolaboratif secara terpusat!
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* ACTION AND STATUS SECTION */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h4 className="font-bold text-gray-800 text-sm">Status Sinkronisasi & Otorisasi</h4>
                <p className="text-[10px] text-gray-400 mt-0.5">Sambungan Google Sheets API v4</p>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${needsAuth ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500 animate-pulse'}`}></span>
                <span className="text-[10px] font-bold text-gray-500 uppercase">
                  {needsAuth ? 'Perlu Otorisasi' : 'Terhubung'}
                </span>
              </div>
            </div>

            {needsAuth ? (
              <div className="py-6 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500">
                  <AlertTriangle size={24} />
                </div>
                <div className="max-w-md space-y-2">
                  <h5 className="font-bold text-sm text-gray-800">Hubungkan Akun Google Anda</h5>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    Aplikasi memerlukan izin untuk membaca dan menulis data ke Google Spreadsheet ID di bawah guna menyelaraskan database transformator.
                  </p>
                </div>

                {/* OFFICIAL MATERIAL BUTTON DESIGN FOR GOOGLE */}
                <button 
                  onClick={handleLogin}
                  disabled={isLoggingIn}
                  className="inline-flex items-center space-x-3 px-6 py-3 border border-gray-300 rounded-full shadow-sm bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition duration-150 cursor-pointer disabled:opacity-50"
                >
                  {isLoggingIn ? (
                    <>
                      <Loader2 size={16} className="animate-spin text-gray-500" />
                      <span>Sedang Masuk Log...</span>
                    </>
                  ) : (
                    <>
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-4 h-4">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                      </svg>
                      <span>Masuk dengan Google</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* ACTIVE CONNECTION PANEL */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-slate-50 border border-slate-200/60 p-4 rounded-2xl gap-3">
                  <div className="flex items-center space-x-3">
                    {user?.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || 'Google Account'} referrerPolicy="no-referrer" className="w-10 h-10 rounded-full border border-gray-200" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold uppercase">
                        {(user?.displayName || 'G')[0]}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-bold text-gray-800 leading-tight">{user?.displayName}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5 leading-none">{user?.email}</p>
                    </div>
                  </div>

                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center justify-center space-x-1 px-3 py-1.5 border bg-white hover:bg-rose-50 hover:border-rose-300 text-rose-600 border-rose-200 rounded-xl text-[10px] font-bold transition cursor-pointer self-stretch sm:self-auto"
                  >
                    <LogOut size={12} />
                    <span>Putuskan Sesi</span>
                  </button>
                </div>

                {/* SINKRONISASI AKTIF TOMBOL */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* PULL CARD */}
                  <div className="border border-indigo-100 hover:border-indigo-200 bg-indigo-50/20 p-4 rounded-2xl flex flex-col justify-between">
                    <div className="space-y-1.5 mb-4">
                      <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                        <CloudDownload size={16} />
                      </div>
                      <h5 className="font-bold text-xs text-gray-800 leading-tight">Ambil dari Google Sheets (Pull)</h5>
                      <p className="text-[10px] text-gray-500 leading-relaxed font-sans">
                        Membaca baris data dari Google Sheet dan memperbarui database lokal aplikasi saat ini.
                      </p>
                    </div>
                    <button
                      onClick={handlePullData}
                      disabled={syncStatus === 'pulling' || syncStatus === 'pushing'}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer shadow-xs shadow-indigo-100 flex items-center justify-center space-x-1.5 disabled:opacity-50"
                    >
                      {syncStatus === 'pulling' ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Sedang Mengunduh...</span>
                        </>
                      ) : (
                        <>
                          <CloudDownload size={13} />
                          <span>Ambil / Pull Data</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* PUSH CARD */}
                  <div className="border border-amber-100 hover:border-amber-200 bg-amber-50/20 p-4 rounded-2xl flex flex-col justify-between">
                    <div className="space-y-1.5 mb-4">
                      <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
                        <CloudUpload size={16} />
                      </div>
                      <h5 className="font-bold text-xs text-gray-800 leading-tight">Kirim ke Google Sheets (Push)</h5>
                      <p className="text-[10px] text-gray-500 leading-relaxed font-sans">
                        Mengunggah data lokal saat ini dan meng-overwrite isi Spreadsheet di Google Drive.
                      </p>
                    </div>
                    <button
                      onClick={handlePushData}
                      disabled={syncStatus === 'pulling' || syncStatus === 'pushing'}
                      className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition cursor-pointer shadow-xs shadow-amber-100 flex items-center justify-center space-x-1.5 disabled:opacity-50"
                    >
                      {syncStatus === 'pushing' ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Sedang Mengunggah...</span>
                        </>
                      ) : (
                        <>
                          <CloudUpload size={13} />
                          <span>Kirim / Push Data</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STATUS DIALOG BOX */}
            {statusMessage && (
              <div className={`p-4 rounded-2xl border text-xs leading-relaxed ${
                syncStatus === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
                syncStatus === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
                'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <div className="flex items-start space-x-2.5">
                  <div className="mt-0.5 shrink-0">
                    {syncStatus === 'success' ? <CheckCircle size={15} className="text-emerald-600" /> :
                     syncStatus === 'error' ? <AlertTriangle size={15} className="text-rose-600" /> :
                     <RefreshCw size={15} className="text-slate-500 animate-spin" />}
                  </div>
                  <div>
                    <span className="font-semibold block mb-0.5">
                      {syncStatus === 'success' ? 'Hasil Selesai' :
                       syncStatus === 'error' ? 'Kesalahan Ditemukan' :
                       'Proses Berlangsung'}
                    </span>
                    <span className="font-sans text-gray-650 block text-[11px]">{statusMessage}</span>
                  </div>
                </div>
              </div>
            )}

            {lastSyncTime && (
              <div className="text-[10px] text-gray-400 text-right mt-1 font-mono">
                Terakhir disinkronkan: <span className="font-semibold text-gray-600">{lastSyncTime}</span>
              </div>
            )}
          </div>

          {/* Auto-Sync & Merging Protection Callout Card */}
          <div className="bg-indigo-50/50 border border-indigo-100 p-5 rounded-3xl space-y-2.5">
            <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 bg-indigo-100 text-indigo-700 text-[9px] font-black rounded uppercase tracking-wider">
              💡 Sistem Keamanan Sinkronisasi Otomatis (Auto-Sync)
            </span>
            <p className="text-xs text-indigo-900 leading-relaxed font-bold">
              Si-BETA kini menggunakan fitur <span className="text-indigo-600">Auto-Sync 2-Arah (Bidirectional Merging) secara Real-Time</span>:
            </p>
            <ul className="list-disc pl-5 text-[11px] text-indigo-800 space-y-1.5 font-medium leading-relaxed">
              <li>
                <strong className="text-indigo-900">Sync Otomatis Saat Aplikasi Dibuka:</strong> Saat aplikasi dimuat, sistem otomatis mengambil data terbaru dari Google Sheets dan <span className="font-bold">menggabungkannya</span> dengan data lokal tanpa menimpa kerja petugas lain yang disimpan kemarin.
              </li>
              <li>
                <strong className="text-indigo-900">Backup Real-time di Latar Belakang:</strong> Setiap kali terjadi penginputan pengukuran atau pemutakhiran data trafo, sistem akan <span className="font-bold">langsung mengunggah perubahannya</span> secara otomatis ke Google Spreadsheet dalam 2 detik.
              </li>
              <li>
                <strong className="text-indigo-900">Perlindungan Mutasi Data:</strong> Penggabungan data membandingkan timestamp <span className="font-bold">terakhir diperbarui (UpdatedAt)</span>, menjamin data lama tidak dapat menimpa data pengukuran yang baru disimpan oleh rekan kerja Anda di lapangan.
              </li>
            </ul>
          </div>

          {/* New Troubleshooting Section for Colleague Sync Issue */}
          <div className="bg-amber-50 border border-amber-200/80 p-5 rounded-3xl space-y-3">
            <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-black rounded uppercase tracking-wider">
              🚨 SOLUSI: Data Rekan Kerja Tidak Ada di Spreadsheet / HP Anda?
            </span>
            <div className="space-y-2">
              <p className="text-xs text-amber-900 leading-relaxed font-bold">
                Masalah: Rekan Anda melihat data pengukuran di aplikasinya, tetapi Anda/Spreadsheet tidak melihatnya?
              </p>
              <p className="text-[11px] text-amber-850 leading-relaxed font-medium">
                <span className="font-bold text-amber-900">Penyebab:</span> Sesi Google Sheets rekan Anda kemungkinan sedang terputus (<span className="text-rose-750 font-bold">Expired</span> / <span className="text-rose-750 font-bold">Google Sync Nonaktif</span>) saat menyimpan data. Oleh sebab itu, data terbaru mereka tersimpan aman di <strong className="text-amber-900">memori lokal browser HP/Laptop mereka sendiri</strong>, namun tidak berhasil terkirim ke Google Sheets.
              </p>
              <div className="p-3 bg-white/70 rounded-xl border border-amber-200/50 space-y-1.5">
                <p className="text-[11px] font-bold text-amber-900">Langkah Memperbaiki (Sangat Mudah & Kurang dari 1 Menit):</p>
                <ol className="list-decimal pl-4.5 text-[11px] text-amber-850 space-y-1 font-medium leading-relaxed">
                  <li>Minta rekan Anda membuka <strong className="text-amber-900">HP / Laptop yang sama</strong> yang mereka gunakan kemarin untuk menginput.</li>
                  <li>Minta mereka melihat status sinkronisasi di kanan atas halaman atau beralih ke tab <strong className="text-indigo-900">Google Sheets</strong> ini.</li>
                  <li>Klik tombol <strong className="text-indigo-600 bg-white px-2 py-0.5 rounded border border-indigo-200 text-[10px]">HUBUNGKAN GOOGLE SHEETS</strong> dan login dengan Google.</li>
                  <li>Setelah berhasil masuk, <strong className="text-emerald-700">Auto-Sync 2-arah</strong> akan langsung mendeteksi data pengukuran lokal mereka yang tertunda, menggabungkannya secara otomatis, dan mengunggahnya langsung ke Google Spreadsheet di latar belakang!</li>
                  <li>Sekarang, Anda cukup melakukan <strong className="text-indigo-900">Tarik / Sinkronisasi Ulang</strong> di HP Anda, maka data tersebut akan muncul utuh dan aman!</li>
                </ol>
              </div>
            </div>
          </div>
        </div>

        {/* SPREADSHEET DETAIL INFO CARD */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 space-y-4">
            <div>
              <h4 className="font-bold text-gray-800 text-sm">Informasi Google Sheets</h4>
              <p className="text-[10px] text-gray-400 mt-0.5">Spesifikasi Target Penyimpanan</p>
            </div>

            <div className="space-y-3 font-sans">
              <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 flex flex-col">
                <span className="text-[9px] text-gray-400 uppercase font-black tracking-wider leading-none">Nama File Spreadsheet</span>
                <span className="text-xs font-bold text-indigo-700 mt-1 truncate">Database Si-BETA Trafo</span>
              </div>

              <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 flex flex-col">
                <span className="text-[9px] text-gray-400 uppercase font-black tracking-wider leading-none">ID Spreadsheet</span>
                {isEditingId ? (
                  <div className="mt-1 flex space-x-2">
                    <input 
                      type="text" 
                      value={tempId} 
                      onChange={(e) => setTempId(e.target.value)}
                      className="flex-1 text-[11px] font-mono text-gray-700 bg-white p-1.5 rounded-lg border border-indigo-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      placeholder="Masukkan Spreadsheet ID (string panjang pada URL sheet)"
                    />
                    <button 
                      onClick={() => {
                        if (tempId.trim()) {
                          let finalId = tempId.trim();
                          // Jika user memasukkan URL lengkap, kita ekstrak ID-nya saja
                          const match = finalId.match(/\/d\/([a-zA-Z0-9-_]+)/);
                          if (match && match[1]) {
                            finalId = match[1];
                          }
                          setSpreadsheetId(finalId);
                          localStorage.setItem('si_beta_spreadsheet_id', finalId);
                        }
                        setIsEditingId(false);
                      }}
                      className="px-3 bg-indigo-600 text-white rounded-lg text-[10px] font-bold"
                    >
                      Simpan
                    </button>
                    <button 
                      onClick={() => setIsEditingId(false)}
                      className="px-3 bg-gray-200 text-gray-700 rounded-lg text-[10px] font-bold"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center space-x-2 mt-1">
                    <span className="text-[11px] font-bold font-mono text-gray-700 select-all break-all bg-gray-100 p-1.5 rounded-lg border border-gray-200 flex-1">
                      {spreadsheetId}
                    </span>
                    <button 
                      onClick={() => { setTempId(spreadsheetId); setIsEditingId(true); }}
                      className="text-[10px] bg-slate-200 hover:bg-slate-300 px-2 py-1.5 rounded-lg font-bold text-slate-700 transition cursor-pointer"
                    >
                      Ubah
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 flex flex-col">
                <span className="text-[9px] text-gray-400 uppercase font-black tracking-wider leading-none">Tabel Terhubung (Worksheets)</span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['MasterTrafo', 'PengukuranSiang', 'PengukuranMalam', 'AnalisaTrafo'].map((sheet) => (
                    <span key={sheet} className="text-[10px] font-mono font-semibold text-slate-600 bg-slate-150 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                      📊 {sheet}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100">
              <a 
                href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`} 
                target="_blank" 
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center space-x-1.5 py-2.5 px-4 border border-indigo-200 hover:border-indigo-300 bg-indigo-50/30 hover:bg-indigo-50 text-indigo-700 text-xs font-bold rounded-2xl transition cursor-pointer"
              >
                <span>Buka Google Spreadsheet ↗</span>
              </a>
            </div>
          </div>

          {/* PERSISTENCE BACKUP INFORMATION CARD */}
          <div className="bg-amber-50/50 border border-amber-200/60 rounded-3xl p-5 space-y-2.5">
            <div className="flex items-center space-x-2 text-amber-800">
              <AlertTriangle size={16} />
              <h5 className="font-bold text-xs">Penting Diketahui</h5>
            </div>
            <p className="text-[11px] text-amber-900/80 leading-relaxed font-sans">
              Sinkronisasi bersifat <b>menimpa secara massal</b>. Apabila mengambil (Pull), database lokal browser Anda akan sepenuhnya diselaraskan dengan baris data di Spreadsheet online. Apabila mengirim (Push), seluruh baris data di Spreadsheet online akan ditimpa dengan database lokal Anda yang ada di browser saat ini.
            </p>
          </div>
        </div>

      </div>

    </div>
  );
}
