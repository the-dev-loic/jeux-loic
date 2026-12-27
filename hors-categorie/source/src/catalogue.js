// Registre du jeu : l'ordre ici est l'ordre des menus.
import meleze from './maps/meleze.js'; import marees from './maps/marees.js'; import orgues from './maps/orgues.js'; import lanternes from './maps/lanternes.js'; import carriere from './maps/carriere.js'; import seracs from './maps/seracs.js'; import chaudiere from './maps/chaudiere.js'; import horloge from './maps/horloge.js';
import choucas from './vehicles/choucas.js'; import marmotte from './vehicles/marmotte.js'; import dahu from './vehicles/dahu.js'; import baronne from './vehicles/baronne.js'; import foehn from './vehicles/foehn.js'; import edredon from './vehicles/edredon.js'; import bourdon from './vehicles/bourdon.js'; import tortillard from './vehicles/tortillard.js'; import telecabri from './vehicles/telecabri.js';
export const mapList = [meleze, marees, orgues, lanternes, carriere, seracs, chaudiere, horloge];
export const carList = [choucas, marmotte, dahu, bourdon, edredon, baronne, tortillard, telecabri, foehn];
export const maps = Object.fromEntries(mapList.map((m) => [m.id, m]));
export const cars = Object.fromEntries(carList.map((c) => [c.id, c]));
