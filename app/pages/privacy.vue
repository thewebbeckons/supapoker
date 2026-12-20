<script setup lang="ts">
useSeoMeta({
    title: 'Privacy Policy | SupaPoker',
    description: 'What SupaPoker collects, why, and who processes it. We never sell your data.',
})

const lastUpdated = 'November 21, 2026'

const processors = [
    { name: 'Cloudflare', purpose: 'Hosting, databases, avatar storage, and the Turnstile bot check on sign-up and sign-in.' },
    { name: 'PostHog', purpose: 'Product analytics, error tracking, and server request logs.' },
    { name: 'Resend', purpose: 'Delivering account emails such as confirmations and password resets.' },
    { name: 'GitHub', purpose: 'Signing in, if you choose “Continue with GitHub”.' },
]
</script>

<template>
    <UContainer class="py-12 max-w-3xl">
        <div class="space-y-8">
            <div>
                <h1 class="text-3xl font-bold mb-4">Privacy Policy</h1>
                <p class="text-muted">
                    Last updated: {{ lastUpdated }}
                </p>
            </div>

            <div class="space-y-10 text-toned leading-relaxed">
                <section class="space-y-4">
                    <h2 class="text-xl font-semibold text-highlighted">The short version</h2>
                    <p>
                        SupaPoker collects what it needs to run planning poker rooms and to understand how the
                        product is used. We do not sell your personal information, and we do not use it for advertising.
                    </p>
                </section>

                <section class="space-y-4">
                    <h2 class="text-xl font-semibold text-highlighted">What we store</h2>
                    <ul class="list-disc pl-5 space-y-2">
                        <li>
                            <strong class="text-highlighted">Accounts:</strong> your email address, display name,
                            optional avatar, and a hashed password. If you sign in with GitHub, we receive your
                            GitHub name, email, and profile image.
                        </li>
                        <li>
                            <strong class="text-highlighted">Rooms:</strong> room names and descriptions, stories,
                            who joined each room, and the votes cast in each round.
                        </li>
                        <li>
                            <strong class="text-highlighted">Guests:</strong> a guest session with the display name
                            you choose. Guest accounts and the rooms they own are deleted after 30 days of inactivity.
                        </li>
                    </ul>
                </section>

                <section class="space-y-4">
                    <h2 class="text-xl font-semibold text-highlighted">Analytics and logs</h2>
                    <p>
                        We use <a href="https://posthog.com" target="_blank" rel="noopener noreferrer"
                            class="text-primary hover:underline">PostHog</a> to understand how SupaPoker is used and to
                        catch errors.
                    </p>
                    <ul class="list-disc pl-5 space-y-2">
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

                <section class="space-y-4">
                    <h2 class="text-xl font-semibold text-highlighted">Who processes your data</h2>
                    <dl class="divide-y divide-default border border-default">
                        <div v-for="processor in processors" :key="processor.name" class="grid gap-1 p-4 sm:grid-cols-[8rem_1fr]">
                            <dt class="font-medium text-highlighted">{{ processor.name }}</dt>
                            <dd>{{ processor.purpose }}</dd>
                        </div>
                    </dl>
                </section>

                <section class="space-y-4">
                    <h2 class="text-xl font-semibold text-highlighted">Questions or deletion requests</h2>
                    <p>
                        To ask a question or have your account and data deleted, open an issue on
                        <a href="https://github.com/thewebbeckons/supapoker/issues" target="_blank" rel="noopener noreferrer"
                            class="text-primary hover:underline">GitHub</a>.
                    </p>
                </section>
            </div>
        </div>
    </UContainer>
</template>
