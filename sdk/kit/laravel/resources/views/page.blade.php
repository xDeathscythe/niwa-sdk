{{-- Picks the view for a document type. A type without its own view shows its sections. --}}
@extends('shell')
@section('content')
@if ($page['_type'] === 'legal')
@include('legal')
{{-- kit:blog --}}
@elseif ($page['_type'] === 'article')
@include('article')
@elseif ($page['_type'] === 'blogIndex')
@include('blog-index')
{{-- /kit:blog --}}
@else
@if (($page['sections'][0]['_type'] ?? null) !== 'hero')
<div class="wrap pt-16 md:pt-24">
  <h1 class="title-1">{{ $page['title'] }}</h1>
</div>
@endif
@foreach ($page['sections'] ?? [] as $section)
{{-- The view has the name of the section, and every field of the query is a variable in it. One without a view is left out. --}}
@php($view = "sections.{$section['_type']}")
@php($content = view()->exists($view) ? trim(view($view, [...$section, 'page' => $page, 'language' => $language])->render()) : '')
@if ($content !== '')
<section @if ($section['anchor'] ?? null) id="{{ $section['anchor'] }}" @endif class="{{ $section['_type'] === 'hero' ? '' : 'mt-20 md:mt-28' }}" @if ($preview) data-sanity="id={{ $page['_id'] }};type={{ $page['_type'] }};path=sections:{{ $section['_key'] }};base=%2Fstudio" @endif>
{!! $content !!}
</section>
@endif
@endforeach
@endif
@endsection
