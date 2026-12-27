import { protoCar, protoLent, protoCabri, protoMap } from './proto.js';
const P = { proto: protoCar, lent: protoLent, cabri: protoCabri };
export const loadMap = async (id) => (id === 'proto' ? protoMap : (await import(`../src/maps/${id}.js`)).default);
export const loadCar = async (id) => P[id] || (await import(`../src/vehicles/${id}.js`)).default;
