<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Post extends Model
{
    use HasFactory;

    protected $table = 'posts';

    protected $primaryKey = 'post_id';

    protected $fillable = [
        'caption',
        'image',
        'media_path',
        'media_type',
        'is_published',
        'archive_at',
    ];

    protected $casts = [
        'is_published' => 'boolean',
        'archive_at' => 'datetime',
    ];

    public function getRouteKeyName()
    {
        return 'post_id';
    }

    // Relationship to discounts
    public function discounts()
    {
        return $this->hasMany(
            Discount::class,
            'post_id',
            'post_id'
        );
    }
}
