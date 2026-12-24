<figure @class(['wrap' => $width !== 'full'])>
  <x-media :value="$media" class="w-full" />
  @if ($caption)
  <figcaption @class(['text-soft mt-3 text-sm', 'wrap' => $width === 'full'])>{{ $caption }}</figcaption>
  @endif
</figure>
