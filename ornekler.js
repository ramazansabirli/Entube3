// Kurgusal örnek hastalar. Beklenen karar tests/olgular.mjs içinde sınanır.
export const FOTOLAR = ['ornek/anamnez.jpg', 'ornek/kan-gazi.jpg'];
export const ORNEKLER = [
  {
    t: 'KOAH alevlenmesi, pH 7,28', bekle: 'NIV',
    c: { age: 68, sex: 'E', h: 172, w: 80, SBP: 145, DBP: 85, HR: 108, RR: 30, SpO2: 87, GCS: 15, dev: 'NC', flow: 2, sample: 'a', pH: 7.28, pco2: 66, po2: 54, hco3: 30, lac: 1.6, K: 4.4, dx: ['copd'], F: ['distress'] },
  },
  {
    t: 'Akciğer ödemi, SpO₂ %84', bekle: 'NIV',
    c: { age: 74, sex: 'K', h: 160, w: 72, SBP: 190, DBP: 105, HR: 116, RR: 36, SpO2: 84, GCS: 15, dev: 'SM', flow: 8, sample: 'a', pH: 7.37, pco2: 38, po2: 52, hco3: 21.5, lac: 2.4, dx: ['acpe'], F: ['distress', 'bilat'] },
  },
  {
    t: 'Pnömoni, HFNO’ya rağmen kötüleşiyor', bekle: 'ETT',
    c: { age: 58, sex: 'E', h: 178, w: 85, SBP: 96, DBP: 54, HR: 128, RR: 40, SpO2: 86, GCS: 14, dev: 'HFNO', flow: 60, fio2: 0.9, min: 120, sample: 'a', pH: 7.31, pco2: 40, po2: 54, hco3: 19.6, lac: 3.6, K: 4.1, dx: ['pneumonia', 'sepsis'], F: ['distress', 'bilat'] },
  },
  {
    t: 'Kafa travması, GKS 6', bekle: 'ETT_NOW',
    c: { age: 31, sex: 'E', h: 180, w: 78, SBP: 150, DBP: 90, HR: 64, RR: 12, SpO2: 95, GCS: 6, dev: 'NRB', flow: 15, sample: 'a', pH: 7.33, pco2: 48, po2: 128, hco3: 24.7, lac: 2.1, glu: 138, dx: ['brain', 'trauma'], F: ['hernia'] },
  },
  {
    t: 'Diyabetik ketoasidoz, solunum 34', bekle: 'WATCH',
    c: { age: 26, sex: 'K', h: 165, w: 58, SBP: 108, DBP: 66, HR: 124, RR: 34, SpO2: 99, GCS: 15, dev: 'RA', sample: 'a', pH: 7.02, pco2: 14, po2: 118, hco3: 3.5, lac: 2.2, K: 5.7, Na: 131, Cl: 98, glu: 486, dx: ['dka'], F: [] },
  },
];
