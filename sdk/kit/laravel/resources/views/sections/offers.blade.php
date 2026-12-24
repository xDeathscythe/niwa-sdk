@use('App\Site\Niwa')
@php($offers = array_slice(Niwa::offers($language), 0, $count))
<div class="wrap">
  <x-heading :title="$heading" :$text />
  @if ($offers)
  <ul class="grid gap-8 md:grid-cols-3">
    @foreach ($offers as $offer)
    <li>
      <a href="{{ $offer['url'] }}" class="group block">
        @if ($offer['image'])
        <img src="{{ $offer['image'] }}" alt="{{ $offer['alt'] }}" loading="lazy" class="mb-4 aspect-4/3 w-full rounded object-cover">
        @endif
        <h3 class="title-3 group-hover:underline">{{ $offer['title'] }}</h3>
        <p class="text-soft mt-1">{{ $offer['price'] }}</p>
      </a>
    </li>
    @endforeach
  </ul>
  @else
  <p class="text-soft">{{ __('offersUnavailable') }}</p>
  @endif
</div>
