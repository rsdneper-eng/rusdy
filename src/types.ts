export interface MasterTrafo {
  TrafoID: string; // Primary Key
  Gardu: string;
  Konstruksi: string;
  GarduInduk: string;
  Penyulang: string;
  MerkTrafo: string;
  NoSeri: string;
  Tahun: number | 'UNKNOW';
  Type: string;
  Kapasitas: number;
  StatusTrafo: string; // Original, Revisi, dsb
  Tap: number;
  PentanahanGround: number;
  ArusGround: number;
  CreatedAt: string;
  UpdatedAt: string;
  DaerahPasok?: string;
}

export const LIST_MERK_TRAFO = [
  'TRAFINDO',
  'B&D',
  'STARLITE',
  'UNINDO',
  'SINTRA',
  'SCHNEIDER',
  'WELTRAF',
  'VOLTRA',
  'UNKNOW',
  'UNELEC',
  'LUCKY LIGHT',
  'MAXIMA',
  'MORAWA',
  'TRIPUTRA ELECTRIC',
  'FRANCE',
  'AMTRA ELECTRIC',
  'MONTANA',
  'TOSHIBA',
  'AREVA',
  'ASATA',
  'CENTRADO',
  'OCEAN',
  'PAUWELL'
];

export interface JurusanData {
  r: number;
  s: number;
  t: number;
  n: number;
  nh_r: string | number;
  nh_s: string | number;
  nh_t: string | number;
}

export interface PengukuranData {
  UkurID: string; // Primary Key (UkurSiangID or UkurMalamID)
  TrafoID: string; // Relation to MasterTrafo
  RS: number;
  RT: number;
  ST: number;
  RN: number;
  SN: number;
  TN: number;
  jurusans: JurusanData[]; // Array length 10
  TanggalUkur: string; // YYYY-MM-DD
  JamUkur: string; // HH:MM:SS
  NamaPetugas: string;
}

export interface AnalisaTrafo {
  AnalisaID: string;
  TrafoID: string;
  PersenR: number;
  PersenS: number;
  PersenT: number;
  PersenTotal: number;
  INominal: number;
  JumlahFasa163: number;
  PersenUnbalance: number;
  LossesNetral: number;
  LossesGround: number;
  TotalLosses: number;
  StatusPembebanan: 'Belum Terukur' | 'Underload' | 'Normal' | 'Unbalance' | 'Overload' | 'Overblast';
  RekomendasiKondisi: string;
  TanggalAnalisa: string;
}

export interface LogImport {
  ImportID: string;
  NamaFile: string;
  JumlahData: number;
  WaktuImport: string;
  Keterangan: string;
}

export interface GangguanTrafo {
  id: string;
  penyulang: string;
  tanggalGangguan: string;
  jamGangguan: string;
  gardu: string;
  kodeReff: string;
  cuaca: string;
  merk: string;
  noSeri: string;
  daya: string;
  tahun: string;
  status: string;
  penyebab: string;
  tindakLanjut: string;
  keterangan: string;
  kebutuhanTrafoPenganti: string;
}

export interface DatabaseState {
  master: MasterTrafo[];
  siang: { [trafoId: string]: PengukuranData };
  malam: { [trafoId: string]: PengukuranData };
  analisa: { [trafoId: string]: AnalisaTrafo };
  logs: LogImport[];
  gangguan: GangguanTrafo[];
}
