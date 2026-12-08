/* SENJA CUP — config.js
   Constants, pitch geometry, clubs & players, cup ladder, commentary.
   Pure data: no code here touches the match state or the canvas. */
'use strict';

export const W = 768, H = 480;

// Pitch geometry (side-on / three-quarter). x = along the pitch,
// d = depth 0 (far touchline) .. 1 (near touchline).
export const PITCH = { x0: 52, x1: 716, top: 252, bot: 398 };
export const GOAL = { halfDepth: 0.16,        // goal mouth spans depth 0.34..0.66
               crossbarZ: 44,           // ball height (px) under the bar
               postR: 3.5 };
export const CLOCK_RATE = 30;                  // game-seconds per real second
export const HALF_LEN = 45 * 60;               // 45:00 per half, in game-seconds

// Clubs & players — named Indonesian sides (brief non-negotiable #2).
export const CLUBS = {
  home: { short: 'SENJA', full: 'SENJA FC', color: '#ff7a1a', dark: '#c85a00',
          trim: '#fff3d6', gkColor: '#ffd21a',
          players: [
            { name: 'Dedi',  num: 1,  role: 'GK',  home: [0.06, 0.50] },
            { name: 'Putra', num: 5,  role: 'DF',  home: [0.24, 0.22] },
            { name: 'Agus',  num: 4,  role: 'DF',  home: [0.24, 0.78] },
            { name: 'Seno',  num: 8,  role: 'MF',  home: [0.42, 0.50] },
            { name: 'Fajar', num: 7,  role: 'MF',  home: [0.46, 0.20] },
            { name: 'Bima',  num: 10, role: 'MF',  home: [0.46, 0.80] },
            { name: 'Rian',  num: 9,  role: 'ST',  home: [0.62, 0.50] },
          ]},
  away: { short: 'KPG', full: 'KAMPUNG UTD', color: '#0f9d8f', dark: '#087a6e',
          trim: '#eafffb', gkColor: '#ff3d71',
          players: [
            { name: 'Yusuf', num: 1,  role: 'GK',  home: [0.94, 0.50] },
            { name: 'Slamet',num: 4,  role: 'DF',  home: [0.76, 0.22] },
            { name: 'Andi',  num: 8,  role: 'DF',  home: [0.76, 0.78] },
            { name: 'Rizky', num: 5,  role: 'MF',  home: [0.58, 0.50] },
            { name: 'Joko',  num: 7,  role: 'MF',  home: [0.54, 0.20] },
            { name: 'Eko',   num: 10, role: 'MF',  home: [0.54, 0.80] },
            { name: 'Budi',  num: 9,  role: 'ST',  home: [0.38, 0.50] },
          ]},
};

// Cup ladder: QF -> SF -> F. Opponents are real named kampung clubs.
// Note: the SF/F squads mirror the away squad's shape (same roles and
// home spots, different shirt and name) so the ladder plays identically
// in structure while each round reads as a different club.
export const LADDER = [
  { round: 'QF', label: 'PEREMPAT FINAL', opp: 'away', oppName: 'KAMPUNG UTD' },
  { round: 'SF', label: 'SEMI FINAL',     opp: 'sf',   oppName: 'BAMBU RUNCING FC' },
  { round: 'F',  label: 'FINAL',          opp: 'f',    oppName: 'MERAPI ROVERS' },
];
export const LADDER_OPP = {
  sf: { short: 'BMB', full: 'BAMBU RUNCING FC', color: '#7a4fd0', dark: '#5a34a3',
        trim: '#f2eaff', gkColor: '#ffd21a',
        players: [
          { name: 'Yusuf', num: 1, role: 'GK', home: [0.94, 0.50] },
          { name: 'Slamet',num: 4, role: 'DF', home: [0.76, 0.22] },
          { name: 'Andi',  num: 8, role: 'DF', home: [0.76, 0.78] },
          { name: 'Rizky', num: 5, role: 'MF', home: [0.58, 0.50] },
          { name: 'Joko',  num: 7, role: 'MF', home: [0.54, 0.20] },
          { name: 'Eko',   num: 10, role: 'MF', home: [0.54, 0.80] },
          { name: 'Budi',  num: 9, role: 'ST', home: [0.38, 0.50] },
        ]},
  f: { short: 'MRP', full: 'MERAPI ROVERS', color: '#d21f3c', dark: '#9c1228',
       trim: '#ffe9ec', gkColor: '#ffd21a',
       players: [
         { name: 'Yusuf', num: 1, role: 'GK', home: [0.94, 0.50] },
         { name: 'Slamet',num: 4, role: 'DF', home: [0.76, 0.22] },
         { name: 'Andi',  num: 8, role: 'DF', home: [0.76, 0.78] },
         { name: 'Rizky', num: 5, role: 'MF', home: [0.58, 0.50] },
         { name: 'Joko',  num: 7, role: 'MF', home: [0.54, 0.20] },
         { name: 'Eko',   num: 10, role: 'MF', home: [0.54, 0.80] },
         { name: 'Budi',  num: 9, role: 'ST', home: [0.38, 0.50] },
       ]},
};

// Commentary lines — the broadcast ticker speaks like a kampung radio.
export const CHEER_LINES = [
  'Penonton di bangku bambu bersorak!', 'Sorakan dari pinggir lapangan!',
  'Suara bedug dari warung kopi!', 'Anak-anak di pagar ikut berteriak!',
];
export const COMMENTARY = {
  kickoff: ['Peluit dibunyikan — SENJA CUP dimulai!', 'Bola bergulir di tanah lapang Senja!'],
  pass:    ['{p} mengalirkan bola ke {q}.', '{p} oper pendek, rapi.', '{p} cari ruang, bola ke {q}.'],
  through: ['{p} menusuk! Terobosan ke {q}!', 'Umpan terobosan — {q} lari mengejar!'],
  shoot:   ['{p} MENEMBAK! Bola melengkung!', 'Tendangan keras {p} — kiper bersiap!'],
  save:    ['DITEPIS! {gk} terbang menyelamatkan gawang!', 'Penyelamatan gemilang {gk}!'],
  post:    ['KENA TIANG! Bola memantul keluar!', 'Denting tiang gawang — nyaris!'],
  goal:    ['GOOOL! {p} membobol gawang!', '{p} mencetak gol! Lapangan bergemuruh!'],
  tackle:  ['{p} merebut bola!', 'Tekel bersih dari {p}!'],
  half:    ['Babak pertama usai — istirahat sejenak.', 'Peluit turun minum dibunyikan.'],
  full:    ['Peluit panjang! Pertandingan selesai.', 'Wasit meniup peluit akhir!'],
};
