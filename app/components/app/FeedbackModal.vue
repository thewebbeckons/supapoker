<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { z } from "zod";

const open = defineModel<boolean>({ required: true });
const posthog = usePostHog();

const feedbackKinds = [
  { label: "An idea", value: "idea" },
  { label: "A bug", value: "bug" },
  { label: "Something else", value: "other" },
];

const feedbackKindLabels = {
  idea: "Idea",
  bug: "Bug",
  other: "Feedback",
} as const;

const feedbackSchema = z.object({
  kind: z.enum(["idea", "bug", "other"]),
  title: z.string().trim().min(4, "Give me at least four characters to work with.").max(120, "Keep the headline under 120 characters."),
  details: z.string().trim().min(10, "A tiny bit more detail would help.").max(4000, "That is a magnificent amount of feedback. Please keep it under 4,000 characters."),
});

type FeedbackSchema = z.output<typeof feedbackSchema>;

const feedback = reactive<FeedbackSchema>({
  kind: "bug",
  title: "",
  details: "",
});

async function openFeedbackIssue(event: FormSubmitEvent<FeedbackSchema>) {
  posthog?.capture("feedback_drafted", { kind: event.data.kind });
  const kind = feedbackKindLabels[event.data.kind];
  const params = new URLSearchParams({
    title: `[${kind}] ${event.data.title.trim()}`,
    body: [
      `## ${kind}`,
      "",
      event.data.details.trim(),
      "",
      "---",
      "_Drafted from the SupaPoker feedback form._",
    ].join("\n"),
  });

  // A new tab keeps the current workspace view open.
  await navigateTo(
    `https://github.com/thewebbeckons/supapoker/issues/new?${params.toString()}`,
    { external: true, open: { target: "_blank", windowFeatures: { noopener: true, noreferrer: true } } },
  );
  open.value = false;
  feedback.title = "";
  feedback.details = "";
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Found a rough edge?"
    description="Send it over. This opens a prefilled GitHub issue draft for you to review."
    :ui="{
      content: 'sm:max-w-xl',
      header: 'border-b border-default',
    }"
  >
    <template #body>
      <UForm
        v-slot="{ loading }"
        :schema="feedbackSchema"
        :state="feedback"
        class="space-y-5"
        @submit="openFeedbackIssue"
      >
        <UFormField name="kind" label="Category" required>
          <USelect
            v-model="feedback.kind"
            :items="feedbackKinds"
            icon="i-lucide-message-square-dashed"
            class="w-full"
          />
        </UFormField>

        <UFormField name="title" label="Summary" required>
          <UInput
            v-model="feedback.title"
            placeholder="Short summary of the bug or idea"
            maxlength="120"
            class="w-full"
          />
        </UFormField>

        <UFormField name="details" label="Details" required>
          <UTextarea
            v-model="feedback.details"
            placeholder="What happened, what you expected, and any steps to reproduce…"
            :rows="5"
            autoresize
            :maxrows="9"
            maxlength="4000"
            class="w-full"
          />
        </UFormField>

        <div class="flex flex-col gap-3 border-t border-default pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="flex items-center gap-2 text-xs text-dimmed">
            <UIcon name="i-lucide-github" class="size-3.5 shrink-0" aria-hidden="true" />
            <span>You’ll review it on GitHub before posting.</span>
          </p>
          <UButton
            type="submit"
            color="primary"
            trailing-icon="i-lucide-arrow-up-right"
            :loading="loading"
          >
            {{ loading ? "Opening GitHub…" : "Draft issue" }}
          </UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>
