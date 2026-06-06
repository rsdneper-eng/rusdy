import { MasterTrafo, PengukuranData, AnalisaTrafo } from '../types';

export function calculateAnalisa(
  master: MasterTrafo,
  siang: PengukuranData | null,
  malam: PengukuranData | null
): AnalisaTrafo {
  const cap = master.Kapasitas || 100;

  // I Nominal calculations
  const iNominal = (cap * 1000) / (400 * Math.sqrt(3));

  // We compute siang and malam indicators and select the larger loading
  const siangStats = siang ? computeSingleMeasurementStats(cap, siang, master) : null;
  const malamStats = malam ? computeSingleMeasurementStats(cap, malam, master) : null;

  // Decide which measurement serves as base
  let baseStats = siangStats;
  let isMalamSelected = false;

  if (siangStats && malamStats) {
    if (malamStats.PersenTotal > siangStats.PersenTotal) {
      baseStats = malamStats;
      isMalamSelected = true;
    }
  } else if (malamStats) {
    baseStats = malamStats;
    isMalamSelected = true;
  }

  const defaultAnalisa: AnalisaTrafo = {
    AnalisaID: `AN-${master.TrafoID}`,
    TrafoID: master.TrafoID,
    PersenR: 0,
    PersenS: 0,
    PersenT: 0,
    PersenTotal: 0,
    INominal: iNominal,
    JumlahFasa163: 0,
    PersenUnbalance: 0,
    LossesNetral: 0,
    LossesGround: 0,
    TotalLosses: 0,
    StatusPembebanan: 'Belum Terukur',
    RekomendasiKondisi: 'Belum ada data pengukuran siang maupun malam untuk gardu ini.',
    TanggalAnalisa: new Date().toISOString(),
  };

  if (!baseStats) {
    return defaultAnalisa;
  }

  // Determine Condition Status
  let status: AnalisaTrafo['StatusPembebanan'] = 'Belum Terukur';
  const totalLoad = baseStats.PersenTotal;

  // Logic:
  // Belum Terukur: totalLoad = 0
  // Unbalance: Selisih beban antar fasa > 15% (Max phase % - Min phase %)
  // Underload: Beban Total < 40%
  // Normal: Beban Total 40% - 79%
  // Overload: Beban Total 80% - 100%
  // Overblast: Beban Total > 100%
  const phaseDiff = Math.max(baseStats.PersenR, baseStats.PersenS, baseStats.PersenT) -
                    Math.min(baseStats.PersenR, baseStats.PersenS, baseStats.PersenT);

  if (totalLoad === 0) {
    status = 'Belum Terukur';
  } else if (phaseDiff > 15) {
    status = 'Unbalance';
  } else if (totalLoad < 40) {
    status = 'Underload';
  } else if (totalLoad >= 40 && totalLoad <= 79) {
    status = 'Normal';
  } else if (totalLoad >= 80 && totalLoad <= 100) {
    status = 'Overload';
  } else if (totalLoad > 100) {
    status = 'Overblast';
  }

  // Formulate technical recommendations based on status
  let rekomendasi = '';
  switch (status) {
    case 'Belum Terukur':
      rekomendasi = 'Segera lakukan pengukuran siang dan malam untuk analisa berkala.';
      break;
    case 'Underload':
      rekomendasi = 'Trafo masih berada di pembebanan rendah (<40%). Masih aman menerima penambahan beban pelanggan baru.';
      break;
    case 'Normal':
      rekomendasi = 'Pembebanan optimal (40% - 79%). Pertahankan kondisi ini dengan monitoring fasa secara rutin.';
      break;
    case 'Unbalance':
      rekomendasi = `Selisih beban fasa tinggi (${phaseDiff.toFixed(1)}% > 15%). Rekomendasi pemerataan beban (balancing fasa) pada jurusan aktif agar seimbang.`;
      break;
    case 'Overload':
      rekomendasi = `Trafo mendekati batas (80% - 100%). Rekomendasi pecah beban, mutasi trafo ke kapasitas lebih tinggi, atau penambahan gardu sisipan.`;
      break;
    case 'Overblast':
      rekomendasi = `Trafo kritis (>100%!). Kurangi beban sesegera mungkin, lakukan mutasi trafo kapasitas lebih besar, dan periksa kondisi suhu/NH fuse.`;
      break;
  }

  if (baseStats.JumlahFasa163 > 0) {
    rekomendasi += ` Ditemukan ${baseStats.JumlahFasa163} fasa pada jurusan yang arusnya melebihi 163A, harap periksa kondisi NH Fuse untuk mencegah Overheat.`;
  }

  return {
    AnalisaID: `AN-${master.TrafoID}`,
    TrafoID: master.TrafoID,
    PersenR: Number(baseStats.PersenR.toFixed(2)),
    PersenS: Number(baseStats.PersenS.toFixed(2)),
    PersenT: Number(baseStats.PersenT.toFixed(2)),
    PersenTotal: Number(totalLoad.toFixed(2)),
    INominal: Number(iNominal.toFixed(2)),
    JumlahFasa163: baseStats.JumlahFasa163,
    PersenUnbalance: Number(baseStats.PersenUnbalance.toFixed(2)),
    LossesNetral: Number(baseStats.LossesNetral.toFixed(2)),
    LossesGround: Number(baseStats.LossesGround.toFixed(2)),
    TotalLosses: Number((baseStats.LossesNetral + baseStats.LossesGround).toFixed(2)),
    StatusPembebanan: status,
    RekomendasiKondisi: rekomendasi,
    TanggalAnalisa: new Date().toISOString(),
  };
}

interface SingleMeasurementStats {
  PersenR: number;
  PersenS: number;
  PersenT: number;
  PersenTotal: number;
  JumlahFasa163: number;
  PersenUnbalance: number;
  LossesNetral: number;
  LossesGround: number;
}

function computeSingleMeasurementStats(
  capEnv: number,
  meas: PengukuranData,
  master: MasterTrafo
): SingleMeasurementStats {
  // Sum J1-R to J10-R for Beban Fasa R
  let bebanR = 0;
  let bebanS = 0;
  let bebanT = 0;
  let bebanN = 0;
  let fasa163 = 0;

  meas.jurusans.forEach((jur) => {
    bebanR += jur.r || 0;
    bebanS += jur.s || 0;
    bebanT += jur.t || 0;
    bebanN += jur.n || 0;

    if ((jur.r || 0) > 163) fasa163++;
    if ((jur.s || 0) > 163) fasa163++;
    if ((jur.t || 0) > 163) fasa163++;
  });

  // Beban kVA per fasa
  const kvaR = (bebanR * (meas.RN || 220)) / 1000;
  const kvaS = (bebanS * (meas.SN || 220)) / 1000;
  const kvaT = (bebanT * (meas.TN || 220)) / 1000;

  // Persentase per fasa
  const capPerPhase = capEnv / 3;
  const persenR = (kvaR / capPerPhase) * 100;
  const persenS = (kvaS / capPerPhase) * 100;
  const persenT = (kvaT / capPerPhase) * 100;

  // Persentase Total
  const avgVoltage = ((meas.RN || 220) + (meas.SN || 220) + (meas.TN || 220)) / 3;
  const sumI = bebanR + bebanS + bebanT;
  const persenTotal = (((sumI * avgVoltage) / 1000) / capEnv) * 100;

  // Arus Unbalance
  const avgI = sumI / 3;
  let persenUnbalance = 0;
  if (avgI > 0) {
    persenUnbalance = (
      (Math.abs((bebanR / avgI) - 1) +
       Math.abs((bebanS / avgI) - 1) +
       Math.abs((bebanT / avgI) - 1)) / 3
    ) * 100;
  }

  // Losses Netral (Watt)
  // Formula: (Total Arus Netral^2) * 0.6842 * 0.9 * 0.5
  const lossesNetral = (bebanN * bebanN) * 0.6842 * 0.9 * 0.5;

  // Losses Ground (Watt)
  // Formula: (Arus Ground^2) * Tahanan Ground * 0.9
  const groundCurrent = master.ArusGround || 0;
  const groundResistance = master.PentanahanGround || 0;
  const lossesGround = (groundCurrent * groundCurrent) * groundResistance * 0.9;

  return {
    PersenR: persenR,
    PersenS: persenS,
    PersenT: persenT,
    PersenTotal: persenTotal,
    JumlahFasa163: fasa163,
    PersenUnbalance: persenUnbalance,
    LossesNetral: lossesNetral,
    LossesGround: lossesGround,
  };
}

// Function to calculate Active Jurusan count for a given Capasitas group
export function countActiveJurusans(
  capGroup: number,
  masterList: MasterTrafo[],
  measurementsMap: { [trafoId: string]: PengukuranData }
): number {
  let count = 0;

  masterList.forEach((m) => {
    if (m.Kapasitas === capGroup) {
      const meas = measurementsMap[m.TrafoID];
      if (meas) {
        meas.jurusans.forEach((jur) => {
          // Jurusan dianggap aktif jika salah satu R / S / T > 1 Ampere
          if (jur.r > 1 || jur.s > 1 || jur.t > 1) {
            count++;
          }
        });
      }
    }
  });

  return count;
}
