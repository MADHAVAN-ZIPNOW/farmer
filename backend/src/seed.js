// Reference villages grouped by region. Community and research queries compare villages
// within and across regions, so the seed always spans more than one region.
export const VILLAGES = [
  { name: 'Khanna', region: 'Punjab' },
  { name: 'Doraha', region: 'Punjab' },
  { name: 'Baramati', region: 'Maharashtra' },
  { name: 'Lonand', region: 'Maharashtra' },
  { name: 'Mandya', region: 'Karnataka' },
  { name: 'Srirangapatna', region: 'Karnataka' },
];

/** Inserts the reference villages; safe to run repeatedly. Returns how many rows were newly added. */
export async function seedVillages(client, villages = VILLAGES) {
  const { rowCount } = await client.query(
    `INSERT INTO villages (name, region)
     SELECT name, region FROM unnest($1::text[], $2::text[]) AS v (name, region)
     ON CONFLICT (region, name) DO NOTHING`,
    [villages.map((v) => v.name), villages.map((v) => v.region)],
  );
  return rowCount;
}
