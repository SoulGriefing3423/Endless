// Quanto aiuta tutti la Stazione Endless: +2% di XP e di stelle del giornaliero per
// livello. Sta da solo perché lo leggono in tanti e a ogni messaggio (solo memoria).
export const PER_LEVEL = 2;
const station = { level: 0 };
export const setStationLevel = (level) => { station.level = Number(level) || 0; };
export const stationBonus = () => station.level * PER_LEVEL;
