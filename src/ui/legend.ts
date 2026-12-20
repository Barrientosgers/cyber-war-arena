// "How to read the battlefield": the machine icons and what each ring label means.
// Static content, drawn once.

const ICONS: { name: string; what: string; svg: string }[] = [
  {
    name: 'Mail',
    what: 'An entry point: email arrives here.',
    svg: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M3 6l9 7 9-7"/>',
  },
  {
    name: 'Server',
    what: 'Web and file servers.',
    svg: '<rect x="5" y="3" width="14" height="7" rx="1"/><rect x="5" y="14" width="14" height="7" rx="1"/>',
  },
  {
    name: 'Laptop',
    what: 'An employee machine, another way in.',
    svg: '<rect x="5" y="5" width="14" height="10" rx="1"/><path d="M2 19h20"/>',
  },
  {
    name: 'Key',
    what: 'The domain controller: it controls who can log in.',
    svg: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4"/>',
  },
  {
    name: 'Star',
    what: 'The crown jewels: the data everyone wants.',
    svg: '<path d="M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.3L12 17.8 5.7 21.5l1.7-7.3L2 9.5l7.1-.6z" fill="currentColor"/>',
  },
];

const RINGS: [string, string][] = [
  ['TRAPPED', 'An attacker hit a honeypot decoy.'],
  ['DETECTED', 'A defender noticed an attack.'],
  ['BLINDED', 'Defense evasion switched off some monitoring.'],
  ['ANCHORED', 'An attacker planted persistence.'],
  ['RESTORED', 'Backups beat ransomware.'],
  ['SEGMENTED', 'The file server link to the crown jewels was cut.'],
  ['HUNTING', 'A defender is searching for intruders.'],
  ['INTEL SHARED', 'An ally passed on threat intelligence.'],
];

const OTHER: [string, string][] = [
  ['Glowing packets', 'are attacks in flight, labeled with the technique.'],
  ['A filled machine', 'is held by the attacker of that color.'],
  ['White arcs', 'around a machine show how hardened it is.'],
  ['Hexagons', 'are honeypots: decoys that trap attackers.'],
  ['A red cut', 'means the defender segmented its network.'],
  ['A dashed line', 'between nations is an alliance sharing threat intel.'],
  ['Letter badges', 'A, E and N show which nation owns or holds a machine.'],
];

export function renderLegend(root: HTMLElement): void {
  const icons = ICONS.map(
    (i) =>
      `<span class="leg-item"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${i.svg}</svg><span><b>${i.name}.</b> ${i.what}</span></span>`,
  ).join('');
  const rings = RINGS.map(([label, what]) => `<span><b>${label}:</b> ${what}</span>`).join('');
  const other = OTHER.map(([what, text]) => `<span><b>${what}</b> ${text}</span>`).join('');
  root.innerHTML = `<div class="lab">Machines</div><div class="leg">${icons}</div>
    <div class="lab">Ring labels</div><div class="leg">${rings}</div>
    <div class="lab">Everything else</div><div class="leg">${other}</div>`;
}
