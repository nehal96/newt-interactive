/* Plassey as a campaign: who fights, how each figure moves, and the two maps' steps in order. */
import type { CampaignData, Role } from "@viz/campaign";
import { BATTLE_STAGES, battle } from "./battle";
import { FLIGHT_STAGES, flight } from "./flight";

const walker: Role = { spacing: 0.95, speed: 3.6, fps: 9, gait: "walk", turns: true };
const infantry: Role = { ...walker, fps: 10, muzzle: { reach: 1.25, height: 1.45, frame: 2, reload: 3, big: false } };
const cavalry: Role = { spacing: 1.6, speed: 7, fps: 12, gait: "gallop", turns: true };
const gun = (reach: number): Role => ({
  spacing: 3, speed: 3, fps: 10, gait: "walk", turns: false,
  muzzle: { reach, height: 1, frame: 1, reload: 4, big: true },
});
const elephant: Role = { ...walker, speed: 3, fps: 6 };
const boat: Role = { ...walker, afloat: true };

export const plassey: CampaignData = {
  id: "plassey",
  title: "The Battle of Plassey",
  sprites: "/campaigns/plassey/sprites",
  sides: {
    C: { name: "Company", color: "#c8321e" },
    N: { name: "Nawab", color: "#e0a020" },
    J: { name: "Mir Jafar", color: "#b9a97e" },
    F: { name: "French gunners", color: "#3d62b0" },
  },
  roles: {
    euro: infantry, sepoy: infantry, ninf: infantry, jinf: infantry,
    ncav: cavalry, jcav: cavalry,
    cgun: gun(2.2), ngun: gun(2.8),
    ele: elephant,
    camel: walker, palki: walker, cart: walker,
    siraj: walker, woman: walker, woman2: walker, fakir: walker, townsman: walker,
    boat, boatq: boat, barge: boat,
  },
  maps: [battle, flight],
  stages: [...BATTLE_STAGES, ...FLIGHT_STAGES],
};
