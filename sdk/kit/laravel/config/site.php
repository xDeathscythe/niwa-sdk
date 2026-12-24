<?php

// env() works only in this folder: `php artisan optimize` on a server freezes the values.
$file = base_path('sanity/export.json');
// Languages and queries from the TypeScript files in sanity/, written by scripts/export.mjs.
$export = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
$project = env('SANITY_PROJECT_ID') ?: null;
preg_match('~^https?://[^/?#\s]+~i', (string) (env('SITE_URL') ?: 'http://localhost:3000'), $origin);

return [
    // Where `npm start` listens.
    'host' => env('HOST') ?: '127.0.0.1',
    'port' => (int) (env('PORT') ?: 3000),

    // Public address of the site, without a slash at the end.
    'origin' => strtolower($origin[0] ?? ''),
    // "user:password" for the whole site.
    'password' => env('SITE_PASSWORD') ?: null,

    'project' => $project,
    'dataset' => env('SANITY_DATASET') ?: 'production',
    // `npm run dev` serves the example content at SANITY_API_HOST until a project is connected.
    'api' => env('SANITY_API_HOST') ?: ($project ? "https://{$project}.api.sanity.io" : null),
    'version' => $export['apiVersion'] ?? '',
    'read_token' => env('SANITY_READ_TOKEN') ?: null,
    'write_token' => env('SANITY_WRITE_TOKEN') ?: null,
    'webhook_secret' => env('SANITY_WEBHOOK_SECRET') ?: null,

    'queries' => $export['queries'] ?? [],
    'languages' => array_column($export['languages'] ?? [], null, 'id'),
    'default_language' => $export['defaultLanguage'] ?? 'en',

    'mail' => [
        'key' => env('RESEND_API_KEY') ?: null,
        'from' => env('CONTACT_FROM') ?: null,
        'to' => env('CONTACT_TO') ?: null,
    ],
    'turnstile' => [
        'key' => env('TURNSTILE_SITE_KEY') ?: null,
        'secret' => env('TURNSTILE_SECRET_KEY') ?: null,
    ],
    // kit:niwa
    'niwa' => [
        'store' => env('NIWA_STORE') ?: null,
        'base' => env('NIWA_BASE') ?: 'https://hub.niwachat.com',
    ],
    // /kit:niwa
];
