{{-- Prints what App\Site\Seo made. Without a page nothing is indexed. --}}
@if (! isset($seo))
<title>{{ __('notFoundTitle') }} | {{ $site['name'] }}</title>
<meta name="robots" content="noindex, nofollow">
@else
<title>{{ $seo['title'] }}</title>
@if (! $seo['index'])
<meta name="robots" content="noindex, nofollow">
@endif
<meta name="description" content="{{ $seo['description'] }}">
<link rel="canonical" href="{{ $seo['canonical'] }}">
@foreach ($seo['alternates'] as $item)
<link rel="alternate" hreflang="{{ $item['language'] }}" href="{{ $item['url'] }}">
@endforeach
@if ($seo['markdown'])
<link rel="alternate" type="text/markdown" href="{{ $seo['markdown'] }}">
@endif
<meta property="og:type" content="{{ $seo['type'] }}">
<meta property="og:title" content="{{ $seo['title'] }}">
<meta property="og:description" content="{{ $seo['description'] }}">
<meta property="og:url" content="{{ $seo['canonical'] }}">
<meta property="og:site_name" content="{{ $site['name'] }}">
<meta property="og:locale" content="{{ $seo['locale'] }}">
@if ($seo['image'])
<meta property="og:image" content="{{ $seo['image']['url'] }}">
<meta property="og:image:width" content="{{ $seo['image']['width'] }}">
<meta property="og:image:height" content="{{ $seo['image']['height'] }}">
<meta property="og:image:alt" content="{{ $seo['image']['alt'] }}">
@endif
@if ($seo['type'] === 'article')
<meta property="article:published_time" content="{{ $page['publishedAt'] }}">
<meta property="article:modified_time" content="{{ $page['_updatedAt'] }}">
@endif
<meta name="twitter:card" content="{{ $seo['image'] ? 'summary_large_image' : 'summary' }}">
{{-- Seo::json escapes "<", so content cannot end the script. --}}
<script type="application/ld+json">{!! $structured !!}</script>
@endif
