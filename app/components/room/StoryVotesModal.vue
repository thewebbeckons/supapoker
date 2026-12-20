<script lang="ts" setup>
const props = defineProps<{
    modelValue: boolean
    story: {
        id: string
        room_id: string
        title: string
    } | null
    cardValues: string[]
}>()

const emit = defineEmits<{
    (e: 'update:modelValue', value: boolean): void
}>()

const isOpen = computed({
    get: () => props.modelValue,
    set: (value) => emit('update:modelValue', value)
})

const votes = ref<Record<string, string>>({})
const isLoading = ref(false)
const loadError = ref<string | null>(null)
let requestId = 0

async function loadVotes() {
    const story = props.story
    if (!props.modelValue || !story) return

    const currentRequest = ++requestId
    isLoading.value = true
    loadError.value = null
    try {
        const result = await $fetch<Record<string, string>>(`/api/rooms/${story.room_id}/stories/${story.id}/votes`)
        if (currentRequest === requestId) votes.value = result
    } catch (error: any) {
        if (currentRequest !== requestId) return
        votes.value = {}
        loadError.value = error?.data?.message ?? 'Unable to load votes for this story.'
    } finally {
        if (currentRequest === requestId) isLoading.value = false
    }
}

// Only fetch while the modal is open; the selected story is shared with the
// edit and delete modals, which must not trigger vote requests.
watch([() => props.modelValue, () => props.story?.id], ([open, storyId]) => {
    if (open && storyId) {
        void loadVotes()
        return
    }
    if (!open) {
        requestId += 1
        isLoading.value = false
    }
}, { immediate: true })
</script>

<template>
    <UModal v-model:open="isOpen" :title="story?.title ?? 'Vote Results'"
        description="Historical vote results for this story" :ui="{ content: 'sm:max-w-2xl' }">
        <template #body>
            <div v-if="isLoading" class="flex justify-center py-8">
                <UProgress animation="carousel" />
            </div>
            <div v-else-if="loadError" class="flex flex-col items-center gap-3 py-8 text-center" role="alert">
                <p class="text-sm text-error-400">{{ loadError }}</p>
                <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-refresh-cw" label="Try again" @click="loadVotes" />
            </div>
            <RoomVoteResults v-else :votes="votes" :cards="cardValues" />
        </template>
    </UModal>
</template>
