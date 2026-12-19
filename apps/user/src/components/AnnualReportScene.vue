<template>
  <!-- 年报封面插画。每个实例有独立的渐变和裁剪路径，颜色跟随平台主题。 -->
  <svg class="ar-scene" viewBox="0 0 480 440" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <clipPath :id="id + 'rim'"><circle cx="240" cy="220" r="177" /></clipPath>
      <linearGradient :id="id + 'sky'" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--ar-sky)" />
        <stop offset=".61" stop-color="var(--ar-glow)" />
      </linearGradient>
      <linearGradient :id="id + 'lake'" x1="0" y1="0" x2=".2" y2="1">
        <stop stop-color="var(--ar-water)" />
        <stop offset="1" stop-color="var(--ar-deep)" />
      </linearGradient>
      <linearGradient :id="id + 'sun'" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--ar-gold)" />
        <stop offset="1" stop-color="var(--ar-sun)" />
      </linearGradient>
    </defs>
    <g stroke="var(--ar-accent)">
      <circle cx="240" cy="220" r="193" opacity=".19" />
      <circle cx="240" cy="220" r="205" opacity=".3" stroke-dasharray="1 9" stroke-width="3" />
    </g>
    <g :clip-path="url('rim')">
      <path :fill="url('sky')" d="M60 40h360v360H60z" />
      <g stroke="var(--ar-light)" stroke-width="1.5" opacity=".56">
        <circle cx="210" cy="198" r="106" />
        <circle cx="210" cy="198" r="91" />
      </g>
      <circle cx="210" cy="198" r="65" :fill="url('sun')" />
      <path fill="var(--ar-light)" opacity=".72" d="M58 151h97l-28 4H58zm78 16h44l-15 3h-29zm120 14h67l-24 4h-43z" />
      <path fill="var(--ar-far)" d="M59 232l58-45 25 7 38 27 37-12 15 2 44-24 18 6 44-30 82 34v96H59z" />
      <path fill="var(--ar-mid)" d="M54 171l53 26 19 18 22-4 41 18 23 5 24 18 84-52 31 2 71-44v145H54z" />
      <path fill="var(--ar-deep)" d="M61 203l62 33 45 6 49 20 40-7 29-10 56-8 80-34v77H61z" />
      <path :fill="url('lake')" d="M57 263h366v142H57z" />
      <g fill="var(--ar-light)">
        <path d="M125 265h216l-109 4zm32 12h105l-47 4zm23 12h90l-70 4zm15 14h52l-36 3zm26 11h27l-18 3z" opacity=".88" />
        <path d="M118 281h35m92 3h56m-140 14h41m60 8h80m-150 15h35m-65 9h45m35 11h52" stroke="var(--ar-light)" opacity=".54" stroke-width="2" />
      </g>
      <path fill="var(--ar-shore)" d="M60 274l113 35-78-6 84 21 81 9-112 6 69 26-103 20H60zM420 244l-99 35 72-1-98 36 75-12-64 26-79 40 105 33h88z" />
    </g>
    <path d="M31 274C20 353 162 293 146 240c-11-37-70 16-14 32 62 18 158-92 205-170" stroke="var(--ar-line)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 8" />
    <g stroke-linejoin="round" stroke-width="2">
      <path d="M285 90L451 25 354 152l-12-42z" fill="var(--ar-fold)" stroke="var(--ar-fold)" />
      <path d="M285 90L451 25l-83 154-26-69z" fill="var(--ar-light)" stroke="var(--ar-light)" />
      <path d="M342 110l109-85-120 78z" fill="var(--ar-fold)" stroke="var(--ar-fold)" />
      <path d="M342 110l26 69 83-154z" fill="var(--ar-paper)" />
      <path d="M342 110l14 38-29 13 4-58 120-78z" fill="var(--ar-fold)" />
      <path d="M327 161l15-51 14 38z" fill="var(--ar-deep)" />
    </g>
    <path v-for="mark in stars" :key="mark" :transform="mark" fill="var(--ar-star)" d="M0 -18Q2 -2 15 0Q2 2 0 18Q-2 2 -15 0Q-2 -2 0 -18" />
  </svg>
</template>

<script setup>
import { useId } from 'vue'

const id = 'annual-' + useId()
const url = (part) => 'url(#' + id + part + ')'
const stars = ['translate(78 86)', 'translate(99 63) scale(.48)', 'translate(408 344) scale(1.25)', 'translate(434 316) scale(.52)']
</script>
