<script setup lang="ts">
useHead({
    title: 'Privacy Policy | Supapoker',
    meta: [
        { name: 'description', content: 'Our commitment to your privacy. No data selling, privacy-first analytics.' }
    ]
})

const lastUpdated = 'August 10, 2026'
</script>
<template>
    <UContainer class="py-12 max-w-3xl">
        <div class="space-y-8">
            <div>
                <h1 class="text-3xl font-bold mb-4">Privacy Policy</h1>
                <p class="text-gray-500 dark:text-gray-400">
                    Last updated: {{ lastUpdated }}
                </p>
            </div>

            <div class="prose dark:prose-invert max-w-none">
                <section class="space-y-4">
                    <h2 class="text-xl font-semibold">Your Data is Yours</h2>
                    <p>
                        At Supapoker, we believe in privacy by default. We generally do not collect personal information
                        unless it is necessary for the operation of our service.
                    </p>
                    <UCard class="bg-gray-50 dark:bg-gray-900 border-none ring-1 ring-gray-200 dark:ring-gray-800">
                        <div class="flex items-center gap-3">
                            <UIcon name="i-lucide-shield-check" class="w-6 h-6 text-green-500" />
                            <p class="font-medium">We do not sell your personal information to anyone.</p>
                        </div>
                    </UCard>
                </section>

                <section class="space-y-4 mt-8">
                    <h2 class="text-xl font-semibold">Analytics</h2>
                    <p>
                        We use a self-hosted instance of <a href="https://github.com/RavelloH/InsightFlare"
                            target="_blank" rel="noopener noreferrer"
                            class="text-primary hover:underline">InsightFlare</a> for privacy-friendly web analytics.
                        It measures visits, site performance, and a small set of product interactions so we can improve
                        Supapoker.
                    </p>
                    <ul class="list-disc pl-5 space-y-2 text-gray-600 dark:text-gray-300">
                        <li>No cookies are used for analytics purposes.</li>
                        <li>No cross-site tracking.</li>
                        <li>Raw IP addresses are not stored; Cloudflare is used for location resolution.</li>
                        <li>
                            When you are signed in, analytics activity may be associated with your account ID and
                            display name.
                        </li>
                        <li>
                            InsightFlare retains filterable analytics data, including any associated account ID and
                            display name, for up to one year. Older data may be compressed and retained for trend
                            reporting but cannot be filtered.
                        </li>
                        <li>Product events may include room or story IDs and the estimate selected during a vote.</li>
                    </ul>
                </section>

                <section class="space-y-4 mt-8">
                    <h2 class="text-xl font-semibold">Contact Us</h2>
                    <p>
                        If you have any questions about this Privacy Policy, please contact us.
                    </p>
                </section>
            </div>
        </div>
    </UContainer>
</template>
