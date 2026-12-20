<script setup lang="ts">
import type { Story } from '~/types/room'

const props = defineProps<{
    story: Story
}>()

const timer = ref('00:00')
let timerInterval: ReturnType<typeof setInterval> | null = null

function render(start: number) {
    // Clamp so a client clock that lags the server never shows negative time.
    const diff = Math.max(0, Math.floor((Date.now() - start) / 1000))
    const minutes = Math.floor(diff / 60).toString().padStart(2, '0')
    const seconds = (diff % 60).toString().padStart(2, '0')
    timer.value = `${minutes}:${seconds}`
}

function startTimer(startTime: string) {
    stopTimer()
    if (!import.meta.client) return

    const start = new Date(startTime).getTime()
    render(start)
    timerInterval = setInterval(() => render(start), 1000)
}

function stopTimer() {
    if (!timerInterval) return
    clearInterval(timerInterval)
    timerInterval = null
}

// Restart only when voting begins on a story. Renaming a story mid-vote bumps
// updated_at, and must not reset the clock.
watch(() => [props.story?.id, props.story?.status] as const, ([, status]) => {
    if (status === 'voting') {
        startTimer(props.story.updated_at)
    } else {
        stopTimer()
        timer.value = '00:00'
    }
}, { immediate: true })

onUnmounted(stopTimer)
</script>

<template>
    <div class="room-timer flex items-center gap-1.5 text-primary-500 font-mono text-sm">
        <UIcon name="i-lucide-clock" class="w-4 h-4" aria-hidden="true" />
        <span aria-label="Time since voting started">{{ timer }}</span>
    </div>
</template>
