@use('App\Site\Languages')
<article class="wrap py-16 md:py-24">
  <h1 class="title-1">{{ $page['title'] }}</h1>
  @if ($page['validFrom'])
  <p class="text-soft mt-4">{{ __('validFrom') }} {{ Languages::date($page['validFrom'], $language) }}</p>
  @endif
  <x-rich-text :value="$page['body']" class="mt-12" />
</article>
