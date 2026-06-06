import { MasterTrafo, PengukuranData, JurusanData, DatabaseState, LIST_MERK_TRAFO } from '../types';
import { calculateAnalisa } from './calculations';
import { loadGangguanFromLocalStorage } from '../data/rekapGangguan';

export function normalizeMerkTrafo(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!clean) return 'UNKNOW';
  
  if (LIST_MERK_TRAFO.includes(clean)) {
    return clean;
  }
  
  if (clean === 'UNKNOWN') {
    return 'UNKNOW';
  }
  
  const withNoSpace = clean.replace(/\s+/g, '');
  const match = LIST_MERK_TRAFO.find(item => {
    const itemUpper = item.toUpperCase();
    return itemUpper === clean || itemUpper.replace(/\s+/g, '') === withNoSpace;
  });
  
  if (match) {
    return match;
  }
  
  const partialMatch = LIST_MERK_TRAFO.find(item => {
    const itemUpper = item.toUpperCase();
    return clean.includes(itemUpper) || itemUpper.includes(clean);
  });
  
  if (partialMatch) {
    return partialMatch;
  }
  
  return clean;
}

export function parseTSVData(rawText: string, existingState?: DatabaseState): DatabaseState {
  const lines = rawText.split('\n');
  const gangguanDefault = existingState?.gangguan || loadGangguanFromLocalStorage();
  if (lines.length === 0) {
    return existingState || { master: [], siang: {}, malam: {}, analisa: {}, logs: [], gangguan: gangguanDefault };
  }

  const masterList: MasterTrafo[] = existingState ? [...existingState.master] : [];
  const siangMap: { [trafoId: string]: PengukuranData } = existingState ? { ...existingState.siang } : {};
  const malamMap: { [trafoId: string]: PengukuranData } = existingState ? { ...existingState.malam } : {};
  const logsList = existingState ? [...existingState.logs] : [];
  const gangguanList = existingState ? [...existingState.gangguan] : gangguanDefault;

  let importedCount = 0;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Check if header line
    if (trimmed.startsWith('GARDU') || trimmed.startsWith('HASIL UKUR') || trimmed.startsWith('MASK\tGARPOR')) {
      // Skip helper header descriptions
      if (!trimmed.startsWith('MASK\tGARPOR')) {
        return;
      }
    }

    const cells = trimmed.split('\t');
    if (cells.length < 10) return; // incomplete row

    // Parse Master Trafo
    const gardu = cells[0]?.trim() || '';
    if (!gardu) return;

    const trafoId = gardu.toUpperCase();
    const konstruksi = cells[1]?.trim() || '';
    const garduInduk = cells[2]?.trim() || '';
    const penyulang = cells[3]?.trim() || '';
    const merkTrafo = normalizeMerkTrafo(cells[4]?.trim() || 'UNKNOW');
    const noSeri = cells[5]?.trim() || '';
    
    let tahunRaw = cells[6]?.trim() || 'UNKNOW';
    let tahun: number | 'UNKNOW' = 'UNKNOW';
    if (tahunRaw && tahunRaw.toUpperCase() !== 'UNKNOW') {
      const parsedTahun = parseInt(tahunRaw, 10);
      if (!isNaN(parsedTahun)) {
        tahun = parsedTahun;
      }
    }

    const type = cells[7]?.trim() || '';
    const kapasitas = parseFloat(cells[8]) || 100;
    const statusTrafo = cells[9]?.trim() || 'Original';
    const tap = parseInt(cells[10], 10) || 3;
    const pentanahanGround = parseFloat(cells[11]) || 0;
    const arusGround = parseFloat(cells[12]) || 0;
    const daerahPasok = cells[171]?.trim() || '';

    const newMaster: MasterTrafo = {
      TrafoID: trafoId,
      Gardu: gardu,
      Konstruksi: konstruksi,
      GarduInduk: garduInduk,
      Penyulang: penyulang,
      MerkTrafo: merkTrafo,
      NoSeri: noSeri,
      Tahun: tahun,
      Type: type,
      Kapasitas: kapasitas,
      StatusTrafo: statusTrafo,
      Tap: tap,
      PentanahanGround: pentanahanGround,
      ArusGround: arusGround,
      CreatedAt: new Date().toISOString(),
      UpdatedAt: new Date().toISOString(),
      DaerahPasok: daerahPasok
    };

    // Upsert Master Trafo
    const existingIndex = masterList.findIndex((m) => m.TrafoID === trafoId);
    if (existingIndex >= 0) {
      masterList[existingIndex] = {
        ...masterList[existingIndex],
        ...newMaster,
        CreatedAt: masterList[existingIndex].CreatedAt, // retain created date
        UpdatedAt: new Date().toISOString()
      };
    } else {
      masterList.push(newMaster);
    }

    // Parse Siang Measurements if available
    const rsSiang = parseFloat(cells[13]) || 0;
    const rtSiang = parseFloat(cells[14]) || 0;
    const stSiang = parseFloat(cells[15]) || 0;
    const rnSiang = parseFloat(cells[16]) || 0;
    const snSiang = parseFloat(cells[17]) || 0;
    const tnSiang = parseFloat(cells[18]) || 0;

    const jurusansSiang: JurusanData[] = [];
    for (let j = 0; j < 10; j++) {
      const offset = 19 + j * 7;
      const rawR = cells[offset + 4]?.trim();
      const rawS = cells[offset + 5]?.trim();
      const rawT = cells[offset + 6]?.trim();

      jurusansSiang.push({
        r: parseFloat(cells[offset]) || 0,
        s: parseFloat(cells[offset + 1]) || 0,
        t: parseFloat(cells[offset + 2]) || 0,
        n: parseFloat(cells[offset + 3]) || 0,
        nh_r: rawR !== undefined && rawR !== '' ? (isNaN(parseFloat(rawR)) ? rawR : parseFloat(rawR)) : 0,
        nh_s: rawS !== undefined && rawS !== '' ? (isNaN(parseFloat(rawS)) ? rawS : parseFloat(rawS)) : 0,
        nh_t: rawT !== undefined && rawT !== '' ? (isNaN(parseFloat(rawT)) ? rawT : parseFloat(rawT)) : 0,
      });
    }

    const tglSiangRaw = cells[89]?.trim() || '';
    const jamSiangRaw = cells[90]?.trim() || '';
    const petugasSiang = cells[91]?.trim() || '';

    // If there's any voltage or current measured on siang fasa-jurusans, count it as a siang measurement
    const hasSiangMeasurements = rsSiang > 0 || rnSiang > 0 || jurusansSiang.some(j => j.r > 0 || j.s > 0 || j.t > 0);
    if (hasSiangMeasurements) {
      siangMap[trafoId] = {
        UkurID: `SIANG-${trafoId}`,
        TrafoID: trafoId,
        RS: rsSiang,
        RT: rtSiang,
        ST: stSiang,
        RN: rnSiang,
        SN: snSiang,
        TN: tnSiang,
        jurusans: jurusansSiang,
        TanggalUkur: tglSiangRaw && tglSiangRaw !== '1900-01-00' ? tglSiangRaw : new Date().toISOString().split('T')[0],
        JamUkur: jamSiangRaw && jamSiangRaw !== '00:00' ? jamSiangRaw : '12:00:00',
        NamaPetugas: petugasSiang && petugasSiang !== '0' ? petugasSiang : 'System Import',
      };
    }

    // Parse Malam Measurements if available
    const rsMalam = parseFloat(cells[92]) || 0;
    const rtMalam = parseFloat(cells[93]) || 0;
    const stMalam = parseFloat(cells[94]) || 0;
    const rnMalam = parseFloat(cells[95]) || 0;
    const snMalam = parseFloat(cells[96]) || 0;
    const tnMalam = parseFloat(cells[97]) || 0;

    const jurusansMalam: JurusanData[] = [];
    for (let j = 0; j < 10; j++) {
      const offset = 98 + j * 7;
      const rawR = cells[offset + 4]?.trim();
      const rawS = cells[offset + 5]?.trim();
      const rawT = cells[offset + 6]?.trim();

      jurusansMalam.push({
        r: parseFloat(cells[offset]) || 0,
        s: parseFloat(cells[offset + 1]) || 0,
        t: parseFloat(cells[offset + 2]) || 0,
        n: parseFloat(cells[offset + 3]) || 0,
        nh_r: rawR !== undefined && rawR !== '' ? (isNaN(parseFloat(rawR)) ? rawR : parseFloat(rawR)) : 0,
        nh_s: rawS !== undefined && rawS !== '' ? (isNaN(parseFloat(rawS)) ? rawS : parseFloat(rawS)) : 0,
        nh_t: rawT !== undefined && rawT !== '' ? (isNaN(parseFloat(rawT)) ? rawT : parseFloat(rawT)) : 0,
      });
    }

    const tglMalamRaw = cells[168]?.trim() || '';
    const jamMalamRaw = cells[169]?.trim() || '';
    const petugasMalam = cells[170]?.trim() || '';

    const hasMalamMeasurements = rsMalam > 0 || rnMalam > 0 || jurusansMalam.some(j => j.r > 0 || j.s > 0 || j.t > 0);
    if (hasMalamMeasurements) {
      malamMap[trafoId] = {
        UkurID: `MALAM-${trafoId}`,
        TrafoID: trafoId,
        RS: rsMalam,
        RT: rtMalam,
        ST: stMalam,
        RN: rnMalam,
        SN: snMalam,
        TN: tnMalam,
        jurusans: jurusansMalam,
        TanggalUkur: tglMalamRaw && tglMalamRaw !== '1900-01-00' ? tglMalamRaw : new Date().toISOString().split('T')[0],
        JamUkur: jamMalamRaw && jamMalamRaw !== '00:00' ? jamMalamRaw : '19:00:00',
        NamaPetugas: petugasMalam && petugasMalam !== '0' ? petugasMalam : 'System Import',
      };
    }

    importedCount++;
  });

  // Calculate Analisa for all master trafos
  const analisaMap: DatabaseState['analisa'] = {};
  masterList.forEach((m) => {
    analisaMap[m.TrafoID] = calculateAnalisa(m, siangMap[m.TrafoID] || null, malamMap[m.TrafoID] || null);
  });

  return {
    master: masterList,
    siang: siangMap,
    malam: malamMap,
    analisa: analisaMap,
    logs: logsList,
    gangguan: gangguanList
  };
}
