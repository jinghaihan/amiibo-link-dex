import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const key = await readFile(new URL('../public/key_retail.bin', import.meta.url)).catch(() => {
  throw new Error('Missing public/key_retail.bin: amiibo generation would fail after deployment')
})
if (key.length !== 160 || createHash('sha256').update(key).digest('hex') !== '7f9283654ec1097fbdff31de946651ae60c2854afb544abe8963d389639c710e')
  throw new Error('Invalid public/key_retail.bin: refusing to deploy broken amiibo generation')
