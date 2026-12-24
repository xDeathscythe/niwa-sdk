<?php

use App\Http\Controllers\ContactController;
use App\Http\Controllers\PageController;
use App\Http\Controllers\PreviewController;
use App\Http\Controllers\WebhookController;
use Illuminate\Support\Facades\Route;

Route::post('/api/contact', ContactController::class);
Route::post('/api/revalidate', WebhookController::class);
Route::get('/api/draft/enable', [PreviewController::class, 'enable']);
Route::match(['get', 'post'], '/api/draft/disable', [PreviewController::class, 'disable']);

// Pages have their address in Sanity, so content never gets a route here.
Route::get('/{path?}', PageController::class)->where('path', '.*');
