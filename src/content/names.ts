// Medieval French first names (data, not UI text).
export const NAMES_F = [
  'Aude', 'Adèle', 'Agnès', 'Alix', 'Aliénor', 'Ameline', 'Anne', 'Béatrice', 'Berthe', 'Blanche',
  'Cécile', 'Clémence', 'Constance', 'Ermengarde', 'Ermessinde', 'Gisèle', 'Guillemette', 'Héloïse', 'Hildegarde', 'Isabeau',
  'Isolde', 'Jacquette', 'Jeanne', 'Mahaut', 'Marguerite', 'Marie', 'Mathilde', 'Mélisende', 'Odile', 'Pernelle',
  'Péronne', 'Philippa', 'Richarde', 'Sibylle', 'Tiphaine', 'Ysabel', 'Yolande', 'Emmeline', 'Fleur', 'Gerberge',
];
export const NAMES_M = [
  'Aimery', 'Aldric', 'Amaury', 'Anselme', 'Arnaud', 'Baudouin', 'Bertrand', 'Bérenger', 'Clovis', 'Enguerrand',
  'Eudes', 'Foulques', 'Gaucher', 'Gautier', 'Geoffroy', 'Gervais', 'Gilles', 'Godefroy', 'Guérin', 'Guillaume',
  'Hugues', 'Josselin', 'Lambert', 'Mathieu', 'Odon', 'Perceval', 'Raoul', 'Raymond', 'Renaud', 'Robert',
  'Rodolphe', 'Roland', 'Thibaut', 'Tristan', 'Urbain', 'Yvain', 'Garnier', 'Étienne', 'Jehan', 'Thierry',
];

// Hamlet names offered at the founding (no leading article: texts say « de {name} »).
export const HAMLET_NAMES = [
  'Bois-Fleuri', 'Hautecombe', 'Val-Joyeux', 'Roche-Noire', 'Clairefontaine', 'Mont-Aigu', 'Aulnoy', 'Pré-Vert',
  'Fontfroide', 'Belle-Rive', 'Champrond', 'Ormeval', 'Beaulieu', 'Fougeray', 'Gué-Dormant', 'Sombrebois',
];

import type { Role } from '../sim/types';

/** The four notables of the hamlet: fixed, they are part of the story. */
type Notable = { name: string; sex: 'f' | 'm'; age: number };
export const NOTABLES: Record<'elder' | 'ambitious' | 'carpenter' | 'friar', Notable> = {
  elder: { name: 'Ermengarde', sex: 'f', age: 66 },
  ambitious: { name: 'Aldric', sex: 'm', age: 19 },
  carpenter: { name: 'Mahaut', sex: 'f', age: 31 },
  friar: { name: 'Anselme', sex: 'm', age: 38 },
};
/** The village's notables: they settle when their workplace is built. */
export const VILLAGE_NOTABLES: Record<'miller' | 'smith' | 'priest' | 'merchant' | 'captain' | 'rogue', Notable> = {
  miller: { name: 'Guérin', sex: 'm', age: 46 },
  smith: { name: 'Ysabeau', sex: 'f', age: 33 },
  priest: { name: 'Bérenger', sex: 'm', age: 52 },
  // the bourg's merchant comes with the market
  merchant: { name: 'Lambert', sex: 'm', age: 41 },
  // the town's captain comes with the arsenal
  captain: { name: 'Bertrand', sex: 'm', age: 44 },
  // Garin the one-eyed, the grain thief, if the chief gives him a place
  rogue: { name: 'Garin', sex: 'm', age: 26 },
};
/** Bertille, a girl of the hamlet from the start: Ermengarde's apprentice if the chief agrees, then the healer (Axel, 02/12). */
export const HEALER: Notable = { name: 'Bertille', sex: 'f', age: 12 };
export const ALL_NOTABLES: Record<Exclude<Role, 'chief'>, Notable> = { ...NOTABLES, ...VILLAGE_NOTABLES, healer: HEALER };

// The kingdom: its king (the "lord" of the code) and the neighbouring villages.
export const LORD_NAMES = ['Enguerrand III', 'Foulques II', 'Baudouin V', 'Raoul II', 'Gautier III', 'Amaury II', 'Garnier IV'];
export const VILLAGE_NAMES = [
  'Malemort', 'Saint-Ouen-des-Prés', 'Fontbrune', 'Vieux-Moulin', 'Brasparts', 'Courtenay', 'Haute-Ronce', 'Pierrefeu',
  'Essarts-le-Roi', 'Val-d’Ombre', 'Montaigu', 'Ferté-aux-Loups',
];

/** The towns of the kingdom, by kind (one is drawn for each). */
export const TOWN_NAMES = {
  port: ['Port-Sainte-Marie', 'Aiguemer', 'Saint-Malin', 'Havre-des-Grâces', 'Beaulieu-sur-Mer'],
  fort: ['Castelroc', 'Montfort-la-Marche', 'Rochegarde', 'Haut-Bastion', 'Clairvaux-les-Murs'],
  mine: ['Argentières', 'Fer-sur-Ronce', 'Mines-Saint-Éloi', 'Roche-Dorée', 'Plombières'],
  capital: ['Montroyal', 'Aurelia', 'Saint-Denys-le-Roi', 'Lutèce-la-Grande', 'Royaumont'],
} as const;
/** The hanse's far towns (M5): one on an island at sea, one in the realm beyond the frontier. */
export const HANSE_TOWNS = {
  island: ['Île-Dorée', 'Saint-Brendan-des-Flots', 'Ys-la-Neuve', 'Morgane-sur-l’Île'],
  foreign: ['Brugemont', 'Hanstadt', 'Gandevoorde', 'Lubenbourg'],
} as const;
/** The realm beyond the frontier. */
export const FOREIGN_NAMES = ['Aragonne', 'Lotharingie', 'Austrasie', 'Bourgonde', 'Navarrie', 'Frise'];
