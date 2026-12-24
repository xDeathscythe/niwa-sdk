<div class="wrap grid items-center gap-12 md:grid-cols-2">
  <div @class(['md:order-last' => $side === 'left'])>
    <h2 class="title-2">{{ $heading }}</h2>
    <x-rich-text :value="$body" class="mt-5" />
    <x-buttons :$links />
  </div>
  <x-media :value="$media" :ratio="4 / 3" sizes="(min-width: 48rem) 50vw, 100vw" class="w-full rounded" />
</div>
