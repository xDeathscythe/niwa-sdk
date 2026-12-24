<div class="wrap">
  @if ($heading)
  <h2 class="text-soft mb-8">{{ $heading }}</h2>
  @endif
  <ul class="flex flex-wrap items-center gap-x-12 gap-y-8">
    @foreach ($items ?? [] as $item)
    <li><x-picture :value="$item" sizes="10rem" class="h-9 w-auto" /></li>
    @endforeach
  </ul>
</div>
