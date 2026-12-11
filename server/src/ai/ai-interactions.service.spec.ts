import { storedLookups } from './ai-interactions.service';

describe('storedLookups', () => {
  it('summarises the stored tool calls for the AI log', () => {
    expect(
      storedLookups({
        model: 'claude-sonnet-5-5',
        lookups: [
          { tool: 'get_asset_history', input: { assetTag: 'AHU-03', limit: 10 }, records: [] },
          { tool: 'get_rca', input: { number: 'RCA-0099' }, error: 'No RCA with number RCA-0099' },
        ],
        sourcesUsed: [],
      }),
    ).toEqual([
      {
        tool: 'get_asset_history',
        text: 'Work orders on AHU-03: nothing found',
        records: [],
        error: null,
      },
      {
        tool: 'get_rca',
        text: 'Opened RCA-0099: No RCA with number RCA-0099',
        records: [],
        error: 'No RCA with number RCA-0099',
      },
    ]);
  });

  it('describes a search with its words and results', () => {
    expect(
      storedLookups({
        lookups: [
          {
            tool: 'search_past_rcas',
            input: { query: 'belt trip', sameAssetClassOnly: true },
            records: ['RCA-0001', 'RCA-0006'],
          },
        ],
      })[0].text,
    ).toBe('Searched RCAs for "belt trip" (same equipment class): RCA-0001, RCA-0006');
  });

  it('returns no lookups for requests without tools', () => {
    expect(storedLookups({ model: 'claude-opus-5-5', userMessage: 'x' })).toEqual([]);
    expect(storedLookups(null)).toEqual([]);
  });
});
