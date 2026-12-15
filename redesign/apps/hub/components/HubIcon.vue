<script setup lang="ts">
// 24px outline icons, 1.6 stroke, drawn for the Hub.
const props = defineProps<{ name: string; size?: number }>()
const P: Record<string, string> = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z',
  book: 'M5 5.5A1.5 1.5 0 0 1 6.5 4H19v13H6.5A1.5 1.5 0 0 0 5 18.5zm0 13A1.5 1.5 0 0 0 6.5 20H19M9 8h6',
  chart: 'M5 19V9m5 10V5m5 14v-7m5 7H3',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7.5a2.5 2.5 0 0 0 0-5h-7a2.5 2.5 0 0 1 0-5H16',
  calendar: 'M5 6.5h14V19H5zM5 10h14M9 4v4m6-4v4',
  check: 'M4 12.5 9 17.5 20 6.5',
  megaphone: 'M4 10v4h3l7 4V6L7 10zm14-1.5a4 4 0 0 1 0 7M7 14l1 5h2.5',
  library: 'M5 4v16m4-16v16m4.5-15.5 4 15',
  target: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm0-4a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0-3.2a.8.8 0 1 0 0-1.6.8.8 0 0 0 0 1.6z',
  briefcase: 'M4 8h16v11H4zm5 0V5.5h6V8M4 13h16',
  spark: 'M12 3v5m0 8v5m-9-9h5m8 0h5M6 6l3 3m6 6 3 3m0-12-3 3m-6 6-3 3',
  wrench: 'M14.5 6.5a4 4 0 0 0 4.8 4.8L13 17.6a2 2 0 0 1-2.8-2.8l6.3-6.3a4 4 0 0 0-2-2M7 17l-2 2',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6m1-15.5a3.5 3.5 0 0 1 0 6.5M21 20c0-2.6-1.6-4.8-4-5.6',
  handshake: 'm3 11 4-4 5 2 5-2 4 4-7 7-2-2m-2 2-5-5m7-3-3 3',
  chat: 'M4 5h16v11H9l-5 4z',
  mail: 'M4 6h16v12H4zm0 0 8 7 8-7',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4m8-4h3.5a3 3 0 0 1-3.5 4M12 13v4m-4 3h8',
  search: 'm20 20-4.5-4.5M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zm4 4h4',
  logout: 'M14 5h5v14h-5M10 8l-4 4 4 4m-4-4h10',
  plus: 'M12 5v14m-7-7h14',
  play: 'M8 5.5v13l11-6.5z',
  doc: 'M6 3h8l4 4v14H6zm8 0v4h4M9 12h6m-6 4h6',
  lock: 'M6 11h12v9H6zm2.5 0V8a3.5 3.5 0 0 1 7 0v3',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  'arrow-up': 'M7 17 17 7M9 7h8v8',
  close: 'm6 6 12 12M18 6 6 18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  pin: 'M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21zm0-8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm0-12v4.5l3 1.5',
  share: 'M8 12.5 16 8m-8 3.5L16 16M6 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm12-5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  flag: 'M6 21V4m0 0h11l-2 4 2 4H6',
  send: 'M4 12 20 4l-4 16-4-6.5zm8 1.5L20 4',
  qr: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h2v2h-2zm4 0h2v2h-2zm-4 4h2v2h-2zm4 0h2v2h-2zM16 16h2v2h-2z',
  star: 'm12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z',
  fire: 'M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7 10 6 12 6 15a6 6 0 0 0 6 6z',
  collapse: 'M15 6l-6 6 6 6',
  chevron: 'm6 9 6 6 6-6',
}
</script>

<template>
  <svg :width="size ?? 18" :height="size ?? 18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="P[props.name] ?? P.spark" />
  </svg>
</template>
