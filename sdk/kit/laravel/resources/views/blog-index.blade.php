<div class="wrap py-16 md:py-24">
  <h1 class="title-1">{{ $page['title'] }}</h1>
  @if ($page['text'])
  <p class="lead mt-5 max-w-2xl">{{ $page['text'] }}</p>
  @endif
  <div class="mt-14"><x-article-list :articles="$page['articles']" /></div>
</div>
