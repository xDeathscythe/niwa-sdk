<script lang="ts">
  import { page } from '$app/state'
  import Scripts from '../../components/Scripts.svelte'
  import Shell from '../../components/Shell.svelte'
  import '../../styles.css'

  const { data, children } = $props()
</script>

<Shell site={data.site} language={data.language} translations={page.data.page?.translations} preview={data.draft}>
  {@render children()}
</Shell>
<Scripts language={data.language} preview={data.draft} />
