<?php

return [
    // Addresses of proxies in front of the web server, with commas. Only their X-Forwarded-For names the visitor.
    'proxies' => env('TRUSTED_PROXIES') ?: null,
];
