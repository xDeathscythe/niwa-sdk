@props(['links'])
@if ($links)
<p class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
  @foreach ($links as $link)
  <x-site-link :value="$link" :class="$loop->first ? 'button' : 'text-link'" />
  @endforeach
</p>
@endif
