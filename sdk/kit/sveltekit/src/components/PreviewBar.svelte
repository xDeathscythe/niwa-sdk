<script lang="ts">
  import { words } from '../i18n/index.ts'

  const { language }: { language: string } = $props()
  const t = $derived(words(language))
</script>

<form action="/api/draft/disable" method="post" class="preview-bar">
  {t.previewing} <button type="submit">{t.stopPreview}</button>
</form>
