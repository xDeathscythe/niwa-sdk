@php($items ??= [])
<div class="wrap">
  <x-heading :title="$heading" />
  <div @class(['grid gap-10', 'md:grid-cols-2' => count($items) > 1])>
    @foreach ($items as $item)
    <figure>
      <blockquote class="font-display text-2xl leading-snug">{{ $item['quote'] }}</blockquote>
      <figcaption class="text-soft mt-5 flex items-center gap-3">
        <x-picture :value="$item['image']" :ratio="1" sizes="3rem" class="size-12 rounded-full" />
        <span><span class="text-ink block">{{ $item['person'] }}</span>{{ $item['position'] }}</span>
      </figcaption>
    </figure>
    @endforeach
  </div>
</div>
