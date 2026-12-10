import { prioritizeSites, visitsFromSessions } from '@/utils/sitePriority';

const sites = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

it('puts the current site first, the latest different site second, and preserves the rest', () => {
  const result = prioritizeSites(sites, 'd', { a: 10, b: 40, c: 20, d: 100 });
  expect(result.sites.map(site => site.id)).toEqual(['d', 'b', 'a', 'c']);
  expect(result.lastCheckedInSiteId).toBe('b');
  expect(sites.map(site => site.id)).toEqual(['a', 'b', 'c', 'd']);
});

it('places the last site first after checkout and ignores sites no longer assigned', () => {
  const result = prioritizeSites(sites, null, { removed: 200, c: 50, a: 10 });
  expect(result.sites.map(site => site.id)).toEqual(['c', 'a', 'b', 'd']);
  expect(result.lastCheckedInSiteId).toBe('c');
});

it('deduplicates repeat sessions and resumes when finding the previous distinct site', () => {
  const visits = visitsFromSessions([
    { siteId: 'a', start: 10 },
    { siteId: 'b', start: 20 },
    { siteId: 'a', start: 30 },
    { siteId: 'a', start: 40 },
  ]);
  expect(prioritizeSites(sites, 'a', visits).lastCheckedInSiteId).toBe('b');
});

it('has no history tag without a valid previous assignment', () => {
  expect(
    prioritizeSites(sites, 'a', { a: 100, removed: 200, b: NaN, c: -1 }).lastCheckedInSiteId
  ).toBeUndefined();
  expect(prioritizeSites(sites, undefined, {}).sites).toEqual(sites);
});
