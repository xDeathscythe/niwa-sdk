@use('App\Site\Languages')
@props(['articles'])
@if ($articles)
<ul class="grid gap-x-8 gap-y-12 md:grid-cols-3">
  @foreach ($articles as $article)
  <li>
    <a href="{{ $article['path'] }}" class="group block">
      {{-- The cover keeps its name on both pages, so the browser moves it from the list to the article. --}}
      <x-picture :value="$article['cover']" :ratio="3 / 2" sizes="(min-width: 48rem) 33vw, 100vw" class="mb-4 w-full rounded" :name="$article['_id']" />
      <h3 class="title-3 group-hover:underline">{{ $article['title'] }}</h3>
    </a>
    <p class="text-soft mt-2">{{ $article['excerpt'] }}</p>
    <p class="text-soft mt-3 text-sm"><time datetime="{{ $article['publishedAt'] }}">{{ Languages::date($article['publishedAt'] ?? '', app()->getLocale()) }}</time>{{ ($article['category'] ?? null) ? ", {$article['category']}" : '' }}</p>
  </li>
  @endforeach
</ul>
@else
<p class="text-soft">{{ __('noArticles') }}</p>
@endif
