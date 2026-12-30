/** Complete catalog of heroes and previewable animations (batting shots, bowling, fielding, celebrations, reactions). */
import { SHOTS } from "../anim/batting";
import type { ShowcaseCategory, ShotId } from "../types";
import { TEAMS as HERO_TEAMS, type Hero } from "./heroes";

export const ALL_HEROES: { hero: Hero; defaultTeam: 0 | 1 }[] = [
  ...HERO_TEAMS[0].heroes.map((hero) => ({ hero, defaultTeam: 0 as const })),
  ...HERO_TEAMS[1].heroes.map((hero) => ({ hero, defaultTeam: 1 as const })),
];

export const getHeroById = (id: string): Hero =>
  ALL_HEROES.find((h) => h.hero.id === id)?.hero ?? ALL_HEROES[0].hero;

export interface AnimEntry {
  id: string;
  label: string;
  cat: ShowcaseCategory;
  role: "batter" | "keeper" | "fielder";
  dur: number;
  tag?: string;
}

const SHOT_ENTRIES: AnimEntry[] = (Object.keys(SHOTS) as ShotId[]).map((id) => ({
  id: `shot:${id}`,
  label: SHOTS[id].name,
  cat: "shots",
  role: "batter",
  dur: id === "leave" || id === "duck" ? 1.5 : 1.4,
  tag: SHOTS[id].fam.toUpperCase(),
}));

export const SHOWCASE_CATEGORIES: { id: ShowcaseCategory; label: string }[] = [
  { id: "shots", label: `SHOTS (${SHOT_ENTRIES.length})` },
  { id: "bowling", label: "BOWLING (4)" },
  { id: "fielding", label: "FIELDING (20)" },
  { id: "celebrations", label: "CELEBS (7)" },
  { id: "reactions", label: "MOVES (15)" },
];

export const SHOWCASE_ANIMS: AnimEntry[] = [
  ...SHOT_ENTRIES,
  // Bowling actions
  { id: "bowl:paceR", label: "Pace (Right-Arm)", cat: "bowling", role: "fielder", dur: 3.1, tag: "PACE" },
  { id: "bowl:paceL", label: "Pace (Left-Arm)", cat: "bowling", role: "fielder", dur: 3.1, tag: "PACE" },
  { id: "bowl:spinR", label: "Spin (Right-Arm)", cat: "bowling", role: "fielder", dur: 2.3, tag: "SPIN" },
  { id: "bowl:spinL", label: "Spin (Left-Arm)", cat: "bowling", role: "fielder", dur: 2.3, tag: "SPIN" },
  // Fielding & Keeper (football engine clips + cricket actions)
  { id: "clip:diveL", label: "Dive Left", cat: "fielding", role: "fielder", dur: 1.0, tag: "DIVE" },
  { id: "clip:diveR", label: "Dive Right", cat: "fielding", role: "fielder", dur: 1.0, tag: "DIVE" },
  { id: "clip:diveLowL", label: "Low Dive Left", cat: "fielding", role: "fielder", dur: 0.9, tag: "DIVE" },
  { id: "clip:diveLowR", label: "Low Dive Right", cat: "fielding", role: "fielder", dur: 0.9, tag: "DIVE" },
  { id: "clip:diveHighL", label: "High Dive Left", cat: "fielding", role: "fielder", dur: 1.1, tag: "DIVE" },
  { id: "clip:diveHighR", label: "High Dive Right", cat: "fielding", role: "fielder", dur: 1.1, tag: "DIVE" },
  { id: "clip:recoverL", label: "Roll & Recover L", cat: "fielding", role: "fielder", dur: 1.3, tag: "RECOVER" },
  { id: "clip:recoverHoldL", label: "Recover w/ Ball", cat: "fielding", role: "fielder", dur: 1.45, tag: "RECOVER" },
  { id: "clip:recoverFront", label: "Front Recover", cat: "fielding", role: "fielder", dur: 1.25, tag: "RECOVER" },
  { id: "clip:slide", label: "Turf Slide Stop", cat: "fielding", role: "fielder", dur: 1.05, tag: "SLIDE" },
  { id: "clip:tackle", label: "Lunge / Tackle", cat: "fielding", role: "fielder", dur: 0.65, tag: "STOP" },
  { id: "clip:catch", label: "Chest Catch", cat: "fielding", role: "fielder", dur: 0.85, tag: "CATCH" },
  { id: "clip:catchLow", label: "Low Scoop Catch", cat: "fielding", role: "fielder", dur: 0.9, tag: "CATCH" },
  { id: "clip:catchHigh", label: "High Leap Catch", cat: "fielding", role: "fielder", dur: 0.95, tag: "CATCH" },
  { id: "clip:smother", label: "Smother Dive", cat: "fielding", role: "fielder", dur: 0.95, tag: "STOP" },
  { id: "clip:throwOut", label: "Quick Throw Out", cat: "fielding", role: "fielder", dur: 0.8, tag: "THROW" },
  { id: "act:pickup", label: "Ground Pickup", cat: "fielding", role: "fielder", dur: 0.8, tag: "CRICKET" },
  { id: "act:throw", label: "Overarm Throw", cat: "fielding", role: "fielder", dur: 0.95, tag: "CRICKET" },
  { id: "act:keeper", label: "Keeper Crouch", cat: "fielding", role: "keeper", dur: 2.0, tag: "KEEPER" },
  { id: "clip:gkReady", label: "Keeper Ready", cat: "fielding", role: "keeper", dur: 1.2, tag: "KEEPER" },
  // Celebrations (all 7 hero signature celebrations)
  { id: "clip:celeb_roar", label: "Roar", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  { id: "clip:celeb_kneeslide", label: "Knee Slide", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  { id: "clip:celeb_backflip", label: "Backflip", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  { id: "clip:celeb_cross", label: "Arms Crossed", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  { id: "clip:celeb_skypoint", label: "Sky Point", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  { id: "clip:celeb_flex", label: "Double Flex", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  { id: "clip:celeb_bow", label: "The Bow", cat: "celebrations", role: "fielder", dur: 2.4, tag: "CELEB" },
  // Movement, reactions & emotes
  { id: "clip:hero", label: "Hero Pose", cat: "reactions", role: "fielder", dur: 2.4, tag: "POSE" },
  { id: "clip:idle", label: "Idle Breathe", cat: "reactions", role: "fielder", dur: 3.2, tag: "MOVE" },
  { id: "clip:ready", label: "Ready Split-Step", cat: "reactions", role: "fielder", dur: 1.04, tag: "MOVE" },
  { id: "gait:jog", label: "Jog Cycle", cat: "reactions", role: "fielder", dur: 1.0, tag: "RUN" },
  { id: "gait:sprint", label: "Sprint Cycle", cat: "reactions", role: "fielder", dur: 0.7, tag: "RUN" },
  { id: "clip:fall", label: "Fall & Get Up", cat: "reactions", role: "fielder", dur: 1.45, tag: "FALL" },
  { id: "clip:stumble", label: "Stumble", cat: "reactions", role: "fielder", dur: 0.75, tag: "FALL" },
  { id: "clip:dejected", label: "Dejected", cat: "reactions", role: "fielder", dur: 2.6, tag: "REACT" },
  { id: "act:stance", label: "Batting Stance", cat: "reactions", role: "batter", dur: 2.6, tag: "CRICKET" },
  { id: "emote:batraise", label: "Raise Bat", cat: "reactions", role: "batter", dur: 2.2, tag: "EMOTE" },
  { id: "emote:fistpump", label: "Fist Pump", cat: "reactions", role: "fielder", dur: 1.8, tag: "EMOTE" },
  { id: "emote:cheer", label: "Cheer", cat: "reactions", role: "fielder", dur: 1.8, tag: "EMOTE" },
  { id: "emote:applaud", label: "Applaud", cat: "reactions", role: "fielder", dur: 1.8, tag: "EMOTE" },
  { id: "emote:headshake", label: "Head Shake", cat: "reactions", role: "fielder", dur: 1.8, tag: "EMOTE" },
  { id: "emote:facepalm", label: "Facepalm", cat: "reactions", role: "fielder", dur: 1.8, tag: "EMOTE" },
];

export const animsForCategory = (cat: ShowcaseCategory) => SHOWCASE_ANIMS.filter((a) => a.cat === cat);
export const getAnimEntry = (id: string) => SHOWCASE_ANIMS.find((a) => a.id === id) ?? SHOWCASE_ANIMS[0];
