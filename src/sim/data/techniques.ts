// The 12 techniques (B6.3). Each is an abstract game move with a base success chance.
// `how` and `det` are copied word for word from the prototype. `learn` is the Learn page text:
// plain-English and defensive. It explains WHAT a technique is and how defenders stop it,
// never how to do it for real.

import type { AttackTechKey, TechKey, TechStage } from '../types';

export interface Technique {
  key: TechKey;
  name: string;
  /** Real MITRE ATT&CK technique ID. */
  mitre: string;
  stage: TechStage;
  /** Base success chance before the defender's defense is applied. */
  base: number;
  how: string;
  det: string;
  learn: string;
}

export const TECHNIQUES: Record<TechKey, Technique> = {
  phish: {
    key: 'phish',
    name: 'Phishing',
    mitre: 'T1566',
    stage: 'entry',
    base: 0.45,
    how: 'a fake email tricks an employee into opening a malicious attachment',
    det: 'Email filters and staff who report suspicious messages catch this.',
    learn:
      'Phishing is one of the most common ways into a network. The message looks legitimate and pushes a person to open a file or click a link. Email filtering, staff training and an easy "report this message" button all reduce the risk.',
  },
  exploit: {
    key: 'exploit',
    name: 'Exploit public app',
    mitre: 'T1190',
    stage: 'entry',
    base: 0.35,
    how: 'it hits an unpatched weakness in an internet-facing app',
    det: 'Fast patching and a web application firewall shut this down.',
    learn:
      'Anything reachable from the internet, such as a website or a VPN, can have a known weakness. Attackers look for systems that have not installed the fix yet. Applying updates quickly and putting a web application firewall in front of public apps closes most of this door.',
  },
  spray: {
    key: 'spray',
    name: 'Password spraying',
    mitre: 'T1110',
    stage: 'entry',
    base: 0.3,
    how: 'it tries a few common passwords across many accounts',
    det: 'Multi-factor authentication stops spraying cold.',
    learn:
      'Instead of guessing many passwords for one account, spraying tries one or two very common passwords on many accounts, so no single account locks out. Multi-factor authentication and alerts on many failed logins are the standard defenses.',
  },
  supply: {
    key: 'supply',
    name: 'Supply chain',
    mitre: 'T1195',
    stage: 'entry',
    base: 0.3,
    how: 'it hides inside a trusted software update the victim installs',
    det: 'Verifying signed updates and watching vendors catches this.',
    learn:
      'Here the attacker compromises something the victim already trusts, like a software vendor, so the harmful code arrives looking like a normal update. Defenders verify digital signatures, limit what updates can do, and keep an inventory of the software they depend on.',
  },
  creds: {
    key: 'creds',
    name: 'Credential dumping',
    mitre: 'T1003',
    stage: 'lateral',
    base: 0.45,
    how: 'it pulls saved passwords out of a machine’s memory',
    det: 'Defenders watch for tools touching the login process memory.',
    learn:
      'Once inside one machine, an attacker looks for passwords or tokens stored there so they can sign in to other machines. Protecting the login process, limiting administrator accounts and monitoring for unusual access to credential storage make this much harder.',
  },
  pth: {
    key: 'pth',
    name: 'Pass-the-hash',
    mitre: 'T1550',
    stage: 'lateral',
    base: 0.4,
    how: 'it reuses a stolen password hash to log into other machines',
    det: 'Odd machine-to-machine logins give this away.',
    learn:
      'Some systems accept a stored scrambled form of a password (a hash) as proof of identity, so a stolen hash works like the password itself. Unique local admin passwords, restricted network logins and alerts on unusual machine-to-machine sign-ins limit the damage.',
  },
  privesc: {
    key: 'privesc',
    name: 'Privilege escalation',
    mitre: 'T1068',
    stage: 'lateral',
    base: 0.35,
    how: 'it turns a normal account into an administrator',
    det: 'Least-privilege accounts and new-admin alerts catch this.',
    learn:
      'A normal user account has limited power. Privilege escalation is any way of gaining more, up to full administrator rights. Giving people only the access they need (least privilege), patching, and alerting when a new admin appears keep it contained.',
  },
  evade: {
    key: 'evade',
    name: 'Defense evasion',
    mitre: 'T1562',
    stage: 'utility',
    base: 0.4,
    how: 'it quietly switches off part of the victim’s security monitoring',
    det: 'Alerts when security tools stop reporting catch this.',
    learn:
      'Attackers who get in often try to blind the defenders by disabling or tampering with security tools. A monitoring tool that suddenly goes silent is itself a warning sign, so defenders alert on missing logs and protect their tools from being turned off.',
  },
  persist: {
    key: 'persist',
    name: 'Persistence',
    mitre: 'T1053',
    stage: 'utility',
    base: 0.5,
    how: 'it plants a scheduled task so the attacker survives being kicked out once',
    det: 'Auditing new scheduled tasks and startup items finds it.',
    learn:
      'Persistence is how an attacker keeps access after a reboot or after being noticed, for example by adding something that runs automatically. When defenders remove an intruder they must also look for these hidden return paths, by auditing scheduled tasks and startup items.',
  },
  zeroday: {
    key: 'zeroday',
    name: 'Zero-day',
    mitre: 'T1203',
    stage: 'special',
    base: 0.9,
    how: 'it uses a weakness nobody knew existed, so no defense is ready',
    det: 'Almost nothing stops a zero-day. Behavior monitoring sometimes notices the aftermath.',
    learn:
      'A zero-day is a weakness the software maker does not know about yet, so there is no fix to install. They are rare and valuable, and once one is seen it gets patched. Defenders rely on layers: segmentation, least privilege and behavior monitoring limit what a surprise can reach.',
  },
  exfil: {
    key: 'exfil',
    name: 'Exfiltration',
    mitre: 'T1041',
    stage: 'exfil',
    base: 0.5,
    how: 'it copies the data out, hidden in normal-looking traffic',
    det: 'Alerts on big outbound transfers catch exfiltration.',
    learn:
      'Exfiltration is the theft step: valuable data is copied out of the network. It often hides inside ordinary-looking traffic. Defenders watch for unusual outbound volume or destinations and limit which systems may send data out at all.',
  },
  ransom: {
    key: 'ransom',
    name: 'Ransomware',
    mitre: 'T1486',
    stage: 'exfil',
    base: 0.45,
    how: 'it encrypts the crown jewels and demands payment',
    det: 'Offline backups make ransomware useless: just restore.',
    learn:
      'Ransomware locks a victim’s files and demands payment to unlock them. The strongest defense is a tested, offline backup, because then there is nothing to pay for. Segmentation and fast detection also limit how much can be locked.',
  },
};

export const TECH_KEYS = Object.keys(TECHNIQUES) as TechKey[];

/** All techniques except the zero-day (the "normal attack pool"). */
export const ATTACK_TECHS = TECH_KEYS.filter((k): k is AttackTechKey => k !== 'zeroday');

/** Non-utility attack techniques: used for favorites, "softness" and patch priorities. */
export const FAVORITE_TECHS = ATTACK_TECHS.filter((k) => TECHNIQUES[k].stage !== 'utility');

export const ENTRY_TECHS = ATTACK_TECHS.filter((k) => TECHNIQUES[k].stage === 'entry');

export function mitreUrl(key: TechKey): string {
  return `https://attack.mitre.org/techniques/${TECHNIQUES[key].mitre}/`;
}
