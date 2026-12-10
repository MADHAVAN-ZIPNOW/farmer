// Demo accounts and records used by `npm run seed:demo` and described in docs/demo-script.md.
// All three farmers share one sign-in phrase so a presenter has only one thing to remember.
export const DEMO_LOGIN_PHRASE = 'Harvest-Demo-2026';

export const DEMO_FARMERS = [
  {
    email: 'gurpreet.demo@farmerapp.test',
    region: 'punjab',
    records: [
      { crop: 'wheat', productionQuantity: 45, productionUnit: 'quintal', landSize: 4, landUnit: 'acre', income: 98000,
        fertilizers: ['urea', 'dap'], problems: ['yellow rust'], notes: 'Sprayed at first sign of stripes on the leaves.' },
      { crop: 'rice', productionQuantity: 70, productionUnit: 'quintal', landSize: 5, landUnit: 'acre', income: 142000,
        fertilizers: ['urea'], problems: ['drought'], notes: 'Rain came late; two extra irrigations were needed.' },
    ],
  },
  {
    email: 'sunita.demo@farmerapp.test',
    region: 'maharashtra',
    records: [
      { crop: 'soybean', productionQuantity: 18, productionUnit: 'quintal', landSize: 2, landUnit: 'hectare', income: 81000,
        fertilizers: ['dap', 'compost'], problems: ['stem fly'], notes: 'Neem cake at sowing reduced stem fly damage.' },
      { crop: 'tomato', productionQuantity: 3200, productionUnit: 'kg', landSize: 1, landUnit: 'acre', income: 64000,
        fertilizers: ['compost'], problems: ['leaf curl'], notes: 'Yellow sticky traps kept whitefly numbers low.' },
    ],
  },
  {
    email: 'rajesh.demo@farmerapp.test',
    region: 'karnataka',
    records: [
      { crop: 'maize', productionQuantity: 30, productionUnit: 'quintal', landSize: 3, landUnit: 'acre', income: 66000,
        fertilizers: ['urea', 'compost'], problems: ['fall armyworm', 'drought'], notes: 'Mulching held soil moisture through a dry spell.' },
    ],
  },
];

export const DEMO_POSTS = [
  { title: 'Neem oil spray instead of chemical pesticide for leaf curl', problem: 'leaf curl', replaces: 'pesticide', crop: 'tomato',
    description: 'Mix 5 ml of neem oil and a few drops of mild soap in a litre of water. Spray in the evening every 7 days.' },
  { title: 'Compost tea in place of urea top dressing', problem: 'low yield', replaces: 'fertilizer', crop: 'wheat',
    description: 'Ferment well-rotted compost in water for three days, dilute one to ten and apply near the roots at tillering.' },
];

export const DEMO_HISTORY = [
  { type: 'lesson', title: 'Why my grandfather never planted rice before the second rain', crop: 'rice', year: 1985,
    description: 'Early sowing lost seedlings to dry spells twice. The family waited for the second rain from then on.',
    rememberedBy: 'Gurpreet' },
];
