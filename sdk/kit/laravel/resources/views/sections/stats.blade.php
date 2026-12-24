<div class="wrap">
  <x-heading :title="$heading" />
  <dl class="grid grid-cols-2 gap-8 md:grid-cols-4">
    @foreach ($items ?? [] as $item)
    <div class="flex flex-col-reverse justify-end">
      <dt class="text-soft mt-1">{{ $item['label'] }}</dt>
      <dd class="font-display text-5xl">{{ $item['value'] }}</dd>
    </div>
    @endforeach
  </dl>
</div>
