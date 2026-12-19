// The far half of the street (P3.S1): the daytime stroll as the afternoon gets late. The same
// tune a fourth lower and slower, with a softer lead; the beat keeps its pitch.
import type { PatternNote, Song } from '../sequencer';
import { streetDay } from './street-day';

const DOWN = -5;

const lower = (notes: readonly PatternNote[]): PatternNote[] =>
  notes.map((note) => (note.instrument === 'tap' ? note : { ...note, pitch: note.pitch + DOWN }));

export const streetEvening: Song = {
  tempo: 80,
  instruments: {
    ...streetDay.instruments,
    lead: { volume: 0.22, attack: 0.1, release: 0.25 },
    tap: { volume: 0.08, release: 0.04, shape: 4, filter: -1800 },
  },
  patterns: Object.fromEntries(
    Object.entries(streetDay.patterns).map(([name, notes]) => [name, lower(notes)]),
  ),
  order: ['f', 'c', 'g', 'c'],
};
