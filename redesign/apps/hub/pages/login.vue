<script setup lang="ts">
import { homeFor } from '~/data/nav'
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { weeks } from '~/data/curriculum'

definePageMeta({ layout: 'bare' })
useHead({ title: 'Log in | Venture Built Hub' })

const { login } = useAuth()
const route = useRoute()
const siteUrl = useRuntimeConfig().public.siteUrl as string
const email = ref(''); const password = ref(''); const show = ref(false); const busy = ref(false); const err = ref('')
const root = ref<HTMLElement>()

// Signs in against the eHub API (/api/auth/login), the same account as the current Hub.
async function submit() {
  err.value = ''
  if (!/^\S+@\S+\.\S+$/.test(email.value)) return (err.value = 'Enter the email you signed up with.')
  if (!password.value) return (err.value = 'Enter your password.')
  busy.value = true
  try {
    const u = await login(email.value.trim(), password.value)
    password.value = ''
    await navigateTo((route.query.next as string) || homeFor(u.role))
  } catch (e: any) {
    const msg = e?.data?.error as string | undefined
    err.value = msg === 'Invalid credentials' ? 'That email and password don’t match.' : msg || 'Can’t reach the Hub right now. Try again in a moment.'
  } finally { busy.value = false }
}

let split: SplitText | undefined
onMounted(() => {
  const q = gsap.utils.selector(root.value!)
  split = SplitText.create(q('.lg-title')[0], { type: 'lines', mask: 'lines' })
  // The line masks clip letter tails (g, y), so give each mask room below and remove the split once the reveal ends.
  split.masks?.forEach((m: any) => { m.style.paddingBottom = '0.14em'; m.style.marginBottom = '-0.14em' })
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { split.revert(); return }
  gsap.timeline()
    .from(q('.lg-panel'), { clipPath: 'inset(0 0 100% 0 round 28px)', duration: 1.1, ease: 'expo.inOut' })
    .from(q('.lg-h'), { scaleX: 0, duration: 1, ease: 'expo.inOut' }, .2)
    .from(q('.lg-v'), { scaleY: 0, duration: 1, ease: 'expo.inOut' }, .2)
    .from(q('.lg-dot'), { scale: 0, duration: .4, ease: 'back.out(3)', stagger: .05 }, .7)
    .from(split.lines, { yPercent: 110, duration: 1, ease: 'expo.out', stagger: .08, onComplete: () => split?.revert() }, .5)
    .from(q('.lg-week'), { y: 30, opacity: 0, duration: .8, ease: 'expo.out', stagger: .04 }, .7)
    .from(q('.lg-f'), { y: 18, opacity: 0, duration: .7, ease: 'power3.out', stagger: .06 }, .3)
  gsap.to(q('.lg-track'), { xPercent: -50, duration: 40, ease: 'none', repeat: -1 })
})
onBeforeUnmount(() => split?.revert())
</script>

<template>
  <div ref="root" class="grid min-h-dvh gap-3 p-3 lg:grid-cols-[1.15fr_1fr]">
    <!-- Brand panel -->
    <section class="lg-panel relative flex min-h-[46vh] flex-col overflow-hidden rounded-[28px] bg-ink p-6 text-white md:p-10">
      <div class="bg-grid-dark pointer-events-none absolute inset-0" />
      <span class="lg-h pointer-events-none absolute inset-x-0 top-[72px] h-px origin-left bg-white/15" />
      <span class="lg-v pointer-events-none absolute inset-y-0 left-[7%] hidden w-px origin-top bg-white/15 md:block" />
      <span class="lg-v pointer-events-none absolute inset-y-0 right-[7%] hidden w-px origin-top bg-white/15 md:block" />
      <span v-for="x in ['left-[7%] -translate-x-1/2', 'right-[7%] translate-x-1/2']" :key="x" class="lg-dot pointer-events-none absolute top-[72px] hidden size-[7px] -translate-y-1/2 rounded-[1px] bg-brand md:block" :class="x" />

      <div class="relative flex h-8 items-center justify-between md:px-[calc(7%-2.5rem+1.25rem)]">
        <a :href="siteUrl" class="flex items-center gap-2.5 font-medium"><VbMark class="size-8" /> Venture Built <span class="font-hand text-[1.45rem] text-brand-300">Hub</span></a>
        <span class="label-mono hidden text-white/50 md:block">Members only</span>
      </div>

      <div class="relative mt-auto pt-16 md:px-[calc(7%-2.5rem+1.25rem)]">
        <p class="eyebrow-hand !text-[1.8rem] text-brand-300">Welcome back, builder.</p>
        <h1 class="lg-title mt-2 max-w-[14ch] pb-[0.1em] text-[clamp(2.6rem,5.4vw,5.6rem)] font-medium leading-[0.95] tracking-[-0.045em]">Learn. Build. Connect.</h1>
        <!-- One shared door for both tracks (audit §4): ecosystem copy, not a bootcamp headline. -->
        <div class="mt-5 flex flex-wrap gap-2">
          <span class="rounded-full bg-white/[.1] px-3.5 py-1.5 text-[13px] text-white/85 ring-1 ring-white/15">Learn at your pace</span>
          <span class="rounded-full bg-white/[.1] px-3.5 py-1.5 text-[13px] text-white/85 ring-1 ring-white/15">Accelerate your venture</span>
          <span class="rounded-full bg-white/[.1] px-3.5 py-1.5 text-[13px] text-white/85 ring-1 ring-white/15">Build with the community</span>
        </div>
      </div>

      <div class="relative -mx-6 mt-10 overflow-hidden md:-mx-10">
        <div class="lg-track flex w-max gap-2 pl-6 md:pl-10">
          <div v-for="(w, i) in [...weeks, ...weeks]" :key="i" class="lg-week w-44 shrink-0 rounded-2xl p-4" :class="w.kind === 'Grand Pitch' ? 'bg-sand text-ink' : w.kind ? 'bg-brand text-ink' : 'bg-white/[.07] ring-1 ring-white/10'">
            <p class="label-mono opacity-60">Week {{ String(w.n).padStart(2, '0') }} · {{ w.date }}</p>
            <p class="mt-6 line-clamp-2 text-sm font-medium leading-snug">{{ w.title }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Form -->
    <section class="relative grid place-items-center rounded-[28px] bg-white px-6 py-12 md:px-12">
      <div class="bg-grid pointer-events-none absolute inset-0 rounded-[28px] opacity-60" />
      <form class="relative w-full max-w-[400px]" novalidate @submit.prevent="submit">
        <p class="lg-f label-mono text-ink/45">Log in</p>
        <h2 class="lg-f mt-3 text-[2.4rem] font-medium leading-none tracking-[-0.04em]">Into the Hub</h2>
        <p class="lg-f mt-3 text-[15px] text-ink/60">Same email and password as your Venture Built Hub account.</p>

        <label class="lg-f mt-8 block"><span class="mb-1.5 block text-sm font-medium">Email</span>
          <input v-model="email" type="email" autocomplete="email" class="field h-12" placeholder="you@example.com" required></label>
        <label class="lg-f mt-4 block"><span class="mb-1.5 flex items-center justify-between text-sm font-medium">Password <NuxtLink to="/forgot" class="text-xs font-normal text-ink/50 hover:text-ink">Forgot password?</NuxtLink></span>
          <span class="relative block">
            <input v-model="password" :type="show ? 'text' : 'password'" autocomplete="current-password" class="field h-12 pr-16" required>
            <button type="button" class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink/50 hover:text-ink" @click="show = !show">{{ show ? 'Hide' : 'Show' }}</button>
          </span></label>

        <Transition enter-from-class="opacity-0 -translate-y-1" enter-active-class="transition duration-300">
          <p v-if="err" role="alert" class="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-sm">{{ err }}</p>
        </Transition>

        <button class="lg-f btn btn-ink mt-6 h-12 w-full text-[15px]" :disabled="busy">
          <span v-if="!busy" class="flex items-center gap-2">Enter the Hub <HubIcon name="arrow" :size="16" /></span>
          <span v-else class="size-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        </button>

        <GoogleSignIn class="lg-f" @done="u => navigateTo((route.query.next as string) || homeFor(u.role))" @error="m => (err = m)" />

        <p class="lg-f mt-8 text-center text-sm text-ink/55">Not a member yet? <NuxtLink to="/join" class="font-medium text-deep underline underline-offset-4">Create an account</NuxtLink></p>
      </form>
    </section>
  </div>
</template>
