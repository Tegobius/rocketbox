export const CHOICE_FROM = 9; // with fewer players, short and long would be the same
export const SHORT = 6;
export const LONG = 8;
export const TITLE_MAX = 60;
export const INK_MAX = 20000; // numbers per drawing, two for each point

// Drawing and guessing rounds in a stage. Always even, so that every thread ends on a guess,
// and always fewer than the players, so that nobody sees the same thread twice.
export const roundsFor = (players, long) => Math.min(long ? LONG : SHORT, Math.floor((players - 1) / 2) * 2);
