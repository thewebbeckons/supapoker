<script setup lang="ts">
useSeoMeta({
  title: "Privacy Policy | SupaPoker",
  description: "What SupaPoker collects, why, and who processes it. We never sell your data.",
});

const lastUpdated = "November 21, 2026";

const processors = [
  { name: "Cloudflare", purpose: "Hosting, databases, avatar storage, and the Turnstile bot check on sign-up and sign-in." },
  { name: "PostHog", purpose: "Product analytics, error tracking, and server request logs." },
  { name: "Resend", purpose: "Delivering account emails such as confirmations and password resets." },
  { name: "GitHub", purpose: "Signing in, if you choose “Continue with GitHub”." },
];
</script>

<template>
  <article class="mx-auto max-w-3xl space-y-10 py-6 sm:py-10">
    <header class="space-y-3 border-b border-default pb-8">
      <h1 class="display text-4xl text-highlighted sm:text-5xl">Privacy Policy</h1>
      <p class="font-mono text-xs text-dimmed">
        Last updated: {{ lastUpdated }}
      </p>
    </header>

    <div class="divide-y divide-default text-sm leading-relaxed text-toned sm:text-base">
      <section class="space-y-4 pb-8">
        <h2 class="text-lg font-medium text-highlighted sm:text-xl">The short version</h2>
        <p>
          SupaPoker collects what it needs to run planning poker rooms and to understand how the
          product is used. We do not sell your personal information, and we do not use it for advertising.
        </p>
      </section>

      <section class="space-y-4 py-8">
        <h2 class="text-lg font-medium text-highlighted sm:text-xl">What we store</h2>
        <ul class="list-disc space-y-2.5 pl-5">
          <li>
            <strong class="font-medium text-highlighted">Accounts:</strong> your email address, display name,
            optional avatar, and a hashed password. If you sign in with GitHub, we receive your
            GitHub name, email, and profile image.
          </li>
          <li>
            <strong class="font-medium text-highlighted">Rooms:</strong> room names and descriptions, stories,
            who joined each room, and the votes cast in each round.
          </li>
          <li>
            <strong class="font-medium text-highlighted">Guests:</strong> a guest session with the display name
            you choose. Guest accounts and the rooms they own are deleted after 30 days of inactivity.
          </li>
        </ul>
      </section>

      <section class="space-y-4 py-8">
        <h2 class="text-lg font-medium text-highlighted sm:text-xl">Analytics and logs</h2>
        <p>
          We use
          <a
            href="https://posthog.com"
            target="_blank"
            rel="noopener noreferrer"
            class="text-signal-400 underline-offset-2 hover:underline"
          >PostHog</a>
          to understand how SupaPoker is used and to catch errors.
        </p>
        <ul class="list-disc space-y-2.5 pl-5">
          <li>
            PostHog records page views, product events (for example “room created” or “votes
            revealed”), and errors. It uses a cookie and local storage to recognize your browser
            between visits.
          </li>
          <li>
            When you are signed in with a registered account, these events are linked to your
            account ID.
          </li>
          <li>
            Server request logs include your browser’s user agent and an approximate location
            derived from your IP address.
          </li>
          <li>
            Credentials in URLs, such as password reset tokens, are masked before they are sent.
          </li>
        </ul>
      </section>

      <section class="space-y-4 py-8">
        <h2 class="text-lg font-medium text-highlighted sm:text-xl">Who processes your data</h2>
        <dl class="divide-y divide-default border border-default bg-muted">
          <div v-for="processor in processors" :key="processor.name" class="grid gap-1 px-4 py-3.5 sm:grid-cols-[8.5rem_1fr] sm:gap-4">
            <dt class="font-medium text-highlighted">{{ processor.name }}</dt>
            <dd class="text-muted">{{ processor.purpose }}</dd>
          </div>
        </dl>
      </section>

      <section class="space-y-4 pt-8">
        <h2 class="text-lg font-medium text-highlighted sm:text-xl">Questions or deletion requests</h2>
        <p>
          To ask a question or have your account and data deleted, open an issue on
          <a
            href="https://github.com/thewebbeckons/supapoker/issues"
            target="_blank"
            rel="noopener noreferrer"
            class="text-signal-400 underline-offset-2 hover:underline"
          >GitHub</a>.
        </p>
      </section>
    </div>
  </article>
</template>
