import { prepareCatalog } from '@amiibo-link/core'

export async function loadCatalog() {
  const response = await fetch(`${import.meta.env.BASE_URL}catalogs/catalog.json`)
  if (!response.ok)
    throw new Error('Catalog unavailable')
  return prepareCatalog(await response.json())
}
