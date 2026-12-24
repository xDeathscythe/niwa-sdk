<div class="wrap">
  <x-heading :title="$heading" :$text />
  <ul class="grid gap-x-8 gap-y-12 md:grid-cols-3">
    @foreach ($items ?? [] as $item)
    <li class="border-ink border-t pt-5">
      <x-picture :value="$item['image']" :ratio="3 / 2" sizes="(min-width: 48rem) 33vw, 100vw" class="mb-5 w-full rounded" />
      <h3 class="title-3">{{ $item['heading'] }}</h3>
      @if ($item['text'])
      <p class="text-soft mt-2">{{ $item['text'] }}</p>
      @endif
      @if ($item['link'])
      <p class="mt-4"><x-site-link :value="$item['link']" class="text-link" /></p>
      @endif
    </li>
    @endforeach
  </ul>
</div>
