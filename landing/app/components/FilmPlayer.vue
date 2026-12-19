<template>
  <figure ref="container" class="film">
    <div class="film-phone">
      <div class="film-screen" :style="{ aspectRatio: `${film.width} / ${film.height}` }">
        <video
          v-if="mounted"
          :key="src"
          ref="video"
          class="film-video"
          :src="src"
          :aria-label="label"
          muted
          playsinline
          loop
          preload="metadata"
          disablepictureinpicture
          @loadedmetadata="onMetadata"
          @playing="showPoster = false"
          @timeupdate="time = video?.currentTime ?? 0"
          @play="playing = true"
          @pause="playing = false"
        />
        <!-- The first frame, and the still for reduced motion, until the video shows it. The color
             mode follows the system preference, so the server-rendered poster can pick its theme too. -->
        <picture v-if="showPoster">
          <source srcset="/films/player-dark-poster.jpg" media="(prefers-color-scheme: dark)" />
          <img
            class="film-poster"
            src="/films/player-poster.jpg"
            alt=""
            :width="film.width"
            :height="film.height"
            loading="lazy"
          />
        </picture>
      </div>
    </div>
    <figcaption class="film-controls">
      <button class="film-toggle" type="button" :aria-label="playing ? 'Pause' : 'Play'" @click="toggle">
        <UIcon :name="playing ? 'i-lucide-pause' : 'i-lucide-play'" />
      </button>
      <div
        class="film-track"
        role="slider"
        tabindex="0"
        aria-label="Film position, in seconds"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(duration)"
        :aria-valuenow="Math.round(time)"
        @pointerdown="startSeek"
        @pointermove="seekFromPointer"
        @keydown.home.prevent="seekTo(0)"
        @keydown.end.prevent="seekTo(duration)"
        @keydown.left.prevent="seekTo(time - 1)"
        @keydown.right.prevent="seekTo(time + 1)"
      >
        <div class="film-fill" :style="{ width: `${(time / Math.max(duration, 0.001)) * 100}%` }" />
      </div>
      <span class="film-time">{{ time.toFixed(1) }}s</span>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { useIntersectionObserver, usePreferredReducedMotion } from '@vueuse/core';
import film from '~/films/player.json';

defineProps<{ label: string }>();

// Rendered by recorder/render.mjs from recordings of the app's web preview, one per theme.
const colorMode = useColorMode();
const src = computed(() => (colorMode.value === 'dark' ? '/films/player-dark.mp4' : '/films/player.mp4'));
const video = useTemplateRef<HTMLVideoElement>('video');
const reducedMotion = usePreferredReducedMotion();
const container = useTemplateRef<HTMLElement>('container');
const mounted = ref(false);
const manuallyPaused = ref(false);
const playing = ref(false);
const showPoster = ref(true);
const visible = ref(false);
const time = ref(0);
const duration = ref(film.frames / film.fps);
const still = computed(() => reducedMotion.value === 'reduce');

function play() {
  // Keep the poster visible if the browser blocks autoplay.
  void video.value?.play().catch(() => {});
}

function onMetadata() {
  const element = video.value;
  if (!element) {
    return;
  }
  duration.value = element.duration;
  element.currentTime = film.intro / film.fps;
  time.value = element.currentTime;
  if (visible.value && !still.value && !manuallyPaused.value) {
    play();
  }
}

function toggle() {
  if (video.value?.paused) {
    manuallyPaused.value = false;
    play();
  } else {
    manuallyPaused.value = true;
    video.value?.pause();
  }
}

function seekTo(seconds: number) {
  const element = video.value;
  if (!element || !duration.value) {
    return;
  }
  element.currentTime = Math.min(duration.value, Math.max(0, seconds));
  time.value = element.currentTime;
  showPoster.value = false;
}

function startSeek(event: PointerEvent) {
  if (!(event.currentTarget instanceof HTMLElement)) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  seekFromPointer(event);
}

function seekFromPointer(event: PointerEvent) {
  const track = event.currentTarget;
  if (!(track instanceof HTMLElement) || !track.hasPointerCapture(event.pointerId)) return;
  const rect = track.getBoundingClientRect();
  seekTo(((event.clientX - rect.left) / rect.width) * duration.value);
}

// A theme change loads the other recording; its poster shows until it plays.
watch(src, () => {
  playing.value = false;
  showPoster.value = true;
  time.value = 0;
});

// Defer the video request until the demo is on screen. Leaving the viewport
// pauses even manually started reduced-motion playback.
useIntersectionObserver(container, ([entry]) => {
  visible.value = Boolean(entry?.isIntersecting);
  if (visible.value) mounted.value = true;
});

watch([visible, still], () => {
  const element = video.value;
  if (!element) return;
  if (!visible.value || still.value) element.pause();
  else if (!manuallyPaused.value && element.readyState >= 1) play();
});
</script>

<style scoped>
.film {
  margin: 0;
}

.film-phone {
  padding: 9px;
  border-radius: 42px;
  background: #18211e;
  box-shadow:
    0 0 0 1px var(--bezel-ring),
    0 1px 2px rgb(16 25 24 / 12%),
    0 30px 60px -24px rgb(16 25 24 / 45%);
}

.film-screen {
  position: relative;
  overflow: hidden;
  border-radius: 33px;
  background: var(--paper-raised);
}

.film-video,
.film-poster {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.film-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  padding: 0 6px;
}

.film-toggle {
  display: grid;
  flex: none;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 8px;
  color: var(--ink);
  cursor: pointer;
}

.film-toggle:hover,
.film-toggle:focus-visible {
  background: var(--accent-soft);
}

.film-track {
  position: relative;
  flex: 1;
  height: 44px;
  padding: 20px 0;
  background: linear-gradient(var(--line), var(--line)) center / 100% 4px no-repeat;
  touch-action: pan-y;
  cursor: pointer;
}

.film-fill {
  height: 100%;
  background: var(--accent);
}

.film-time {
  min-width: 42px;
  color: var(--ink-subtle);
  font-family: var(--mono);
  font-size: 12px;
  text-align: right;
}
</style>
