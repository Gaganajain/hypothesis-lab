import { quantitativeProfiles } from './quantitative.mjs';
import { engineeringProfiles } from './engineering.mjs';
import { physicalProfiles } from './physical.mjs';
import { physicist } from './pendulum.mjs';

const [mathematician, statistician, computerScientist] = quantitativeProfiles;
const [mechanicalEngineer, electricalEngineer, signalEngineer] = engineeringProfiles;
const [astronomer, climateScientist, materialsScientist] = physicalProfiles;

export const profiles = Object.freeze([
  mathematician, physicist, astronomer, mechanicalEngineer, electricalEngineer,
  signalEngineer, statistician, computerScientist, climateScientist, materialsScientist,
]);

export function findProfile(id) {
  return profiles.find(profile => profile.id === id) || profiles[0];
}
