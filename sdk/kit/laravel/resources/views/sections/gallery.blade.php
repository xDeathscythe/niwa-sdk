<div class="wrap">
  <x-heading :title="$heading" />
  <ul class="grid grid-cols-2 gap-4 md:grid-cols-3">
    @foreach ($items ?? [] as $item)
    <li><x-picture :value="$item" :ratio="1" sizes="(min-width: 48rem) 33vw, 50vw" class="w-full rounded" /></li>
    @endforeach
  </ul>
</div>
