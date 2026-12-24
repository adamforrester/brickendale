import type { Theme } from './land'

/** Everything that can hatch. Append only: saves store positions in this list. Models are in models.ts. */
export interface CreatureDef { name: string; stars: 1 | 2 | 3; voice: number; home?: Theme /* the only kind of world its eggs turn up in, until every other egg is hatched */ }
export const CREATURES: CreatureDef[] = [
  { name: 'Bunny', stars: 1, voice: 880 },
  { name: 'Chick', stars: 1, voice: 1320 },
  { name: 'Frog', stars: 1, voice: 330 },
  { name: 'Hedgehog', stars: 1, voice: 740 },
  { name: 'Snail', stars: 1, voice: 520 },
  { name: 'Ladybird', stars: 1, voice: 1100 },
  { name: 'Fox', stars: 2, voice: 620 },
  { name: 'Penguin', stars: 2, voice: 700 },
  { name: 'Turtle', stars: 2, voice: 390 },
  { name: 'Little dinosaur', stars: 2, voice: 280 },
  { name: 'Unicorn', stars: 3, voice: 990 },
  { name: 'Baby dragon', stars: 3, voice: 440 },
  { name: 'Lamb', stars: 1, voice: 600, home: 'meadow' },
  { name: 'Butterfly', stars: 2, voice: 1400, home: 'meadow' },
  { name: 'Seal', stars: 1, voice: 420, home: 'snow' },
  { name: 'Polar bear cub', stars: 2, voice: 300, home: 'snow' },
  { name: 'Parrot', stars: 1, voice: 1200, home: 'volcano' },
  { name: 'Little monkey', stars: 2, voice: 820, home: 'volcano' },
  { name: 'Crab', stars: 1, voice: 760, home: 'ocean' },
  { name: 'Octopus', stars: 2, voice: 360, home: 'ocean' },
]
