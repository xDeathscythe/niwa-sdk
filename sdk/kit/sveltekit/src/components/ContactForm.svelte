<!-- @component Works without JavaScript. With it, the page stays in place and the answer appears under the button. -->
<script lang="ts">
  import { words } from '../i18n/index.ts'

  const { language, path }: { language: string; path: string } = $props()
  const t = $derived(words(language))
  const siteKey = process.env.TURNSTILE_SITE_KEY
</script>

<site-form>
  <form action="/api/contact" method="post" class="grid gap-5" data-sending={t.formSending} data-failed={t.formFailed}>
    <input type="hidden" name="page" value={path} />
    <input type="hidden" name="language" value={language} />
    <label class="field">
      {t.formName}
      <input name="name" autocomplete="name" required maxlength={120} />
    </label>
    <label class="field">
      {t.formEmail}
      <input name="email" type="email" autocomplete="email" required maxlength={254} />
    </label>
    <label class="field">
      {t.formMessage}
      <textarea name="message" rows={6} required minlength={5} maxlength={5000}></textarea>
    </label>
    <!-- People do not see this field. Programs that fill in everything do. -->
    <div hidden>
      <label>
        Website
        <input name="website" tabindex={-1} autocomplete="off" />
      </label>
    </div>
    {#if siteKey}
      <div class="cf-turnstile" data-sitekey={siteKey} data-language={language}></div>
    {/if}
    <p><button type="submit" class="button">{t.formSend}</button></p>
    <p role="status" data-status=""></p>
    {#each ['formSent', 'formInvalid', 'formTooMany', 'formFailed'] as const as id}
      <p {id} class="form-answer">{t[id]}</p>
    {/each}
  </form>
  {#if siteKey}
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  {/if}
</site-form>
