<?php

return [
    // Files are shared by all PHP processes of one machine. Several machines need a shared store such as redis.
    'default' => env('CACHE_STORE') ?: 'file',
];
