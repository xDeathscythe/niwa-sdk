@use('App\Site\Languages')
@php($author = $page['author'])
<article class="wrap py-14 md:py-20">
  @if ($page['index'])
  <p class="mb-8"><a href="{{ $page['index']['path'] }}" class="text-link">{{ $page['index']['title'] }}</a></p>
  @endif
  <header class="max-w-3xl">
    <h1 class="title-1">{{ $page['title'] }}</h1>
    <p class="lead mt-6">{{ $page['excerpt'] }}</p>
    <p class="text-soft mt-6">
      @if ($author)
      {{ __('by') }} {{ $author['name'] }},
      @endif
      @if ($page['publishedAt'])
      <time datetime="{{ $page['publishedAt'] }}">{{ Languages::date($page['publishedAt'], $language) }}</time>
      @endif
    </p>
  </header>
  <x-picture :value="$page['cover']" :ratio="2" first class="my-12 w-full rounded" :name="$page['_id']" />
  <x-rich-text :value="$page['body']" />
  @if ($author['bio'] ?? null)
  <footer class="border-line mt-16 flex max-w-2xl items-start gap-5 border-t pt-8">
    <x-picture :value="$author['image']" :ratio="1" sizes="4rem" class="size-16 rounded-full" />
    <div>
      <p>
        @if ($author['url'])
        <a href="{{ $author['url'] }}" class="text-link">{{ $author['name'] }}</a>
        @else
        {{ $author['name'] }}
        @endif
      </p>
      <p class="text-soft mt-1">{{ $author['bio'] }}</p>
    </div>
  </footer>
  @endif
</article>
