export interface SubShape {
  id: string;
  d: string;
  strokeLength?: number;
}

export interface CharacterGeometry {
  char: string;
  subShapes: SubShape[];
  compoundPath: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface ConstructionLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  direction: 'top-down' | 'bottom-up' | 'left-right' | 'right-left';
}

export interface ConstructionCircle {
  id: string;
  cx: number;
  cy: number;
  r: number;
  charIndex: number;
}

export interface WordGeometry {
  centerX: number;
  centerY: number;
  totalWidth: number;
  characters: CharacterGeometry[];
  verticalLines: ConstructionLine[];
  horizontalLines: ConstructionLine[];
  constructionCircles: ConstructionCircle[];
}

export const WORD_CENTER_X = 400;
export const WORD_CENTER_Y = 400;
export const WORD_TOTAL_WIDTH = 640;
export const VIEWBOX_SIZE = 800;

export const VERTICAL_LINES: ConstructionLine[] = [
  { id: 'v-z-left', x1: 80, y1: 0, x2: 80, y2: 800, direction: 'top-down' },
  { id: 'v-z-right', x1: 132, y1: 800, x2: 132, y2: 0, direction: 'bottom-up' },
  { id: 'v-k-left', x1: 144, y1: 0, x2: 144, y2: 800, direction: 'top-down' },
  { id: 'v-k-right', x1: 204, y1: 800, x2: 204, y2: 0, direction: 'bottom-up' },
  { id: 'v-hyphen-left', x1: 216, y1: 0, x2: 216, y2: 800, direction: 'top-down' },
  { id: 'v-hyphen-right', x1: 252, y1: 800, x2: 252, y2: 0, direction: 'bottom-up' },
  { id: 'v-w-left', x1: 264, y1: 0, x2: 264, y2: 800, direction: 'top-down' },
  { id: 'v-w-right', x1: 360, y1: 800, x2: 360, y2: 0, direction: 'bottom-up' },
  { id: 'v-h-left', x1: 372, y1: 0, x2: 372, y2: 800, direction: 'top-down' },
  { id: 'v-h-right', x1: 424, y1: 800, x2: 424, y2: 0, direction: 'bottom-up' },
  { id: 'v-i-left', x1: 436, y1: 0, x2: 436, y2: 800, direction: 'top-down' },
  { id: 'v-i-right', x1: 446, y1: 800, x2: 446, y2: 0, direction: 'bottom-up' },
  { id: 'v-s-left', x1: 465, y1: 0, x2: 465, y2: 800, direction: 'top-down' },
  { id: 'v-s-right', x1: 519, y1: 800, x2: 519, y2: 0, direction: 'bottom-up' },
  { id: 'v-p-left', x1: 531, y1: 0, x2: 531, y2: 800, direction: 'top-down' },
  { id: 'v-p-right', x1: 585, y1: 800, x2: 585, y2: 0, direction: 'bottom-up' },
  { id: 'v-e-left', x1: 597, y1: 0, x2: 597, y2: 800, direction: 'top-down' },
  { id: 'v-e-right', x1: 649, y1: 800, x2: 649, y2: 0, direction: 'bottom-up' },
  { id: 'v-r-left', x1: 661, y1: 0, x2: 661, y2: 800, direction: 'top-down' },
  { id: 'v-r-right', x1: 720, y1: 800, x2: 720, y2: 0, direction: 'bottom-up' },
];

export const HORIZONTAL_LINES: ConstructionLine[] = [
  { id: 'h-top', x1: 0, y1: 358, x2: 800, y2: 358, direction: 'left-right' },
  { id: 'h-upper-mid', x1: 800, y1: 375, x2: 0, y2: 375, direction: 'right-left' },
  { id: 'h-crossbar-top', x1: 0, y1: 393, x2: 800, y2: 393, direction: 'left-right' },
  { id: 'h-center', x1: 800, y1: 400, x2: 0, y2: 400, direction: 'right-left' },
  { id: 'h-crossbar-bottom', x1: 0, y1: 407, x2: 800, y2: 407, direction: 'left-right' },
  { id: 'h-lower-mid', x1: 800, y1: 425, x2: 0, y2: 425, direction: 'right-left' },
  { id: 'h-bottom', x1: 0, y1: 442, x2: 800, y2: 442, direction: 'left-right' },
];

export const CONSTRUCTION_CIRCLES: ConstructionCircle[] = [
  { id: 'p-outer', cx: 558, cy: 379, r: 25, charIndex: 7 },
  { id: 'p-inner', cx: 558, cy: 379, r: 12, charIndex: 7 },
  { id: 'r-outer', cx: 688, cy: 379, r: 25, charIndex: 9 },
  { id: 'r-inner', cx: 688, cy: 379, r: 12, charIndex: 9 },
  { id: 's-top', cx: 492, cy: 375, r: 20, charIndex: 6 },
  { id: 's-bottom', cx: 492, cy: 425, r: 20, charIndex: 6 },
  { id: 'i-outer', cx: 441, cy: 400, r: 14, charIndex: 5 },
  { id: 'i-inner', cx: 441, cy: 400, r: 5, charIndex: 5 },
];

export const CHARACTER_GEOMETRIES: CharacterGeometry[] = [
  {
    char: 'Z',
    subShapes: [
      { id: 'z-top-bar', d: 'M80 358 L132 358 L132 368 L80 368 Z' },
      { id: 'z-diagonal', d: 'M122 368 L132 368 L90 432 L80 432 Z' },
      { id: 'z-bottom-bar', d: 'M80 432 L132 432 L132 442 L80 442 Z' }
    ],
    compoundPath: 'M80 358 L132 358 L132 368 L90 432 L132 432 L132 442 L80 442 L80 432 L122 368 L80 368 Z',
    bounds: { x: 80, y: 358, width: 52, height: 84 }
  },
  {
    char: 'K',
    subShapes: [
      { id: 'k-stem', d: 'M144 358 L154 358 L154 442 L144 442 Z' },
      { id: 'k-arm', d: 'M154 395 L204 358 L204 372 L162 400 Z' },
      { id: 'k-leg', d: 'M154 405 L162 400 L204 442 L204 428 Z' }
    ],
    compoundPath: 'M144 358 L154 358 L154 395 L204 358 L204 372 L162 400 L204 428 L204 442 L154 405 L154 442 L144 442 Z',
    bounds: { x: 144, y: 358, width: 60, height: 84 }
  },
  {
    char: '-',
    subShapes: [
      { id: 'hyphen', d: 'M216 395 L252 395 L252 405 L216 405 Z' }
    ],
    compoundPath: 'M216 395 L252 395 L252 405 L216 405 Z',
    bounds: { x: 216, y: 395, width: 36, height: 10 }
  },
  {
    char: 'W',
    subShapes: [
      { id: 'w-shape', d: 'M264 358 L274 358 L288 418 L302 358 L322 358 L336 418 L350 358 L360 358 L342 442 L332 442 L312 382 L292 442 L282 442 Z' }
    ],
    compoundPath: 'M264 358 L274 358 L288 418 L302 358 L322 358 L336 418 L350 358 L360 358 L342 442 L332 442 L312 382 L292 442 L282 442 Z',
    bounds: { x: 264, y: 358, width: 96, height: 84 }
  },
  {
    char: 'H',
    subShapes: [
      { id: 'h-left-stem', d: 'M372 358 L382 358 L382 442 L372 442 Z' },
      { id: 'h-crossbar', d: 'M382 393 L414 393 L414 407 L382 407 Z' },
      { id: 'h-right-stem', d: 'M414 358 L424 358 L424 442 L414 442 Z' }
    ],
    compoundPath: 'M372 358 L382 358 L382 393 L414 393 L414 358 L424 358 L424 442 L414 442 L414 407 L382 407 L382 442 L372 442 Z',
    bounds: { x: 372, y: 358, width: 52, height: 84 }
  },
  {
    char: 'I',
    subShapes: [
      { id: 'i-stem', d: 'M436 358 L446 358 L446 442 L436 442 Z' }
    ],
    compoundPath: 'M436 358 L446 358 L446 442 L436 442 Z',
    bounds: { x: 436, y: 358, width: 10, height: 84 }
  },
  {
    char: 'S',
    subShapes: [
      { id: 's-curve', d: 'M519 358 L519 368 L482 368 C469 368 469 395 482 395 L502 395 C525 395 525 442 492 442 L465 442 L465 432 L502 432 C515 432 515 405 502 405 L482 405 C459 405 459 358 492 358 Z' }
    ],
    compoundPath: 'M519 358 L519 368 L482 368 C469 368 469 395 482 395 L502 395 C525 395 525 442 492 442 L465 442 L465 432 L502 432 C515 432 515 405 502 405 L482 405 C459 405 459 358 492 358 Z',
    bounds: { x: 465, y: 358, width: 54, height: 84 }
  },
  {
    char: 'P',
    subShapes: [
      { id: 'p-outer', d: 'M531 358 L567 358 C585 358 585 400 567 400 L541 400 L541 442 L531 442 Z' },
      { id: 'p-counter', d: 'M541 368 L561 368 C569 368 569 390 561 390 L541 390 Z' }
    ],
    compoundPath: 'M531 358 L567 358 C585 358 585 400 567 400 L541 400 L541 442 L531 442 Z M541 368 L561 368 C569 368 569 390 561 390 L541 390 Z',
    bounds: { x: 531, y: 358, width: 54, height: 84 }
  },
  {
    char: 'E',
    subShapes: [
      { id: 'e-shape', d: 'M597 358 L649 358 L649 368 L607 368 L607 393 L639 393 L639 407 L607 407 L607 432 L649 432 L649 442 L597 442 Z' }
    ],
    compoundPath: 'M597 358 L649 358 L649 368 L607 368 L607 393 L639 393 L639 407 L607 407 L607 432 L649 432 L649 442 L597 442 Z',
    bounds: { x: 597, y: 358, width: 52, height: 84 }
  },
  {
    char: 'R',
    subShapes: [
      { id: 'r-outer', d: 'M661 358 L697 358 C715 358 715 395 697 395 L685 395 L720 442 L708 442 L673 395 L671 395 L671 442 L661 442 Z' },
      { id: 'r-counter', d: 'M671 368 L691 368 C699 368 699 385 691 385 L671 385 Z' }
    ],
    compoundPath: 'M661 358 L697 358 C715 358 715 395 697 395 L685 395 L720 442 L708 442 L673 395 L671 395 L671 442 L661 442 Z M671 368 L691 368 C699 368 699 385 691 385 L671 385 Z',
    bounds: { x: 661, y: 358, width: 59, height: 84 }
  }
];

export function getWordGeometry(): WordGeometry {
  return {
    centerX: WORD_CENTER_X,
    centerY: WORD_CENTER_Y,
    totalWidth: WORD_TOTAL_WIDTH,
    characters: CHARACTER_GEOMETRIES,
    verticalLines: VERTICAL_LINES,
    horizontalLines: HORIZONTAL_LINES,
    constructionCircles: CONSTRUCTION_CIRCLES
  };
}
