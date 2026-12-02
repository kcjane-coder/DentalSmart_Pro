
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discounts', function (Blueprint $table) {
            $table->id('discount_id');

            $table->foreignId('post_id')
                ->nullable()
                ->constrained('posts', 'post_id')
                ->nullOnDelete();

            $table->decimal('discount_percentage', 5, 2);

            $table->date('start_date');
            $table->date('end_date');

            $table->enum('status', [
                'active',
                'inactive'
            ])->default('active');

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('discounts');
    }
};
