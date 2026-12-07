import type { SportConnector } from '@sc/shared';
import { espnRugbyConnector } from './espn-rugby/index.ts';
import { footballDataConnector } from './football-data/index.ts';
import { ibuConnector } from './ibu/index.ts';
import { openf1Connector } from './openf1/index.ts';
import { pandascoreConnector } from './pandascore/index.ts';

export { createFetchJson, fixtureContext, HttpError } from './http.ts';
export { espnRugbyConnector, footballDataConnector, ibuConnector, openf1Connector, pandascoreConnector };

/** Every connector known to the worker. A connector is skipped if its requiredEnv is missing. */
export const CONNECTORS: readonly SportConnector[] = [
  openf1Connector,
  pandascoreConnector,
  footballDataConnector,
  espnRugbyConnector,
  ibuConnector,
];

/** Per-host politeness / rate limits used by the worker's HTTP client. */
export const HOST_MIN_INTERVAL_MS: Record<string, number> = {
  // free plan: 10 requests / minute
  'api.football-data.org': 6500,
  // OpenF1 free tier asks for moderate use
  'api.openf1.org': 400,
  // undocumented API, be gentle
  'site.api.espn.com': 500,
  'biathlonresults.com': 1000,
  // 1 000 / hour on the free plan; bursts are fine but stay polite
  'api.pandascore.co': 250,
};
