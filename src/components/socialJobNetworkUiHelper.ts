import {
  getCitizenJobCatalogEntry,
  type CitizenJobCatalogEntry,
  type KioskJobId,
} from '../game/cerriaCitizenJobs';
import { buildSocialJobNetworkSummary } from '../game/cerriaSocialJobNetwork';
import { resolveNpcLiveRoutineStatus } from '../game/npcTogetherness';

export { buildSocialJobNetworkSummary, resolveNpcLiveRoutineStatus };

export function getCitizenJobCatalogEntrySafe(id: KioskJobId): CitizenJobCatalogEntry {
  return getCitizenJobCatalogEntry(id);
}
