<?php

// The other settings are those of Laravel: vendor/laravel/framework/config/app.php.
return [
    // Shows errors with their source. `npm run dev` sets it, and nothing else should.
    'debug' => (bool) env('SITE_DEV'),
];
