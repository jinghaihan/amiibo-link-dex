<script setup lang="ts">
import type { Figure } from '@amiibo-link/core'
import CatalogImage from './catalog-image.vue'

defineProps<{ figure: Figure, eager?: boolean }>()
</script>

<template>
  <span class="figure-display" aria-hidden="true">
    <span class="plinth" />
    <CatalogImage :src="figure.image" :eager="eager">
      <span class="i-lucide-box" />
    </CatalogImage>
  </span>
</template>

<style>
.figure-display {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  position: relative;
  isolation: isolate;
}
:where(:root.dark) .figure-display {
  background: radial-gradient(ellipse 52% 110% at 50% 0%, var(--spotlight), transparent 96%),
    radial-gradient(ellipse 65% 21% at 50% 89%, var(--hairline), transparent);
}
.figure-display img {
  position: absolute;
  width: 86%;
  height: 80%;
  bottom: 12%;
  object-fit: contain;
  object-position: center bottom;
  filter: drop-shadow(0 4px 3px var(--shadow));
  transform-origin: center bottom;
}
.figure-display .i-lucide-box { font-size: 32px; color: var(--muted); }
.plinth {
  position: absolute;
  width: 71%;
  height: 13%;
  bottom: 6%;
  border-radius: 50%;
  background: linear-gradient(90deg, #242424, #4a4a4a 18%, #303030 45%, #252525 82%, #171717);
  box-shadow: 0 3px 5px #000b, inset 0 -1px #ffffff1c;
}
.plinth::after {
  content: "";
  position: absolute;
  inset: 0 0 21%;
  border-radius: inherit;
  background: radial-gradient(ellipse, #181818 6%, #3a3a3a 78%);
  box-shadow: inset 0 0 0 1px #ffffff24;
}
:root.light .plinth {
  background: linear-gradient(90deg, #b4b6bb, #f7f7f8 20%, #d5d6da 50%, #babcc1 86%, #a1a3aa);
  box-shadow: 0 4px 6px #0002, inset 0 -1px #0002;
}
:where(:root.light) .plinth::after {
  background: radial-gradient(ellipse, #c4c5c9, #eeeeef 78%);
  box-shadow: inset 0 0 0 1px #ffffffad;
}
</style>
