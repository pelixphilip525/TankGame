import { create } from 'zustand';
import { creditGems, debitGems, upgradeFirepower as applyUpgrade } from '../game/rules';

export type AbilityId = 'shield' | 'boost' | 'missile' | 'repair';

export interface LeaderboardEntry {
  id: string;
  name: string;
  kills: number;
  team: 'blue' | 'red';
  isPlayer?: boolean;
  isAi?: boolean;
}

export interface ChatMessage {
  id: string;
  author: string;
  text: string;
  time: string;
  team?: 'blue' | 'red';
}

export interface MinimapTank {
  id: string;
  x: number;
  z: number;
  yaw: number;
  team: 'blue' | 'red';
  isPlayer?: boolean;
}

export interface AbilityState {
  charges: number;
  maxCharges: number;
  cooldown: number;
  maxCooldown: number;
}

export interface OpticTarget {
  name: string;
  range: number;
  x: number;
  y: number;
}

export interface OpticSightState {
  heading: number;
  range: number;
  reload: number;
  reloadMax: number;
  speed: number;
  kills: number;
  target: OpticTarget | null;
  aimPoint: { x: number; y: number } | null;
  onTarget: boolean;
}

interface GameState {
  username: string;
  level: number;
  xp: number;
  xpToNext: number;
  gems: number;
  walletConnected: boolean;
  walletAddress: string | null;
  blueScore: number;
  redScore: number;
  matchTimeLeft: number;
  firepowerLevel: number;
  upgradeCost: number;
  leaderboard: LeaderboardEntry[];
  chat: ChatMessage[];
  minimapTanks: MinimapTank[];
  abilities: Record<AbilityId, AbilityState>;
  gemShopOpen: boolean;
  toast: string | null;
  matchEnded: boolean;
  matchWinner: 'blue' | 'red' | 'draw' | null;
  rematchNonce: number;
  playerHealth: number;
  playerMaxHealth: number;
  joystick: { x: number; y: number };
  abilityRequest: AbilityId | null;
  fireRequest: boolean;
  boostHeld: boolean;
  opticZoom: number;
  opticSight: OpticSightState;

  setMatchTimeLeft: (t: number) => void;
  setScores: (blue: number, red: number) => void;
  setLeaderboard: (entries: LeaderboardEntry[]) => void;
  setMinimapTanks: (tanks: MinimapTank[]) => void;
  setPlayerHealth: (health: number, max: number) => void;
  addChat: (author: string, text: string, team?: 'blue' | 'red') => void;
  sendChat: (text: string) => void;
  addXp: (amount: number) => void;
  addGems: (amount: number) => void;
  spendGems: (amount: number) => boolean;
  upgradeFirepower: () => boolean;
  setGemShopOpen: (open: boolean) => void;
  connectWallet: () => void;
  disconnectWallet: () => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
  setJoystick: (x: number, y: number) => void;
  requestAbility: (id: AbilityId) => void;
  clearAbilityRequest: () => void;
  setAbilityState: (id: AbilityId, state: Partial<AbilityState>) => void;
  setBoostHeld: (held: boolean) => void;
  setOpticZoom: (level: number) => void;
  setOpticSight: (sight: OpticSightState) => void;
  requestFire: () => void;
  clearFireRequest: () => void;
  buyGemPackage: (gems: number) => void;
  endMatch: (winner: 'blue' | 'red' | 'draw') => void;
  beginMatch: () => void;
  requestRematch: () => void;
}

let chatSeq = 1;

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const useGameStore = create<GameState>((set, get) => ({
  username: 'TankMaster77',
  level: 5,
  xp: 720,
  xpToNext: 1000,
  gems: 245,
  walletConnected: false,
  walletAddress: null,
  blueScore: 0,
  redScore: 0,
  matchTimeLeft: 155,
  firepowerLevel: 2,
  upgradeCost: 100,
  leaderboard: [
    { id: 'p1', name: 'TankMaster77', kills: 0, team: 'blue', isPlayer: true },
    { id: 'ai1', name: 'RogueAce', kills: 0, team: 'red', isAi: true },
    { id: 'ai2', name: 'DarkKnight', kills: 0, team: 'red', isAi: true },
    { id: 'ai5', name: 'NightWolf', kills: 0, team: 'red', isAi: true },
    { id: 'ai3', name: 'BlazeRider', kills: 0, team: 'blue', isAi: true },
    { id: 'ai4', name: 'IronFist', kills: 0, team: 'blue', isAi: true },
  ],
  chat: [
    { id: 'c1', author: 'BlazeRider', text: 'Nice shot!', time: '02:31', team: 'blue' },
    { id: 'c2', author: 'TankMaster77', text: 'GG!', time: '02:32', team: 'blue' },
    { id: 'c3', author: 'IronFist', text: 'Need backup!', time: '02:33', team: 'red' },
  ],
  minimapTanks: [],
  abilities: {
    shield: { charges: 3, maxCharges: 3, cooldown: 0, maxCooldown: 8 },
    boost: { charges: 3, maxCharges: 3, cooldown: 0, maxCooldown: 5 },
    missile: { charges: 2, maxCharges: 2, cooldown: 0, maxCooldown: 10 },
    repair: { charges: 2, maxCharges: 2, cooldown: 0, maxCooldown: 12 },
  },
  gemShopOpen: false,
  toast: null,
  playerHealth: 100,
  playerMaxHealth: 100,
  joystick: { x: 0, y: 0 },
  abilityRequest: null,
  fireRequest: false,
  boostHeld: false,
  opticZoom: 0,
  opticSight: { heading: 0, range: 0, reload: 0, reloadMax: 1.2, speed: 0, kills: 0, target: null, aimPoint: null, onTarget: false },
  matchEnded: false,
  matchWinner: null,
  rematchNonce: 0,

  setMatchTimeLeft: (t) => set({ matchTimeLeft: t }),
  setScores: (blue, red) => set({ blueScore: blue, redScore: red }),
  setLeaderboard: (entries) => set({ leaderboard: entries }),
  setMinimapTanks: (tanks) => set({ minimapTanks: tanks }),
  setPlayerHealth: (health, max) => set({ playerHealth: health, playerMaxHealth: max }),

  addChat: (author, text, team) =>
    set((s) => ({
      chat: [
        ...s.chat.slice(-40),
        { id: `c-${chatSeq++}`, author, text, time: nowTime(), team },
      ],
    })),

  sendChat: (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    get().addChat(get().username, trimmed, 'blue');
  },

  addXp: (amount) =>
    set((s) => {
      let xp = s.xp + amount;
      let level = s.level;
      let xpToNext = s.xpToNext;
      while (xp >= xpToNext) {
        xp -= xpToNext;
        level += 1;
        xpToNext = Math.floor(xpToNext * 1.15);
      }
      return { xp, level, xpToNext };
    }),

  addGems: (amount) => set((s) => ({ gems: creditGems(s.gems, amount) })),

  spendGems: (amount) => {
    const next = debitGems(get().gems, amount);
    if (next === null) return false;
    set({ gems: next });
    return true;
  },

  upgradeFirepower: () => {
    const { upgradeCost, firepowerLevel, gems, showToast } = get();
    const next = applyUpgrade(firepowerLevel, upgradeCost, gems);
    if (!next) {
      showToast(firepowerLevel >= 10 ? 'Firepower is maxed' : 'Not enough gems');
      return false;
    }
    set({
      gems: next.gems,
      firepowerLevel: next.level,
      upgradeCost: next.cost,
    });
    showToast(`Firepower upgraded to Lv. ${next.level}`);
    return true;
  },

  setGemShopOpen: (open) => set({ gemShopOpen: open }),

  connectWallet: () => {
    set({
      walletConnected: true,
      walletAddress: '0xDemo...77A4',
    });
    get().showToast('Wallet connected (Demo Mode)');
  },

  disconnectWallet: () => {
    set({ walletConnected: false, walletAddress: null });
    get().showToast('Wallet disconnected');
  },

  showToast: (msg) => {
    set({ toast: msg });
    window.setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 2500);
  },

  clearToast: () => set({ toast: null }),

  setJoystick: (x, y) => set({ joystick: { x, y } }),

  requestAbility: (id) => set({ abilityRequest: id }),
  clearAbilityRequest: () => set({ abilityRequest: null }),

  setAbilityState: (id, state) =>
    set((s) => ({
      abilities: {
        ...s.abilities,
        [id]: { ...s.abilities[id], ...state },
      },
    })),

  setBoostHeld: (held) => set({ boostHeld: held }),
  setOpticZoom: (level) => set({ opticZoom: level }),
  setOpticSight: (sight) => set({ opticSight: sight }),

  requestFire: () => set({ fireRequest: true }),
  clearFireRequest: () => set({ fireRequest: false }),

  buyGemPackage: (gems) => {
    const before = get().gems;
    get().addGems(gems);
    if (get().gems === before) return;
    get().showToast(`+${Math.floor(gems)} gems added (Demo Mode)`);
    set({ gemShopOpen: false });
  },

  endMatch: (winner) => {
    if (get().matchEnded) return;
    set({ matchEnded: true, matchWinner: winner });
  },

  beginMatch: () =>
    set({
      matchEnded: false,
      matchWinner: null,
      blueScore: 0,
      redScore: 0,
      matchTimeLeft: 155,
    }),

  requestRematch: () =>
    set((s) => ({
      rematchNonce: s.rematchNonce + 1,
      matchEnded: false,
      matchWinner: null,
    })),
}));
