<script setup lang="ts">
// The Privacy Notice and Community Guidelines, word for word from the current Hub, shown in a panel over the page.
defineProps<{ kind: 'privacy' | 'guidelines' | null; inline?: boolean }>()   // inline: as a page (/privacy, /terms), not a panel
defineEmits<{ close: [] }>()
</script>
<template>
  <div v-if="kind" :class="inline ? 'px-4 py-8 md:py-14' : 'fixed inset-0 z-[90] grid place-items-center bg-ink/60 p-4'" @click.self="!inline && $emit('close')" @keydown.esc="$emit('close')">
    <div class="legal w-full max-w-[640px] rounded-3xl bg-white p-7 text-[14.5px] leading-relaxed text-ink md:p-9" :class="inline ? 'mx-auto' : 'max-h-[85dvh] overflow-y-auto'" :role="inline ? undefined : 'dialog'" :aria-modal="inline ? undefined : 'true'">
      <button v-if="!inline" type="button" class="float-right -mt-2 text-3xl leading-none text-ink/50 hover:text-ink" aria-label="Close" @click="$emit('close')">&times;</button>
      <template v-if="kind === 'privacy'">
        <h2 class="text-2xl font-medium tracking-tight">Privacy Notice</h2>
        <p class="mt-1.5 text-ink/60">How Venture Built uses your information, in plain language. Last updated November 2026.</p>
        <div>
      <h3>Who we are</h3>
      <p>Venture Built is a student entrepreneurship community. The hub is where members learn, build, meet each other and find opportunities. In this notice, &ldquo;we&rdquo; means the Venture Built team.</p>

      <h3>What we collect</h3>
      <ul>
        <li><b>Your account:</b> your name, email address and a password (we store it scrambled, never in plain text).</li>
        <li><b>If you sign in with Google:</b> Google tells us your name and your verified email address, and nothing else. We use them only to create your account and sign you in. We never see your Google password.</li>
        <li><b>Your profile, if you add one:</b> photo, short bio, department and year, skills, interests, links, and what you&rsquo;re building or looking for. All of it is optional.</li>
        <li><b>What you do in the hub:</b> modules you complete, sessions you attend, My Journey entries, assignments you submit, projects you add, problems you&rsquo;re interested in, and applications to Club or Cohort programmes.</li>
        <li><b>What you post:</b> Community room posts, messages to people you&rsquo;re connected with, and connection requests.</li>
        <li><b>Whether you follow our pages:</b> if you tick &ldquo;I&rsquo;m following&rdquo; for our LinkedIn or Instagram, we note that you did and when. It&rsquo;s optional, we can&rsquo;t check it, and you can untick it any time.</li>
        <li><b>Basic technical information:</b> when you were last active, and the logs our hosting providers keep to run and secure the service.</li>
      </ul>

      <h3>Why we use it</h3>
      <ul>
        <li>To run your account and the programmes you join.</li>
        <li>To show your profile and projects to other members, the way you choose in Privacy.</li>
        <li>To keep the community safe: handling reports, removing harmful content and suspending accounts when needed.</li>
        <li>To understand how the hub is used and improve it. This is done with counts and summaries.</li>
        <li>To send you notices about the hub, such as announcements.</li>
      </ul>

      <h3>Who can see what</h3>
      <ul>
        <li><b>Your email address</b> is never shown to other members. Only the Venture Built team can see it.</li>
        <li><b>Other members</b> in your chapter, and people you&rsquo;re connected with, can see the profile details you add, unless you switch on &ldquo;Keep my profile private&rdquo; or hide yourself from the directory in Privacy.</li>
        <li><b>Community rooms</b> are open to everyone in them, and the Venture Built team can read room posts to keep them safe.</li>
        <li><b>Private messages</b> are between you and the other person. The team only looks at a conversation if someone reports it.</li>
        <li><b>Club and Cohort members</b> appear by name, with an effort score, on their programme&rsquo;s leaderboard. This is part of taking part in those programmes.</li>
        <li><b>The Venture Built team</b> can see member accounts and activity, so we can run programmes, give support and keep people safe.</li>
      </ul>

      <h3>Who we share it with</h3>
      <p>We don&rsquo;t sell your information. We use trusted services to run the hub, such as for hosting, our database, file storage and, when switched on, email. They handle data only to provide that service, and may store it on servers outside Nigeria. We will not share your profile with investors, companies or other outside organisations without asking you first. The one exception is a choice you make: if you ask to be listed for mentors, and the Venture Built team approves it, approved mentors can see your name, department, project, pitch and progress counts, never your email. They cannot contact you directly: the team introduces people, and you decide whether to meet. Only members aged 18 or over can be listed, and you can withdraw at any time.</p>

      <h3>Your choices and rights</h3>
      <ul>
        <li>Change what you share any time: edit your profile, use Privacy and Notifications, or block someone.</li>
        <li>You can ask to see the information we hold about you, ask us to correct it, or ask us to delete your account and information. You can also withdraw your agreement to this notice, which means closing your account.</li>
        <li>We keep your information while your account is open. Some records, such as safety reports, may be kept longer when needed to protect people.</li>
        <li>We aim to handle personal data in line with applicable data protection law, including the Nigeria Data Protection Act 2023.</li>
      </ul>

      <h3>Under 18</h3>
      <p>Some members are under 18. If you are, please make sure a parent or guardian knows you&rsquo;re joining. Use Privacy to control who can find and contact you. If something makes you uncomfortable, report it or block the person, and tell a trusted adult.</p>

      <h3>Keeping it secure</h3>
      <p>We take sensible steps to protect your information, but no online service is perfectly secure. Please choose a strong password and don&rsquo;t share it.</p>

      <h3>Changes and contact</h3>
      <p>If we change this notice in a way that matters, we&rsquo;ll tell you in the hub. To ask a question or make a request about your information, contact the Venture Built team through <span><a href="mailto:venturebuiltclub@gmail.com">venturebuiltclub@gmail.com</a></span>.</p>
        </div>
      </template>
      <template v-else>
        <h2 class="text-2xl font-medium tracking-tight">Community guidelines</h2>
        <p class="mt-1.5 text-ink/60">Venture Built is a place to learn and build together. Some members are under 18, so these apply everywhere in the hub.</p>
        <ul class="gl-list">
      <li><b>Be respectful.</b> Disagree with ideas, never attack people.</li>
      <li><b>No harassment or bullying.</b> That includes repeated unwanted messages.</li>
      <li><b>Keep it appropriate.</b> Profile photos and messages should be fine to show anyone.</li>
      <li><b>No spam or scams.</b> Don&rsquo;t sell, recruit for schemes or ask for money.</li>
      <li><b>Protect privacy.</b> Don&rsquo;t share other people&rsquo;s personal details or private chats.</li>
      <li><b>Be yourself.</b> Don&rsquo;t pretend to be someone else.</li>
      <li><b>Who can see what.</b> Community rooms are open to everyone in them, and the Venture Built team can read room posts. Private chats are only looked at if someone reports them.</li>
      <li><b>Say something.</b> If anything feels off, report it. You won&rsquo;t get in trouble for reporting in good faith.</li>
    </ul>
      </template>
    </div>
  </div>
</template>
<style scoped>
.legal :deep(h3) { margin: 1.3rem 0 .35rem; font-weight: 600; }
.legal :deep(ul) { list-style: disc; padding-left: 1.2rem; }
.legal :deep(li), .legal :deep(p) { margin-top: .35rem; }
</style>
