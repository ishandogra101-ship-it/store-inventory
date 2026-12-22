// Sample data. The company, people, suppliers and codes are all invented.
export const COMPANY = 'Tarnbeck Provisions';
export const WAREHOUSES = [
  { id: 'har', name: 'Harbour Street', short: 'Harbour St' },
  { id: 'mil', name: 'Mill Road', short: 'Mill Rd' },
  { id: 'nor', name: 'North Depot', short: 'North Depot' },
];
export const CATEGORIES = ['Cleaning', 'Kitchen', 'Maintenance', 'Office', 'Packaging', 'Safety'];

const SUPPLIERS = ['Ostrand Hygiene', 'Velmora Packaging', 'Drevik Tools', 'Halvane Workwear', 'Quillby Paper', 'Pellworth Catering'];
const PLACES = ['Main kitchen', 'Packing line 1', 'Packing line 2', 'Loading bay', 'Cold store', 'Workshop', 'Front office', 'Canteen'];
const STAFF = ['Mara K.', 'Jonas P.', 'Elif T.', 'Tom R.'];
const TAKERS = ['Anouk V.', 'Ben S.', 'Carla M.', 'Dario F.', 'Greta L.', 'Imran H.', 'Lotte B.', 'Piotr W.'];
const REASONS = {
  Cleaning: ['Daily cleaning', 'Deep clean', 'Spill in aisle', 'Weekly top-up'],
  Kitchen: ['Lunch service', 'Weekly top-up', 'New batch', 'Replacement'],
  Maintenance: ['Door repair', 'Conveyor repair', 'Planned service', 'Light replacement'],
  Office: ['Weekly top-up', 'New starter', 'Label run', 'Month-end'],
  Packaging: ['Morning orders', 'Afternoon orders', 'Weekend prep', 'Large order'],
  Safety: ['New starter', 'Replacement', 'Weekly top-up', 'Site visit'],
};

// name | unit | reorder level | Harbour, Mill, North ("-" = not kept there)
const RAW = {
  Cleaning: ['CL', 0, `
All-purpose cleaner 5 L|bottles|24|14,18,9
Bin liners 60 L|rolls|60|42,30,38
Bin liners 120 L|rolls|40|12,9,8
Blue paper roll|rolls|80|64,48,52
Degreaser 5 L|bottles|18|0,0,0
Dish soap 1 L|bottles|30|22,19,-
Floor cleaner 10 L|bottles|12|6,7,5
Hand soap refill|bags|36|28,-,20
Microfibre cloths|pieces|100|85,60,40
Mop heads|pieces|20|7,5,4
Sanitiser spray 750 ml|bottles|48|40,36,31
Scouring pads|pieces|60|55,40,-`],
  Kitchen: ['KI', 5, `
Baking parchment 40 cm|rolls|20|16,14,-
Cling film 45 cm|rolls|24|9,8,-
Chef cloths|pieces|60|44,38,-
Date labels|rolls|50|40,35,22
Foil trays 1 L|pieces|800|650,420,300
Gastro pans 1/2|pieces|15|12,9,-
Kitchen foil 45 cm|rolls|18|14,11,-
Piping bags|pieces|200|180,140,-
Probe wipes|packs|25|10,8,-
Squeeze bottles 500 ml|pieces|12|10,7,-
Thermometer batteries|packs|10|6,5,4
Vacuum bags 20 × 30|pieces|1000|900,750,400`],
  Maintenance: ['MA', 2, `
Bearing grease 400 g|pieces|8|-,5,6
Cable ties 200 mm|pieces|300|-,240,310
Cable ties 370 mm|pieces|200|-,130,45
Conveyor belt joiner|pieces|6|-,0,0
Door seal 2 m|pieces|10|4,6,5
Duct tape 50 mm|rolls|20|9,12,11
Fuse 13 A|pieces|40|-,35,28
Hex bolts M8 × 40|pieces|250|-,310,180
Hinge, heavy duty|pieces|12|-,4,5
LED tube 120 cm|pieces|24|15,10,18
Pallet jack wheel|pieces|8|2,3,4
Silicone sealant|pieces|15|5,8,7`],
  Office: ['OF', 4, `
A4 paper|packs|40|22,14,18
Ballpoint pens|pieces|50|48,30,25
Clipboards|pieces|10|8,5,6
Envelopes C5|pieces|200|260,-,-
Label printer ribbon|pieces|12|3,4,2
Marker pens, black|pieces|30|24,18,16
Notebooks A5|pieces|20|18,9,8
Paper clips|packs|10|9,4,4
Shipping labels 100 × 150|rolls|60|52,44,38
Staples 26/6|packs|10|8,5,-
Till rolls 80 mm|rolls|30|46,-,-
Whiteboard cleaner|bottles|5|4,3,-`],
  Packaging: ['PA', 1, `
Box 200 × 150 × 100|pieces|1200|900,1100,800
Box 300 × 200 × 150|pieces|1000|380,310,190
Box 400 × 300 × 200|pieces|800|520,480,410
Bubble wrap 50 cm|rolls|16|8,9,7
Compostable bowls 750 ml|pieces|2000|1400,1150,900
Compostable lids 750 ml|pieces|2000|650,500,420
Corner protectors|pieces|300|-,260,340
Cool packs 500 g|pieces|400|350,-,280
Insulated liners M|pieces|350|240,-,190
Packing tape 48 mm|rolls|72|60,55,48
Paper bags, large|pieces|1500|1300,950,-
Stretch film 500 mm|rolls|30|11,18,20`],
  Safety: ['SA', 3, `
Cut-resistant gloves M|pairs|30|18,16,14
Disposable aprons|pieces|400|380,260,-
Disposable gloves L|packs|60|21,17,12
Disposable gloves M|packs|60|44,39,28
Ear plugs|pairs|200|150,120,110
Eye wash 500 ml|bottles|9|4,3,4
First aid kit refill|packs|6|0,0,0
Hair nets|pieces|1000|850,600,-
Hi-vis vest L|pieces|15|9,6,8
Safety glasses|pieces|20|14,10,9
Shoe covers|pairs|300|260,180,-
Wet floor sign|pieces|6|4,3,3`],
};

// item name, warehouse, difference found, days ago
const MISMATCHES = [
  ['Microfibre cloths', 'mil', -8, 2], ['Hex bolts M8 × 40', 'nor', -25, 3],
  ['Packing tape 48 mm', 'har', -6, 1], ['Disposable gloves M', 'mil', 4, 4], ['A4 paper', 'nor', -3, 2],
];

function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const stepFor = n => n >= 500 ? 50 : n >= 100 ? 10 : n >= 40 ? 5 : 1;

export function makeSeed(now = Date.now()) {
  const r = rng(4207), pick = a => a[Math.floor(r() * a.length)];
  const suppliers = [...SUPPLIERS], places = [...PLACES];
  const items = [], moves = [], lastCounted = {}, counts = [];
  let n = 0;
  const at = daysAgo => {
    const d = new Date(now); d.setDate(d.getDate() - daysAgo);
    d.setHours(7 + Math.floor(r() * 9), Math.floor(r() * 60), 0, 0);
    if (d.getDay() === 0) d.setDate(d.getDate() - 1);
    return Math.min(d.getTime(), now - 60000 * (5 + Math.floor(r() * 50)));
  };
  for (const [category, [prefix, sup, text]] of Object.entries(RAW)) {
    text.trim().split('\n').forEach((line, i) => {
      const [name, unit, reorder, qty] = line.split('|');
      const item = { id: `i${++n}`, code: `${prefix}-${101 + i}`, name, unit, category, reorder: +reorder, supplier: suppliers[sup], stock: {} };
      qty.split(',').forEach((q, w) => { if (q !== '-') item.stock[WAREHOUSES[w].id] = +q; });
      items.push(item);
      const sites = Object.keys(item.stock), step = stepFor(item.reorder);
      for (const wh of sites) {
        let bal = item.stock[wh];
        const typical = Math.max(step, item.reorder / sites.length / 3);
        const days = [];
        for (let d = 1 + Math.floor(r() * 6); d < 42; d += 4 + Math.floor(r() * 6)) days.push(d);
        for (const d of days) {
          const q = Math.max(step, Math.round(typical * (0.5 + r()) / step) * step);
          const base = { id: `m${moves.length + 1}`, itemId: item.id, wh, at: at(d), by: pick(STAFF) };
          const lot = Math.round(typical * 3 / step) * step;
          if (bal >= lot && r() < 0.34) {
            bal -= lot;
            moves.push({ ...base, type: 'received', qty: lot, supplier: item.supplier, ref: `DN-${20400 + Math.floor(r() * 900)}` });
          } else if (bal >= step && r() < 0.06) {
            bal -= step;
            moves.push({ ...base, type: 'returned', qty: step, place: pick(places), note: 'Not used' });
          } else {
            bal += q;
            moves.push({ ...base, type: 'issued', qty: -q, place: pick(places), person: pick(TAKERS), note: pick(REASONS[category]) });
          }
        }
        lastCounted[`${item.id}|${wh}`] = at(5 + Math.floor(r() * 40));
      }
    });
  }
  moves.sort((a, b) => b.at - a.at);
  for (const [name, wh, diff, d] of MISMATCHES) {
    const item = items.find(i => i.name === name), t = at(d);
    const expected = item.stock[wh] - moves.filter(m => m.itemId === item.id && m.wh === wh && m.at > t).reduce((s, m) => s + m.qty, 0);
    counts.push({ id: `c${counts.length + 1}`, itemId: item.id, wh, expected, counted: expected + diff, at: t, by: pick(STAFF) });
    lastCounted[`${item.id}|${wh}`] = t;
  }
  return { version: 1, items, moves, counts, lastCounted, suppliers, places };
}
