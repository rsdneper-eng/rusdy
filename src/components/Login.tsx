import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, ShieldAlert, Cpu, AlertCircle, Sparkles, Lightbulb } from 'lucide-react';
import { motion } from 'motion/react';
// Logo URL string constant
const sibetaLogo = "https://i.ibb.co.com/7tL6KJv0/Chat-GPT-Image-May-31-2026-03-08-08-AM-removebg-preview.png";

interface LoginProps {
  onLogin: (role: 'admin' | 'petugas') => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    // Simulate mild server network lag (500ms) for high-fidelity professional feel
    setTimeout(() => {
      const sanitizedUser = username.trim();
      const sanitizedPass = password.trim();

      if (!sanitizedUser || !sanitizedPass) {
        setErrorMessage('Username dan Password wajib diisi.');
        setIsLoading(false);
        return;
      }

      if (sanitizedUser === 'Teknik' && sanitizedPass === 'bogorkota') {
        onLogin('admin');
      } else if (sanitizedUser === 'Inspeksi' && sanitizedPass === 'bogorkota') {
        onLogin('petugas');
      } else {
        setErrorMessage('Kredensial salah. Username atau Password tidak cocok dengan basis data.');
        setIsLoading(false);
      }
    }, 500);
  };

  const handleQuickFill = (user: string) => {
    setUsername(user);
    setPassword('bogorkota');
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans antialiased text-slate-100">
      {/* Visual background decoration (subtle blue/amber power glow grid) */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/45 via-slate-950 to-slate-950 -z-10" />
      <div className="absolute top-[-10%] left-[-10%] w-[40rem] h-[40rem] rounded-full bg-indigo-500/5 blur-3xl" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40rem] h-[40rem] rounded-full bg-amber-500/5 blur-3xl" />

      <div className="w-full max-w-[460px] space-y-6 z-10">
        
        {/* Header App Brand */}
        <div className="text-center space-y-2 flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="relative flex justify-center mb-1"
          >
            {/* Ambient background pulse halo behind the logo */}
            <motion.div
              className="absolute inset-0 bg-blue-500/10 rounded-full blur-2xl -z-10"
              animate={{
                scale: [1, 1.2, 1],
                opacity: [0.5, 0.8, 0.5],
              }}
              transition={{
                duration: 4,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
            
            <motion.img
              src={sibetaLogo}
              alt="SI-BETA Logo"
              referrerPolicy="no-referrer"
              className="w-44 h-44 object-contain drop-shadow-[0_12px_24px_rgba(59,130,246,0.3)] select-none pointer-events-none"
              animate={{
                y: [0, -10, 0],
                rotate: [0, 1, -1, 0]
              }}
              transition={{
                y: {
                  duration: 4,
                  repeat: Infinity,
                  ease: "easeInOut"
                },
                rotate: {
                  duration: 8,
                  repeat: Infinity,
                  ease: "easeInOut"
                }
              }}
            />
          </motion.div>
          
          <h1 className="text-2xl font-black tracking-tight text-white flex items-center justify-center space-x-2">
            <span>Si-BETA</span>
            <span className="text-xs bg-indigo-600/60 border border-indigo-400/30 text-indigo-200 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider font-mono">
              V2.0
            </span>
          </h1>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Sistem Analisa Beban & Pengukuran Gardu Trafo &bull; ULP Bogor Kota
          </p>
        </div>

        {/* Form Container Card */}
        <div className="bg-slate-950 border border-slate-800/80 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
          
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 via-amber-400 to-indigo-500" />
          
          <h2 className="text-lg font-bold text-white mb-6">Autentikasi Pengguna</h2>
          
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Username Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Username
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-500">
                  <User size={16} />
                </span>
                <input
                  type="text"
                  required
                  placeholder="Masukkan username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none transition-all placeholder:text-slate-650 text-white font-medium"
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Kata Sandi (Password)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-500">
                  <Lock size={16} />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 rounded-xl py-2.5 pl-10 pr-11 text-sm focus:outline-none transition-all placeholder:text-slate-650 text-white font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-500 hover:text-slate-300 cursor-pointer"
                  title={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Error Notification Block */}
            {errorMessage && (
              <div className="bg-red-950/40 border border-red-500/40 rounded-xl p-3.5 flex items-start space-x-2 text-xs text-red-200">
                <ShieldAlert className="text-red-400 shrink-0 mt-0.5" size={15} />
                <span className="font-medium">{errorMessage}</span>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-450 text-slate-950 font-bold py-3 px-4 rounded-xl text-sm transition-all shadow-lg hover:shadow-amber-500/15 cursor-pointer flex items-center justify-center space-x-1.5"
            >
              {isLoading ? (
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Memverifikasi Sesi...</span>
                </div>
              ) : (
                <span>Masuk ke Database</span>
              )}
            </button>
          </form>

          {/* Quick-Help Accordion Info */}
          <div className="mt-6 pt-5 border-t border-slate-900 text-xs">
            <button
              onClick={() => setShowHelp(!showHelp)}
              className="flex items-center space-x-1 text-slate-400 hover:text-white font-medium transition-colors cursor-pointer"
            >
              <Lightbulb size={13} className="text-amber-400" />
              <span>Butuh Bantuan Kredensial? {showHelp ? 'Sembunyikan' : 'Lihat Rekomendasi'}</span>
            </button>

            {showHelp && (
              <div className="mt-3.5 p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <p className="text-[11px] text-slate-400 leading-normal">
                  Sistem ini memiliki dua kategori hak akses operasional (role) sesuai kebutuhan tugas:
                </p>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={() => handleQuickFill('Teknik')}
                    className="p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-all cursor-pointer group"
                  >
                    <span className="font-bold text-white block group-hover:text-amber-400">1. Admin (Teknik)</span>
                    <span className="text-[9px] text-slate-450 block mt-0.5">User: Teknik</span>
                    <span className="text-[9px] text-slate-450 block">Pass: bogorkota</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickFill('Inspeksi')}
                    className="p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-all cursor-pointer group"
                  >
                    <span className="font-bold text-white block group-hover:text-amber-400">2. Petugas (Inspeksi)</span>
                    <span className="text-[9px] text-slate-450 block mt-0.5">User: Inspeksi</span>
                    <span className="text-[9px] text-slate-450 block flex items-center">Pass: bogorkota</span>
                  </button>
                </div>
                <p className="text-[9px] text-slate-500 font-medium">
                  *Tip: Klik salah satu kotak di atas untuk mengisi kredensial secara otomatis!
                </p>
              </div>
            )}
          </div>

        </div>

        {/* Subtle Bottom Information */}
        <p className="text-center text-[11px] text-slate-500 font-medium">
          Keamanan Terintegrasi Sektoral &bull; Direktorat Sistem Sistem Distribusi PLN
        </p>

      </div>
    </div>
  );
}
