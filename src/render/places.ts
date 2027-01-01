// Where the endless rally goes: the arenas, and the same arenas in another light. No three.js in here, so that tests can read it.
import type { Light } from './stage.ts';
import type { TableLook } from './table.ts';
import type { ArenaName } from './arenas.ts';

export type PlaceId = 'hall' | 'forest' | 'beach' | 'disco' | 'evening' | 'moonlight' | 'sunset' | 'dome' | 'orbit';
export interface Place {
  arena: ArenaName;
  name: string;
  /** What is different from the arena as it is on the tour. */
  light?: Partial<Light>;
  table?: Partial<TableLook>;
  dusk?: boolean;
}
export const PLACES: Record<PlaceId, Place> = {
  hall: { arena: 'hall', name: 'Village Hall' },
  forest: { arena: 'forest', name: 'Forest Deck' },
  beach: { arena: 'beach', name: 'Pier Beach' },
  disco: { arena: 'disco', name: 'Rooftop Disco' },
  evening: {
    arena: 'hall',
    name: 'Hall After Hours',
    dusk: true,
    light: { sun: '#ffb46b', sunPower: 2.1, from: [2.6, 6.2, 2.4], sky: '#8f7fd6', ground: '#6b3f3a', fill: 0.85, back: '#2a1c3a' },
    table: { top: '#8c2f4b', frame: '#5d1c31', leg: '#d9a25f' },
  },
  moonlight: {
    arena: 'forest',
    name: 'Forest by Moonlight',
    dusk: true,
    light: { sun: '#8fb2ff', sunPower: 1.75, from: [2.8, 7, 1.6], sky: '#6f8cf0', ground: '#28405e', fill: 0.9, back: '#101d3a' },
    table: { top: '#3a3f9e', frame: '#23265f', leg: '#5a3a26' },
  },
  sunset: {
    arena: 'beach',
    name: 'Pier at Sunset',
    dusk: true,
    light: { sun: '#ff9a5c', sunPower: 3.1, from: [-4.6, 4.4, 1.4], sky: '#ffb3c7', ground: '#a8597a', fill: 0.95, back: '#d9697f' },
    table: { top: '#6a3fb0', frame: '#472a80' },
  },
  dome: { arena: 'champs', name: 'The Champs Dome' },
  orbit: { arena: 'orbit', name: 'Orbit Station' },
};
/** The arenas of the tour as places. */
export const HOME: Record<ArenaName, PlaceId> = {
  hall: 'hall',
  forest: 'forest',
  disco: 'disco',
  beach: 'beach',
  champs: 'dome',
  orbit: 'orbit',
};
