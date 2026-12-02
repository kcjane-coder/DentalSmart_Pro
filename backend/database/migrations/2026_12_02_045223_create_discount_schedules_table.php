
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discount_schedules', function (Blueprint $table) {
            $table->id();

            $table->foreignId('discount_id')
                ->constrained('discounts', 'discount_id')
                ->cascadeOnDelete();

            $table->foreignId('schedule_id')
                ->constrained('schedules', 'schedule_id')
                ->cascadeOnDelete();

            $table->timestamps();

            $table->unique([
                'discount_id',
                'schedule_id'
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('discount_schedules');
    }
};
