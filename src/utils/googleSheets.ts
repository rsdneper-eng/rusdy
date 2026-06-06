import { DatabaseState, MasterTrafo, PengukuranData, JurusanData, AnalisaTrafo, GangguanTrafo } from '../types';
import { calculateAnalisa } from './calculations';

const BASE_URL = 'https://sheets.googleapis.com/v4/spreadsheets';

// Helper to make Google Sheets API request
async function sheetsFetch(accessToken: string, endpoint: string, options: RequestInit = {}) {
  const url = `${BASE_URL}/${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error('Sheets API Error Details:', errorBody);
    throw new Error(`Sheets API request failed with status: ${response.status}. ${errorBody}`);
  }

  return response.json();
}

// Check spreadsheet structure and get sheet names
export async function getSpreadsheetMetaData(accessToken: string, spreadsheetId: string) {
  const res = await sheetsFetch(accessToken, `${spreadsheetId}?fields=sheets.properties`);
  return res.sheets?.map((s: any) => s.properties.title) as string[] || [];
}

// Setup the required sheets if they are missing
export async function initializeSheetsStructure(accessToken: string, spreadsheetId: string) {
  const existingSheets = await getSpreadsheetMetaData(accessToken, spreadsheetId);
  const requiredSheets = ['MasterTrafo', 'PengukuranSiang', 'PengukuranMalam', 'AnalisaTrafo', 'RekapGangguan'];
  const missingSheets = requiredSheets.filter(title => !existingSheets.includes(title));

  if (missingSheets.length === 0) {
    return; // Already initialized
  }

  // Add the missing sheets in a batch update
  const requests = missingSheets.map(title => ({
    addSheet: {
      properties: {
        title: title,
        gridProperties: {
          rowCount: 2000,
          columnCount: title === 'RekapGangguan' ? 20 : (title.startsWith('Pengukuran') ? 95 : 20)
        }
      }
    }
  }));

  await sheetsFetch(accessToken, `${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests })
  });

  // Now, populate the headers for all newly created sheets
  await populateSheetHeaders(accessToken, spreadsheetId, missingSheets);
}

// Populate headers for specified sheets
async function populateSheetHeaders(accessToken: string, spreadsheetId: string, sheetTitles: string[]) {
  const valueRanges: any[] = [];

  if (sheetTitles.includes('MasterTrafo')) {
    valueRanges.push({
      range: 'MasterTrafo!A1:Q1',
      values: [[
        'Trafo ID', 'Gardu', 'Konstruksi', 'Gardu Induk', 'Penyulang', 'Merk Trafo', 
        'No Seri', 'Tahun', 'Type', 'Kapasitas (kVA)', 'Status Trafo', 'Tap', 
        'Pentanahan Ground', 'Arus Ground', 'Daerah Pasok', 'Created At', 'Updated At'
      ]]
    });
  }

  const jHeaders: string[] = [];
  for (let i = 1; i <= 10; i++) {
    jHeaders.push(`J${i} R`, `J${i} S`, `J${i} T`, `J${i} N`, `J${i} NHR`, `J${i} NHS`, `J${i} NHT`);
  }

  const pengukuranHeaders = [
    'Ukur ID', 'Trafo ID', 'RS', 'RT', 'ST', 'RN', 'SN', 'TN', 'Tanggal Ukur', 'Jam Ukur', 'Nama Petugas',
    ...jHeaders
  ];

  if (sheetTitles.includes('PengukuranSiang')) {
    valueRanges.push({
      range: 'PengukuranSiang!A1:CE1', // 11 + 10 * 7 = 81 columns = up to CE
      values: [pengukuranHeaders]
    });
  }

  if (sheetTitles.includes('PengukuranMalam')) {
    valueRanges.push({
      range: 'PengukuranMalam!A1:CE1',
      values: [pengukuranHeaders]
    });
  }

  if (sheetTitles.includes('AnalisaTrafo')) {
    valueRanges.push({
      range: 'AnalisaTrafo!A1:O1',
      values: [[
        'Analisa ID', 'Trafo ID', 'Persen R (%)', 'Persen S (%)', 'Persen T (%)', 
        'Persen Total (%)', 'I Nominal (A)', 'Fasa 163 (%)', 'Persen Unbalance (%)', 
        'Losses Netral (kW)', 'Losses Ground (kW)', 'Total Losses (kW)', 
        'Status Pembebanan', 'Rekomendasi Kondisi', 'Tanggal Analisa'
      ]]
    });
  }

  if (sheetTitles.includes('RekapGangguan')) {
    valueRanges.push({
      range: 'RekapGangguan!A1:P1',
      values: [[
        'ID', 'Penyulang', 'Tanggal Gangguan', 'Jam Gangguan', 'Gardu', 'Kode Reff', 
        'Cuaca', 'Merk', 'No Seri', 'Daya (kVA)', 'Tahun', 'Status', 
        'Penyebab', 'Tindak Lanjut', 'Keterangan/Status', 'Kebutuhan Trafo Pengganti'
      ]]
    });
  }

  if (valueRanges.length > 0) {
    await sheetsFetch(accessToken, `${spreadsheetId}/values:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: valueRanges
      })
    });
  }
}

// Helper to sanitize data for Google Sheets JSON
function sanitize(val: any) {
  if (typeof val === 'number' && isNaN(val)) return 0;
  if (val === undefined || val === null) return '';
  return val;
}

// Generate the matrix row for MasterTrafo
function serializeMaster(m: MasterTrafo) {
  return [
    m.TrafoID, m.Gardu, m.Konstruksi, m.GarduInduk, m.Penyulang, m.MerkTrafo,
    m.NoSeri, m.Tahun, m.Type, m.Kapasitas, m.StatusTrafo, m.Tap,
    m.PentanahanGround, m.ArusGround, m.DaerahPasok || '', m.CreatedAt || '', m.UpdatedAt || ''
  ].map(sanitize);
}

// Deserialize row back to MasterTrafo
function deserializeMaster(row: any[]): MasterTrafo | null {
  if (!row || row.length < 10) return null;
  const trafoId = (row[0] || '').toString().trim().toUpperCase();
  if (!trafoId) return null;

  return {
    TrafoID: trafoId,
    Gardu: (row[1] || '').toString(),
    Konstruksi: (row[2] || '').toString(),
    GarduInduk: (row[3] || '').toString(),
    Penyulang: (row[4] || '').toString(),
    MerkTrafo: (row[5] || '').toString(),
    NoSeri: (row[6] || '').toString(),
    Tahun: isNaN(parseInt(row[7], 10)) ? 'UNKNOW' : parseInt(row[7], 10),
    Type: (row[8] || '').toString(),
    Kapasitas: parseFloat(row[9]) || 100,
    StatusTrafo: (row[10] || '').toString() || 'Original',
    Tap: parseInt(row[11], 10) || 3,
    PentanahanGround: parseFloat(row[12]) || 0,
    ArusGround: parseFloat(row[13]) || 0,
    DaerahPasok: (row[14] || '').toString(),
    CreatedAt: (row[15] || '').toString() || new Date().toISOString(),
    UpdatedAt: (row[16] || '').toString() || new Date().toISOString(),
  };
}

// Generate the matrix row for PengukuranData (including 10 jurusans flattened)
function serializePengukuran(p: PengukuranData) {
  const flattenedJ: (string | number)[] = [];
  for (let i = 0; i < 10; i++) {
    const jur = p.jurusans[i] || { r: 0, s: 0, t: 0, n: 0, nh_r: 0, nh_s: 0, nh_t: 0 };
    flattenedJ.push(
      jur.r || 0, jur.s || 0, jur.t || 0, jur.n || 0, 
      jur.nh_r || 0, jur.nh_s || 0, jur.nh_t || 0
    );
  }

  return [
    p.UkurID, p.TrafoID, p.RS, p.RT, p.ST, p.RN, p.SN, p.TN, 
    p.TanggalUkur, p.JamUkur, p.NamaPetugas,
    ...flattenedJ
  ].map(val => {
    if (typeof val === 'number' && isNaN(val)) return 0;
    if (val === undefined || val === null) return '';
    return val;
  });
}

// Helper to normalize any date input (DD/MM/YYYY, Indonesian name, serial, ISO) into YYYY-MM-DD
export function normalizeDateToISO(dStr: string): string {
  if (!dStr) {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  try {
    const s = dStr.trim();
    if (!s) {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    // 1. Check if it's a numeric excel/sheets serial date (e.g. 46174 or 46174.5)
    const normalizedNumStr = s.replace(/,/g, '.');
    if (/^\d+(\.\d+)?$/.test(normalizedNumStr)) {
      const serial = parseFloat(normalizedNumStr);
      if (serial >= 30000 && serial <= 60000) {
        // Convert serial date to MS
        const ms = (serial - 25569) * 86400 * 1000;
        const d = new Date(ms);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }
    }

    // 2. Map Indonesian month names to English
    let processedStr = s.toLowerCase();
    const idMonthsMap: { [key: string]: string } = {
      'januari': 'january', 'jan': 'jan',
      'februari': 'february', 'feb': 'feb',
      'maret': 'march', 'mar': 'mar',
      'april': 'april', 'apr': 'apr',
      'mei': 'may',
      'juni': 'june', 'jun': 'jun',
      'juli': 'july', 'jul': 'jul',
      'agustus': 'august', 'agu': 'aug', 'ags': 'aug', 'agt': 'aug',
      'september': 'september', 'sep': 'sep',
      'oktober': 'october', 'okt': 'oct',
      'november': 'november', 'nov': 'nov',
      'desember': 'december', 'des': 'dec'
    };

    Object.keys(idMonthsMap).forEach(idMon => {
      processedStr = processedStr.replace(new RegExp(`\\b${idMon}\\b`, 'g'), idMonthsMap[idMon]);
    });

    // 3. Regex split by usual separators (slash, dash, space)
    const parts = processedStr.split(/[-/\s]+/);

    if (parts.length === 3) {
      const part0 = parts[0];
      const part1 = parts[1];
      const part2 = parts[2];

      if (part0.length === 4) {
        // YYYY [MM or Month] DD
        const monthNum = isNaN(Number(part1)) ? monthNameToNumber(part1) : part1;
        const month = String(monthNum).padStart(2, '0');
        const day = part2.padStart(2, '0');
        return `${part0}-${month}-${day}`;
      } else if (part2.length === 4) {
        // DD [MM or Month] YYYY
        const day = part0.padStart(2, '0');
        const monthNum = isNaN(Number(part1)) ? monthNameToNumber(part1) : part1;
        const month = String(monthNum).padStart(2, '0');
        const year = part2;
        return `${year}-${month}-${day}`;
      }
    }

    // Fallback: try parsing with standard Date
    const d = new Date(processedStr);
    if (!isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    return s;
  } catch {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}

function monthNameToNumber(name: string): number {
  const n = name.toLowerCase().substring(0, 3);
  const months: { [key: string]: number } = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
  };
  return months[n] || 1;
}

// Deserialize row to PengukuranData
function deserializePengukuran(row: any[]): PengukuranData | null {
  if (!row || row.length < 11) return null;
  const ukurId = (row[0] || '').toString().trim();
  const trafoId = (row[1] || '').toString().trim().toUpperCase();
  if (!ukurId || !trafoId) return null;

  const jurusans: JurusanData[] = [];
  for (let i = 0; i < 10; i++) {
    const offset = 11 + i * 7;
    const rawR = row[offset + 4];
    const rawS = row[offset + 5];
    const rawT = row[offset + 6];

    jurusans.push({
      r: parseFloat(row[offset]) || 0,
      s: parseFloat(row[offset + 1]) || 0,
      t: parseFloat(row[offset + 2]) || 0,
      n: parseFloat(row[offset + 3]) || 0,
      nh_r: rawR !== undefined && rawR !== null ? (isNaN(parseFloat(rawR.toString())) ? rawR.toString() : parseFloat(rawR.toString())) : 0,
      nh_s: rawS !== undefined && rawS !== null ? (isNaN(parseFloat(rawS.toString())) ? rawS.toString() : parseFloat(rawS.toString())) : 0,
      nh_t: rawT !== undefined && rawT !== null ? (isNaN(parseFloat(rawT.toString())) ? rawT.toString() : parseFloat(rawT.toString())) : 0,
    });
  }

  return {
    UkurID: ukurId,
    TrafoID: trafoId,
    RS: parseFloat(row[2]) || 0,
    RT: parseFloat(row[3]) || 0,
    ST: parseFloat(row[4]) || 0,
    RN: parseFloat(row[5]) || 0,
    SN: parseFloat(row[6]) || 0,
    TN: parseFloat(row[7]) || 0,
    jurusans,
    TanggalUkur: normalizeDateToISO((row[8] || '').toString()),
    JamUkur: (row[9] || '').toString(),
    NamaPetugas: (row[10] || '').toString() || 'System',
  };
}

// Serialize Analisa
function serializeAnalisa(an: AnalisaTrafo) {
  return [
    an.AnalisaID, an.TrafoID, an.PersenR, an.PersenS, an.PersenT,
    an.PersenTotal, an.INominal, an.JumlahFasa163, an.PersenUnbalance,
    an.LossesNetral, an.LossesGround, an.TotalLosses,
    an.StatusPembebanan, an.RekomendasiKondisi, an.TanggalAnalisa
  ].map(val => {
    if (typeof val === 'number' && isNaN(val)) return 0;
    if (val === undefined || val === null) return '';
    return val;
  });
}

// Serialize Gangguan
function serializeGangguan(g: GangguanTrafo) {
  return [
    g.id, g.penyulang, g.tanggalGangguan, g.jamGangguan, g.gardu, g.kodeReff,
    g.cuaca, g.merk, g.noSeri, g.daya, g.tahun, g.status,
    g.penyebab, g.tindakLanjut, g.keterangan || '', g.kebutuhanTrafoPenganti || 'NIHIL'
  ].map(sanitize);
}

// Deserialize Gangguan
function deserializeGangguan(row: any[]): GangguanTrafo | null {
  if (!row || row.length < 5) return null;
  const id = (row[0] || '').toString().trim();
  if (!id) return null;
  return {
    id,
    penyulang: (row[1] || '').toString(),
    tanggalGangguan: (row[2] || '').toString(),
    jamGangguan: (row[3] || '').toString(),
    gardu: (row[4] || '').toString(),
    kodeReff: (row[5] || '').toString(),
    cuaca: (row[6] || '').toString(),
    merk: (row[7] || '').toString(),
    noSeri: (row[8] || '').toString(),
    daya: (row[9] || '').toString(),
    tahun: (row[10] || '').toString(),
    status: (row[11] || '').toString(),
    penyebab: (row[12] || '').toString(),
    tindakLanjut: (row[13] || '').toString(),
    keterangan: (row[14] || '').toString(),
    kebutuhanTrafoPenganti: (row[15] || '').toString() || 'NIHIL'
  };
}

// Overwrite all Google Sheets tables with our local DatabaseState
export async function pushDataToSheets(accessToken: string, spreadsheetId: string, state: DatabaseState) {
  // Ensure the sheets exist
  await initializeSheetsStructure(accessToken, spreadsheetId);

  // Prepare MasterTrafo rows
  const masterRows = state.master.map(m => serializeMaster(m));
  
  // Prepare Siang rows
  const siangRows = Object.values(state.siang).map(p => serializePengukuran(p));

  // Prepare Malam rows
  const malamRows = Object.values(state.malam).map(p => serializePengukuran(p));

  // Prepare Analisa rows
  const analisaRows = Object.values(state.analisa).map(an => serializeAnalisa(an));

  // Prepare Gangguan rows
  const gangguanRows = (state.gangguan || []).map(g => serializeGangguan(g));

  // Clear existing ranges to prevent old data ghosting
  await sheetsFetch(accessToken, `${spreadsheetId}/values:batchClear`, {
    method: 'POST',
    body: JSON.stringify({
      ranges: [
        'MasterTrafo!A2:Z2000', 
        'PengukuranSiang!A2:CE2000', 
        'PengukuranMalam!A2:CE2000', 
        'AnalisaTrafo!A2:O2000',
        'RekapGangguan!A2:Q2000'
      ]
    })
  });

  // Batch update rows
  const data = [
    { range: 'MasterTrafo!A2', values: masterRows },
    { range: 'PengukuranSiang!A2', values: siangRows },
    { range: 'PengukuranMalam!A2', values: malamRows },
    { range: 'AnalisaTrafo!A2', values: analisaRows },
    { range: 'RekapGangguan!A2', values: gangguanRows },
  ].filter(item => item.values.length > 0);

  if (data.length > 0) {
    await sheetsFetch(accessToken, `${spreadsheetId}/values:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: data
      })
    });
  }
}

// Pull Google Sheets data and integrate into DatabaseState
export async function pullDataFromSheets(accessToken: string, spreadsheetId: string, currentState: DatabaseState): Promise<DatabaseState> {
  // Ensure sheet tabs exist first
  await initializeSheetsStructure(accessToken, spreadsheetId);

  // Retrieve batch values (headers + rows)
  const ranges = ['MasterTrafo!A:Q', 'PengukuranSiang!A:CE', 'PengukuranMalam!A:CE', 'RekapGangguan!A:P'];
  const res = await sheetsFetch(accessToken, `${spreadsheetId}/values:batchGet?ranges=${ranges.join('&ranges=')}`);

  const cleanRange = (rStr: string) => (rStr || '').replace(/'/g, '');
  const masterValueRange = res.valueRanges.find((vr: any) => cleanRange(vr.range).startsWith('MasterTrafo!'));
  const siangValueRange = res.valueRanges.find((vr: any) => cleanRange(vr.range).startsWith('PengukuranSiang!'));
  const malamValueRange = res.valueRanges.find((vr: any) => cleanRange(vr.range).startsWith('PengukuranMalam!'));
  const gangguanValueRange = res.valueRanges.find((vr: any) => cleanRange(vr.range).startsWith('RekapGangguan!'));

  const masterRows = masterValueRange?.values || [];
  const siangRows = siangValueRange?.values || [];
  const malamRows = malamValueRange?.values || [];
  const gangguanRows = gangguanValueRange?.values || [];

  const masterList: MasterTrafo[] = [];
  const siangMap: { [trafoId: string]: PengukuranData } = {};
  const malamMap: { [trafoId: string]: PengukuranData } = {};
  const gangguanList: GangguanTrafo[] = [];

  // Parse Master Rows (skip index 0, headers)
  if (masterRows.length > 1) {
    for (let i = 1; i < masterRows.length; i++) {
      const parsed = deserializeMaster(masterRows[i]);
      if (parsed) {
        masterList.push(parsed);
      }
    }
  }

  // Parse Siang Rows (skip index 0)
  if (siangRows.length > 1) {
    for (let i = 1; i < siangRows.length; i++) {
      const parsed = deserializePengukuran(siangRows[i]);
      if (parsed) {
        siangMap[parsed.TrafoID] = parsed;
      }
    }
  }

  // Parse Malam Rows (skip index 0)
  if (malamRows.length > 1) {
    for (let i = 1; i < malamRows.length; i++) {
      const parsed = deserializePengukuran(malamRows[i]);
      if (parsed) {
        malamMap[parsed.TrafoID] = parsed;
      }
    }
  }

  // Parse Gangguan Rows (skip index 0)
  if (gangguanRows.length > 1) {
    for (let i = 1; i < gangguanRows.length; i++) {
      const parsed = deserializeGangguan(gangguanRows[i]);
      if (parsed) {
        gangguanList.push(parsed);
      }
    }
  }

  // Fallback to active state if remote Sheets is completely unpopulated
  if (masterList.length === 0) {
    console.log('Sheet is empty or has no MasterTrafo. Returning current offline state.');
    return currentState;
  }

  // Bidirectional Merging: Merge remote list and local currentState harmoniously 
  const mergedMasterMap = new Map<string, MasterTrafo>();
  
  // 1. Add all fetched remote master records
  masterList.forEach(m => {
    mergedMasterMap.set(m.TrafoID.toUpperCase(), m);
  });

  // 2. Blend local master records with date precedence
  currentState.master.forEach(m => {
    const key = m.TrafoID.toUpperCase();
    const remoteRecord = mergedMasterMap.get(key);
    if (!remoteRecord) {
      mergedMasterMap.set(key, m);
    } else {
      const remoteTime = remoteRecord.UpdatedAt ? Date.parse(remoteRecord.UpdatedAt) : 0;
      const localTime = m.UpdatedAt ? Date.parse(m.UpdatedAt) : 0;
      if (!isNaN(localTime) && !isNaN(remoteTime) && localTime > remoteTime) {
        mergedMasterMap.set(key, m);
      }
    }
  });

  const mergedMasterList = Array.from(mergedMasterMap.values());

  // Helper to safely parse localized dates (using normalizeDateToISO) to comparative timestamp
  const parseDateTime = (dStr?: string, tStr?: string): number => {
    if (!dStr) return 0;
    try {
      const isoDate = normalizeDateToISO(dStr);
      // Format JamUkur (HH:mm -> HH:mm:00)
      let timeStr = (tStr || '').trim();
      if (timeStr && timeStr.split(':').length === 2) {
        timeStr = `${timeStr}:00`;
      }
      
      const full = timeStr ? `${isoDate}T${timeStr}` : isoDate;
      const parsed = Date.parse(full);
      return isNaN(parsed) ? 0 : parsed;
    } catch {
      return 0;
    }
  };

  // Merge Siang Measurements
  const mergedSiang: { [trafoId: string]: PengukuranData } = { ...siangMap };
  Object.keys(currentState.siang).forEach(id => {
    const localMeasure = currentState.siang[id];
    const remoteMeasure = siangMap[id];
    if (!remoteMeasure) {
      mergedSiang[id] = localMeasure;
    } else {
      const localTime = parseDateTime(localMeasure.TanggalUkur, localMeasure.JamUkur);
      const remoteTime = parseDateTime(remoteMeasure.TanggalUkur, remoteMeasure.JamUkur);
      if (localTime > remoteTime) {
        mergedSiang[id] = localMeasure;
      }
    }
  });

  // Merge Malam Measurements
  const mergedMalam: { [trafoId: string]: PengukuranData } = { ...malamMap };
  Object.keys(currentState.malam).forEach(id => {
    const localMeasure = currentState.malam[id];
    const remoteMeasure = malamMap[id];
    if (!remoteMeasure) {
      mergedMalam[id] = localMeasure;
    } else {
      const localTime = parseDateTime(localMeasure.TanggalUkur, localMeasure.JamUkur);
      const remoteTime = parseDateTime(remoteMeasure.TanggalUkur, remoteMeasure.JamUkur);
      if (localTime > remoteTime) {
        mergedMalam[id] = localMeasure;
      }
    }
  });

  // Merge Gangguan list harmoniously
  const mergedGangguanMap = new Map<string, GangguanTrafo>();
  
  // 1. Load remote gangguan
  gangguanList.forEach(g => {
    mergedGangguanMap.set(g.id, g);
  });

  // 2. Add local records not present
  (currentState.gangguan || []).forEach(g => {
    if (!mergedGangguanMap.has(g.id)) {
      mergedGangguanMap.set(g.id, g);
    }
  });

  const mergedGangguanList = Array.from(mergedGangguanMap.values());

  // Recalculate analysis maps for all merged trafos
  const analisaMap: DatabaseState['analisa'] = {};
  mergedMasterList.forEach((m) => {
    analisaMap[m.TrafoID] = calculateAnalisa(m, mergedSiang[m.TrafoID] || null, mergedMalam[m.TrafoID] || null);
  });

  return {
    master: mergedMasterList,
    siang: mergedSiang,
    malam: mergedMalam,
    analisa: analisaMap,
    logs: currentState.logs,
    gangguan: mergedGangguanList
  };
}
