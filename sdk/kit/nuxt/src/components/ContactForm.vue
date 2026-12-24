<script setup lang="ts">
  import { words } from '../i18n/index.ts'

  /** Works without JavaScript. With it, the page stays in place and the answer appears under the button. */
  const { language } = defineProps<{ language: string; path: string }>()
  const t = words(language)
  const siteKey = process.env.TURNSTILE_SITE_KEY
  if (siteKey)
    useHead({ script: [{ src: 'https://challenges.cloudflare.com/turnstile/v0/api.js', async: true, defer: true }] })
  const answers = ['formSent', 'formInvalid', 'formTooMany', 'formFailed'] as const
</script>

<template>
  <site-form>
    <form
      action="/api/contact"
      method="post"
      class="grid gap-5"
      :data-sending="t.formSending"
      :data-failed="t.formFailed"
    >
      <input type="hidden" name="page" :value="path" />
      <input type="hidden" name="language" :value="language" />
      <label class="field">
        {{ t.formName }}
        <input name="name" autocomplete="name" required maxlength="120" />
      </label>
      <label class="field">
        {{ t.formEmail }}
        <input name="email" type="email" autocomplete="email" required maxlength="254" />
      </label>
      <label class="field">
        {{ t.formMessage }}
        <textarea name="message" rows="6" required minlength="5" maxlength="5000"></textarea>
      </label>
      <!-- People do not see this field. Programs that fill in everything do. -->
      <div hidden>
        <label>
          Website
          <input name="website" tabindex="-1" autocomplete="off" />
        </label>
      </div>
      <div v-if="siteKey" class="cf-turnstile" :data-sitekey="siteKey" :data-language="language"></div>
      <p><button type="submit" class="button">{{ t.formSend }}</button></p>
      <p role="status" data-status=""></p>
      <p v-for="id in answers" :id :key="id" class="form-answer">{{ t[id] }}</p>
    </form>
  </site-form>
</template>
