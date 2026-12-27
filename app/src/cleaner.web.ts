const names = ['beach', 'food', 'screenshot', 'hills', 'poster', 'train'];
const f = (n: number, dir: string, ext: string, kind: string, mb: number) => Array.from({ length: n }, (_, i) => ({
  path: `/s/${dir}/${i}_${names[(i * 5 + 2) % 6]}.${ext}`, name: `${dir}_${412 + i * 7}.${ext}`, size: (mb + (i % 5)) * 1e6, modified: 1775900000000 - i * 9e8, kind }));
const d: any = { free: 42e9, total: 256e9, kept: 6212,
  folders: [['Camera', 6120, 38e9], ['WhatsApp Video', 640, 12e9], ['Download', 286, 5.4e9], ['WhatsApp Images', 4200, 3.1e9], ['Screenshots', 1340, 2.9e9]].map(([name, count, size], i) => ({ path: '/s/' + name, name, count, size, choice: location.search.includes('setup') ? null : i ? 'CLEAN' : 'KEEP', previews: [0, 1, 2].map((k) => `/s/${name}/${names[(i + k) % 6]}.jpg`) })),
  jobs: [{ name: 'Screenshots', safe: false, files: f(134, 'Screenshot', 'png', 'PHOTO', 2) }, { name: 'WhatsApp videos', safe: false, files: f(64, 'VID', 'mp4', 'VIDEO', 18) }, { name: 'Exact copies', safe: true, files: f(31, 'IMG', 'jpg', 'PHOTO', 4) }, { name: 'PDFs', safe: false, files: f(9, 'DOC', 'pdf', 'DOCUMENT', 1) }], bin: [] };
let id = 1; let acts: string[] = [];
const bin = (x: any) => d.bin.push({ id: id++, name: x.split('/').pop(), path: x, size: 3e6, kind: 'PHOTO' });
export const native: any = { hasAccess: () => !location.search.includes('ask'), askAccess() {}, openUpdater: () => false, openFile: () => true, load: async () => JSON.stringify(d), bin: async () => JSON.stringify(d.bin),
  setFolder: async () => {}, keep: async () => { acts.push('k'); return null; }, toDelete: async (p: string) => { bin(p); acts.push('d'); return true; },
  manyToDelete: async (j: string) => JSON.parse(j).map((x: any) => (bin(x.path), x.path)), undo: async () => { if (acts.pop() === 'd') d.bin.pop(); return true; },
  putBack: async (n: number) => { d.bin = d.bin.filter((b: any) => b.id !== n); return true; }, emptyBin: async () => { d.bin = []; return 1; },
  preview: async (p: string) => ({ uri: p.endsWith('pdf') ? null : `/pics/${names.find((n) => p.includes(n)) ?? 'hills'}.svg`, risk: null }) };
