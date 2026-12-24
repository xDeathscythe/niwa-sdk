@php($shape = $media ? $layout ?? 'split' : 'text')
<div @class([
  'wrap pt-20 pb-10 md:pt-28' => $shape === 'text',
  'wrap grid items-center gap-12 pt-14 md:grid-cols-[1.1fr_1fr] md:pt-20' => $shape === 'split',
])>
  <div @class(['wrap pt-16 pb-12 md:pt-24' => $shape === 'cover'])>
    <div class="{{ $layout === 'text' ? 'max-w-4xl' : 'max-w-2xl' }}">
      <h1 class="title-1">{{ $heading }}</h1>
      @if ($text)
      <p class="lead mt-6">{{ $text }}</p>
      @endif
      <x-buttons :$links />
    </div>
  </div>
  @if ($shape === 'cover')
  <x-media :value="$media" :ratio="21 / 9" first class="w-full" />
  @elseif ($shape === 'split')
  <x-media :value="$media" :ratio="4 / 5" sizes="(min-width: 48rem) 45vw, 100vw" first class="w-full rounded" />
  @endif
</div>
