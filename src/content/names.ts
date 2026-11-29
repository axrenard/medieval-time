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
export const NOTABLES: Record<Exclude<Role, 'chief'>, { name: string; sex: 'f' | 'm'; age: number }> = {
  elder: { name: 'Ermengarde', sex: 'f', age: 66 },
  ambitious: { name: 'Aldric', sex: 'm', age: 19 },
  carpenter: { name: 'Mahaut', sex: 'f', age: 31 },
  friar: { name: 'Anselme', sex: 'm', age: 38 },
};

// The kingdom: lords and neighbouring villages.
export const LORD_NAMES = [
  'Sire Bérenger de Montfaucon', 'Dame Aliénor de Hautbois', 'Sire Enguerrand de Roquefeuil', 'Dame Mahaut de Clairvaux',
  'Sire Foulques de Malestroit', 'Dame Isabeau de Montrevel', 'Sire Thibaut de Beaurepaire', 'Dame Yolande de Castelnau',
];
export const VILLAGE_NAMES = [
  'Malemort', 'Saint-Ouen-des-Prés', 'Fontbrune', 'Vieux-Moulin', 'Brasparts', 'Courtenay', 'Haute-Ronce', 'Pierrefeu',
  'Essarts-le-Roi', 'Val-d’Ombre', 'Montaigu', 'Ferté-aux-Loups',
];
