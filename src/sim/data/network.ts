// The network every nation defends (B6.2): 7 machines, one-way links, 4 entry points.
// `depth` and `offset` are layout hints for the renderer; the sim only uses ids, links and values.

import type { AttackTechKey, NodeId } from '../types';

export type NodeIcon = 'mail' | 'server' | 'laptop' | 'key' | 'star';

export interface NodeDef {
  id: NodeId;
  name: string;
  /** 0 = edge of the network, 1 = deepest. */
  depth: number;
  /** Sideways spread. */
  offset: number;
  /** How valuable the machine is to an attacker. */
  value: number;
  entry: boolean;
  icon: NodeIcon;
  /** Show a text label under the machine. */
  labeled: boolean;
}

export const NODES: Record<NodeId, NodeDef> = {
  mail: {
    id: 'mail',
    name: 'Mail',
    depth: 0,
    offset: -1.8,
    value: 1,
    entry: true,
    icon: 'mail',
    labeled: false,
  },
  web: {
    id: 'web',
    name: 'Web server',
    depth: 0,
    offset: -0.6,
    value: 1,
    entry: true,
    icon: 'server',
    labeled: false,
  },
  lap1: {
    id: 'lap1',
    name: 'Laptop',
    depth: 0,
    offset: 0.6,
    value: 1,
    entry: true,
    icon: 'laptop',
    labeled: false,
  },
  lap2: {
    id: 'lap2',
    name: 'Laptop',
    depth: 0,
    offset: 1.8,
    value: 1,
    entry: true,
    icon: 'laptop',
    labeled: false,
  },
  file: {
    id: 'file',
    name: 'File server',
    depth: 0.42,
    offset: 0,
    value: 2,
    entry: false,
    icon: 'server',
    labeled: true,
  },
  dc: {
    id: 'dc',
    name: 'Domain ctrl',
    depth: 0.7,
    offset: -0.9,
    value: 3,
    entry: false,
    icon: 'key',
    labeled: true,
  },
  db: {
    id: 'db',
    name: 'Crown jewels',
    depth: 0.95,
    offset: 0.8,
    value: 4,
    entry: false,
    icon: 'star',
    labeled: true,
  },
};

export const NODE_IDS = Object.keys(NODES) as NodeId[];

/** Where the honeypot decoy is drawn (layout hint). */
export const HONEYPOT_DECOY = {
  desktop: { depth: 0.24, offset: 3 },
  phone: { depth: 0.25, offset: -2.3 },
};

/** One-way links: an attacker moves from the key to the machines in its list (deeper). */
export const LINKS: Partial<Record<NodeId, NodeId[]>> = {
  mail: ['lap1', 'lap2'],
  web: ['file'],
  lap1: ['file', 'dc'],
  lap2: ['file'],
  file: ['dc', 'db'],
  dc: ['db'],
};

/** Which entry techniques work on which entry machine. */
export const ENTRY_TECHS_BY_NODE: Partial<Record<NodeId, AttackTechKey[]>> = {
  mail: ['phish', 'spray', 'supply'],
  web: ['exploit', 'spray', 'supply'],
  lap1: ['phish', 'spray', 'supply'],
  lap2: ['phish', 'spray'],
};

export const ENTRY_NODES = NODE_IDS.filter((id) => NODES[id].entry);

/** Machines reachable from `node`. While `segmented`, the file server -> crown jewels link is cut. */
export function neighbors(node: NodeId, segmented: boolean): NodeId[] {
  const next = LINKS[node] ?? [];
  return next.filter((to) => !(segmented && node === 'file' && to === 'db'));
}
